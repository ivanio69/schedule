import { getDatabase, getIndividualLessons, getPeople, getRehearsals, getSchedule, type ProfileSettings } from "@/lib/database";
import { getOccurrences, lessonMatchesChinaMode, type GroupPreference, type ScheduleData } from "@/lib/schedule";
import { getRehearsalAudienceNames } from "@/lib/rehearsals";
import { getDueDigestDate, normalizeDigestSettings } from "@/lib/digest-settings";
import { sendPush } from "@/lib/push";
import type { Person } from "@/lib/people";
import { getDigestAssessments } from "@/lib/assessment-database";
import { digestBody, digestTargetDate, type DigestEvent, type DigestMode } from "@/lib/digest-body";

function visibleLessons(schedule:ScheduleData,date:string,settings:ProfileSettings){
  return getOccurrences(schedule,date).filter(lesson=>{
    if(!lessonMatchesChinaMode(lesson,settings.chinaMode===true))return false;
    if(settings.chinaMode===true)return true;
    const preference=(settings.preferences?.[lesson.class]??"both") as GroupPreference;
    return preference==="both"||!lesson.group.length||lesson.group.includes(Number(preference));
  });
}

async function eventsFor(person:Person,date:string,schedule:ScheduleData,settings:ProfileSettings,assessments:Awaited<ReturnType<typeof getDigestAssessments>>):Promise<DigestEvent[]>{
  const [individuals,rehearsals]=await Promise.all([getIndividualLessons(person.id,date),getRehearsals(date)]);
  const lessons=visibleLessons(schedule,date,settings).map<DigestEvent>(lesson=>({start:lesson.timeStart,end:lesson.timeEnd,title:lesson.occurrence?.status==="cancelled"?"Отменена: "+lesson.class:lesson.class,kind:"lesson",cancelled:lesson.occurrence?.status==="cancelled"}));
  const ownIndividuals=individuals.map<DigestEvent>(lesson=>({start:lesson.timeStart,end:lesson.timeEnd,title:lesson.subject||"Индивидуальное",kind:"individual",professor:lesson.professor?.trim()||undefined}));
  const ownRehearsals=rehearsals.filter(item=>item.isGlobal||item.creatorId===person.id||getRehearsalAudienceNames(item).includes(person.name)).map<DigestEvent>(item=>({start:item.timeStart,end:item.timeEnd,title:item.subject||"Репетиция",kind:"rehearsal"}));
  const assessmentsForDay=assessments.map<DigestEvent>(item=>({start:item.timeStart,end:item.timeEnd,title:item.subject,kind:item.kind}));
  return [...lessons,...ownIndividuals,...ownRehearsals,...assessmentsForDay].sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title,"ru"));
}

function payload(mode:DigestMode,events:DigestEvent[]){
  return{
    title:mode==="morning"?"Доброе утро":"Добрый вечер",
    body:digestBody(mode,events),
    url:"/",
  };
}

export async function runDigestDelivery(now=new Date()){
  const db=await getDatabase();
  const [people,schedule,profileDocs]=await Promise.all([
    getPeople(true),
    getSchedule(),
    db.collection<ProfileSettings>("profile_settings").find({}).toArray(),
  ]);
  const profiles=new Map(profileDocs.map(item=>[item.personId,item]));
  const assessmentsByDate=new Map<string,Awaited<ReturnType<typeof getDigestAssessments>>>();
  let dueProfiles=0,claimed=0,sent=0,failed=0;
  for(const person of people){
    const profile:ProfileSettings=profiles.get(person.id)??{personId:person.id,preferences:{},notes:{},updatedAt:new Date(0).toISOString()};
    const digest=normalizeDigestSettings(profile.digestSettings);
    for(const mode of ["morning","evening"] as DigestMode[]){
      const enabled=mode==="morning"?digest.morningEnabled:digest.eveningEnabled;
      const time=mode==="morning"?digest.morningTime:digest.eveningTime;
      if(!enabled)continue;
      const scheduledDate=getDueDigestDate(now,digest.timeZone,time);
      if(!scheduledDate)continue;
      dueProfiles++;
      const key=`${person.id}:${mode}:${scheduledDate}`;
      const claim=await db.collection("digest_deliveries").updateOne({key},{$setOnInsert:{key,personId:person.id,mode,localDate:scheduledDate,timeZone:digest.timeZone,createdAt:new Date().toISOString(),status:"pending"}},{upsert:true});
      if(claim.upsertedCount!==1)continue;
      claimed++;
      const targetDate=digestTargetDate(mode,scheduledDate);
      try{
        // Shared schedule: reuse the read for all recipients of the same target date.
        let assessments=assessmentsByDate.get(targetDate);
        if(!assessments){
          assessments=await getDigestAssessments(targetDate);
          assessmentsByDate.set(targetDate,assessments);
        }
        const events=await eventsFor(person,targetDate,schedule,profile,assessments);
        const delivery=await sendPush([person.id],null,payload(mode,events));
        sent+=delivery.sent;
        if(delivery.sent===0&&delivery.subscriptions>0)failed+=delivery.failed;
        await db.collection("digest_deliveries").updateOne({key},{$set:{status:delivery.sent>0?"sent":delivery.subscriptions===0?"no_devices":"failed",sent:delivery.sent,failed:delivery.failed,subscriptions:delivery.subscriptions,targetDate,updatedAt:new Date().toISOString()}});
      }catch(error){
        failed++;
        await db.collection("digest_deliveries").updateOne({key},{$set:{status:"failed",updatedAt:new Date().toISOString()}});
        console.error("Digest delivery failed",person.id,mode,error);
      }
    }
  }
  const result={dueProfiles,claimed,sent,failed,checked:people.length,at:now.toISOString()};
  await db.collection("scheduler_heartbeats").updateOne(
    {key:"digests"},
    {$set:{key:"digests",...result,updatedAt:now.toISOString()}},
    {upsert:true},
  );
  return result;
}
