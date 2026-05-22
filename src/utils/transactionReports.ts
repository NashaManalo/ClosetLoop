import { Firestore, arrayUnion, doc, runTransaction, updateDoc } from "firebase/firestore";
import { addTradeHistoryEntry } from "./transactionHistory";
import { saveSubmittedReportToUser } from "./submittedReports";

export type TransactionReportRecord = {
  id: string;
  type: "USER";
  reportType: "transaction" | "user";
  reporterId: string;
  reporterUid: string;
  reportedUserId: string;
  reporterName: string;
  reportedName: string;
  category: string;
  details: string;
  status: "pending";
  createdAt: any;
  tradeRequestId: string;
  postId: string | null;
};

export async function saveTransactionReportToTrade({
  db,
  tradeId,
  report,
}: {
  db: Firestore;
  tradeId: string;
  report: TransactionReportRecord;
}) {
  try {
    await updateDoc(doc(db, "tradeRequests", tradeId), {
      transactionReports: arrayUnion(report),
      updatedAt: new Date(),
    });
  } catch (error: any) {
    if (error?.code !== "permission-denied") {
      throw error;
    }

    console.log(
      "saveTransactionReportToTrade fallback: saving to submittedReports",
      error
    );

    await saveSubmittedReportToUser({
      db,
      userId: report.reporterId,
      report: {
        ...report,
        sourceScreen: "transaction",
      },
    });
  }
}

export async function cancelTransactionAfterReport({
  db,
  tradeId,
  report,
  cancelledBy,
  cancelledByName,
}: {
  db: Firestore;
  tradeId: string;
  report: TransactionReportRecord;
  cancelledBy: string;
  cancelledByName: string;
}) {
  if (!tradeId) return;

  const now = new Date();
  const cancellationReason = `Reported transaction: ${report.category || report.details}`;
  const tradeRef = doc(db, "tradeRequests", tradeId);

  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(tradeRef);

    if (!snap.exists()) {
      throw new Error("Transaction not found.");
    }

    const latestTrade = snap.data() as any;
    const update: Record<string, any> = {
      transactionReports: arrayUnion(report),
      updatedAt: now,
    };

    if (latestTrade.status !== "Cancelled") {
      update.status = "Cancelled";
      update.cancellationReason = cancellationReason;
      update.cancelledBy = cancelledBy;
      update.cancelledByName = cancelledByName;
      update.cancelSource = "Report Transaction";
      update.lastAcknowledgedAction = "transaction_reported_cancelled";
      update.lastAcknowledgedAt = now;
    }

    transaction.update(tradeRef, update);
  });

  await addTradeHistoryEntry({
    db,
    tradeId,
    entry: {
      type: "transaction_cancelled",
      title: "Transaction Cancelled",
      description: `${cancelledByName} reported this transaction. The transaction was moved to cancelled.`,
      status: "Cancelled",
      actorId: cancelledBy,
      actorLabel: cancelledByName,
      createdAt: now,
      meta: {
        cancellationReason,
        reportId: report.id,
      },
    },
  });
}
