import { getDatabase } from "./database";
import type { Assessment } from "./assessments";

export async function getAssessments() {
  return (await getDatabase()).collection<Assessment>("assessments")
    .find({}, { projection: { _id: 0, comments: 0 } }).sort({ date: 1, timeStart: 1, subject: 1 }).toArray();
}

type DigestAssessment = Pick<Assessment, "kind" | "subject" | "timeStart" | "timeEnd">;

export async function getDigestAssessments(date: string) {
  return (await getDatabase()).collection<Assessment>("assessments")
    .find<DigestAssessment>({ date }, { projection: { _id: 0, kind: 1, subject: 1, timeStart: 1, timeEnd: 1 } }).toArray();
}
