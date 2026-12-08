export type DigestMode = "morning" | "evening";
export type DigestEvent = { start:string;end:string;title:string;kind:"lesson"|"individual"|"rehearsal"|"exam"|"credit";cancelled?:boolean;professor?:string };

export function digestTargetDate(mode: DigestMode, scheduledDate: string) {
  if (mode === "morning") return scheduledDate;
  const value = new Date(scheduledDate + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}
const short=(value:string,max=320)=>value.length<=max?value:value.slice(0,max-1).trimEnd()+"…";

function lessonWord(count:number){
  const mod100=count%100,mod10=count%10;
  if(mod100>=11&&mod100<=14)return"пар";
  if(mod10===1)return"пара";
  if(mod10>=2&&mod10<=4)return"пары";
  return"пар";
}

export function digestBody(mode:DigestMode,events:readonly DigestEvent[]){
  const day=mode==="morning"?"сегодня":"завтра";
  const lessons=events.filter(item=>item.kind==="lesson"&&!item.cancelled);
  const rehearsals=events.filter(item=>item.kind==="rehearsal");
  const individuals=events.filter(item=>item.kind==="individual");
  const assessments=events.filter(item=>item.kind==="exam"||item.kind==="credit");
  const sentences:string[]=[];

  for(const [index,item] of assessments.entries()){
    const label=item.kind==="exam"?"экзамен":"зачёт";
    sentences.push(`${index===0?day+" ":""}${label} «${item.title}» в ${item.start}`);
  }

  if(lessons.length){
    sentences.push(`${day} ${lessons.length} ${lessonWord(lessons.length)}, начало в ${lessons[0].start}`);
  }else if(!assessments.length){
    sentences.push(`${day} пар нет`);
  }

  for(const item of rehearsals){
    sentences.push(`репетиция «${item.title}» в ${item.start}`);
  }
  for(const item of individuals){
    sentences.push(item.professor
      ? `у тебя индивидуальное занятие с ${item.professor} в ${item.start}`
      : `у тебя индивидуальное занятие «${item.title}» в ${item.start}`);
  }

  const cancelled=events.filter(item=>item.kind==="lesson"&&item.cancelled);
  if(cancelled.length){
    sentences.push(cancelled.length===1
      ? `одна пара отменена — ${cancelled[0].title.replace(/^Отменена:\s*/,"")}`
      : `отменено пар: ${cancelled.length}`);
  }

  const activeEvents=events.filter(item=>!(item.kind==="lesson"&&item.cancelled));
  const latestEnd=activeEvents.reduce((latest,item)=>item.end>latest?item.end:latest,"");
  const finish=latestEnd?`освободишься в ${latestEnd}`:"";
  const capitalize=(sentence:string)=>sentence.charAt(0).toUpperCase()+sentence.slice(1);
  const heading=sentences.map((sentence,index)=>index===0||assessments.length?capitalize(sentence):sentence).join(". ");

  if(assessments.length&&finish){
    const ending=` ${capitalize(finish)}.`;
    const available=320-ending.length;
    return (heading.length<available?heading+".":short(heading,available))+ending;
  }
  return short(heading+(finish?`. ${finish}`:"")+".");
}
