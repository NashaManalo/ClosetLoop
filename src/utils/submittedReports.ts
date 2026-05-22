import { Firestore, arrayUnion, doc, updateDoc } from "firebase/firestore";

export type SubmittedReportRecord = {
  id: string;
  type: string;
  postId?: string | null;
  reporterId: string;
  reporterUid?: string;
  reportedUserId?: string | null;
  reporterName: string;
  reportedName: string;
  category: string;
  details: string;
  status: "pending";
  createdAt: any;
  sourceScreen?: string;
} & Record<string, any>;

export async function saveSubmittedReportToUser({
  db,
  userId,
  report,
}: {
  db: Firestore;
  userId: string;
  report: SubmittedReportRecord | Record<string, any>;
}) {
  await updateDoc(doc(db, "users", userId), {
    submittedReports: arrayUnion(report),
    updatedAt: new Date(),
  });
}
