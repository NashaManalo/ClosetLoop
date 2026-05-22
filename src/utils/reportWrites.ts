import {
  Firestore,
  addDoc,
  collection,
} from "firebase/firestore";

export type ReportDocument = {
  id: string;
  type: "POST" | "USER";
  postId: string | null;
  reporterId: string;
  reporterUid: string;
  reportedUserId: string;
  reporterName: string;
  reportedName: string;
  category: string;
  details: string;
  status: "pending";
  createdAt: Date;
  sourceScreen: "home";
};

export function normalizeReportReason(reason: string) {
  const value = String(reason || "").trim();

  switch (value) {
    case "Scam or Fraud Behavior":
      return "Scam or Fraud";
    default:
      return value;
  }
}

function normalizeReportDocument(report: ReportDocument): ReportDocument {
  const normalizedReason = normalizeReportReason(report.category);

  return {
    ...report,
    category: normalizedReason,
    details:
      normalizeReportReason(report.details) === normalizeReportReason(report.category)
        ? normalizedReason
        : normalizeReportReason(report.details),
  };
}

export async function submitReportToReportsCollection({
  db,
  report,
}: {
  db: Firestore;
  report: ReportDocument;
}) {
  const normalizedReport = normalizeReportDocument(report);
  return await addDoc(collection(db, "reports"), normalizedReport);
}
