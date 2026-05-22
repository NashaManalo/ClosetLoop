import {
  Firestore,
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
} from "firebase/firestore";

export type TransactionHistoryEntry = {
  id?: string;
  type: string;
  title: string;
  description: string;
  status?: string;
  actorId?: string;
  actorLabel?: string;
  createdAt?: any;
  meta?: Record<string, any>;
};

const toMillis = (value: any) => {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?.toDate === "function") return value.toDate().getTime();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return 0;
};

const stripUndefined = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(stripUndefined).filter((item) => item !== undefined);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entryValue]) => entryValue !== undefined)
        .map(([key, entryValue]) => [key, stripUndefined(entryValue)])
    );
  }

  return value;
};

export async function addTradeHistoryEntry({
  db,
  tradeId,
  entry,
}: {
  db: Firestore;
  tradeId: string;
  entry: TransactionHistoryEntry;
}) {
  if (!tradeId) return;

  const cleanedEntry = stripUndefined({
    ...entry,
    createdAt: entry.createdAt || new Date(),
  });

  try {
    await addDoc(collection(db, "tradeRequests", tradeId, "history"), cleanedEntry);
  } catch (error: any) {
    const errorCode = String(error?.code || "");
    const errorMessage = String(error?.message || "");
    const isPermissionError =
      errorCode === "permission-denied" ||
      errorMessage.includes("Missing or insufficient permissions");

    if (!isPermissionError) {
      throw error;
    }

    await updateDoc(doc(db, "tradeRequests", tradeId), {
      historyEntries: arrayUnion(cleanedEntry),
    });
  }
}

export async function loadTradeHistory({
  db,
  tradeId,
}: {
  db: Firestore;
  tradeId: string;
}): Promise<TransactionHistoryEntry[]> {
  if (!tradeId) return [];

  try {
    const snap = await getDocs(collection(db, "tradeRequests", tradeId, "history"));

    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as TransactionHistoryEntry),
      }))
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  } catch (error: any) {
    const errorCode = String(error?.code || "");
    const errorMessage = String(error?.message || "");
    const isPermissionError =
      errorCode === "permission-denied" ||
      errorMessage.includes("Missing or insufficient permissions");

    if (!isPermissionError) {
      throw error;
    }

    const tradeSnap = await getDoc(doc(db, "tradeRequests", tradeId));
    if (!tradeSnap.exists()) return [];

    const historyEntries = Array.isArray((tradeSnap.data() as any)?.historyEntries)
      ? ((tradeSnap.data() as any).historyEntries as TransactionHistoryEntry[])
      : [];

    return historyEntries.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  }
}

export function formatTransactionHistoryDate(value: any) {
  if (!value) return "Date not available";

  const date =
    typeof value?.toDate === "function"
      ? value.toDate()
      : value instanceof Date
      ? value
      : new Date(value);

  if (Number.isNaN(date.getTime())) return "Date not available";

  return date.toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getTransactionHistoryMetaLines(entry: TransactionHistoryEntry) {
  const meta = entry.meta || {};
  const lines: string[] = [];

  if (entry.actorLabel) lines.push(`By: ${entry.actorLabel}`);
  if (meta.encoderLabel) lines.push(`Arranged by: ${meta.encoderLabel}`);
  if (meta.inputBy) {
    lines.push(`Input by: ${meta.inputBy === "requester" ? "Requester" : "Owner"}`);
  }
  if (meta.method) {
    lines.push(`Method: ${meta.method === "delivery" ? "Delivery" : "Meet Up"}`);
  }
  if (meta.meetPlace) lines.push(`Place: ${meta.meetPlace}`);
  if (meta.meetDate) lines.push(`Date: ${meta.meetDate}`);
  if (meta.meetTime) lines.push(`Time: ${meta.meetTime}`);
  if (meta.provider) lines.push(`Provider: ${meta.provider}`);
  if (meta.bookingLink) lines.push(`Link: ${meta.bookingLink}`);
  if (meta.notes) lines.push(`Notes: ${meta.notes}`);
  if (meta.decision) lines.push(`Decision: ${meta.decision}`);
  if (meta.proofSide) {
    lines.push(`Proof: ${meta.proofSide === "owner" ? "Owner" : "Requester"}`);
  }
  if (typeof meta.rating === "number" && meta.rating > 0) {
    lines.push(`Rating: ${meta.rating}/5`);
  }
  if (meta.review) lines.push(`Review: ${meta.review}`);
  if (meta.cancellationReason) lines.push(`Reason: ${meta.cancellationReason}`);

  return lines;
}

export function buildFallbackTradeHistory(trade: any): TransactionHistoryEntry[] {
  if (!trade) return [];

  const entries: TransactionHistoryEntry[] = [];

  if (trade.status === "Arrange Meet Up" || trade.status === "Receive" || trade.status === "Completed") {
    entries.push({
      type: "transaction_confirmed",
      title: "Transaction Confirmed",
      description: "The owner selected this request and moved it to the arrangement stage.",
      status: "Arrange Meet Up",
      createdAt: trade.updatedAt || trade.lastAcknowledgedAt || trade.createdAt,
    });
  }

  if (trade.meetPlace || trade.meetDate || trade.meetTime || trade.delivery?.shared) {
    entries.push({
      type: "arrangement_saved",
      title: trade.fulfillmentMethod === "delivery" ? "Delivery Proposal Saved" : "Meet-Up Proposal Saved",
      description:
        trade.fulfillmentMethod === "delivery"
          ? "Delivery details were saved for this transaction."
          : "Meet-up details were saved for this transaction.",
      status: "Arrange Meet Up",
      createdAt: trade.meetUpdatedAt || trade.updatedAt,
      meta:
        trade.fulfillmentMethod === "delivery"
          ? {
              method: "delivery",
              encoderLabel:
                trade.inputBy === "requester"
                  ? "Requester"
                  : "Owner",
              inputBy: trade.inputBy || "owner",
              provider:
                trade.delivery?.shared?.provider ||
                trade.delivery?.owner?.provider ||
                trade.delivery?.requester?.provider,
              bookingLink:
                trade.delivery?.shared?.bookingLink ||
                trade.delivery?.owner?.bookingLink ||
                trade.delivery?.requester?.bookingLink,
              notes:
                trade.delivery?.shared?.notes ||
                trade.delivery?.owner?.notes ||
                trade.delivery?.requester?.notes,
            }
          : {
              method: "meetup",
              encoderLabel:
                trade.inputBy === "requester"
                  ? "Requester"
                  : "Owner",
              inputBy: trade.inputBy || "owner",
              meetPlace: trade.meetPlace || trade.location,
              meetDate: trade.meetDate,
              meetTime: trade.meetTime,
              notes: trade.meetNotes || trade.notes,
            },
    });
  }

  if (trade.ownerMeetPhotoUrl || trade.arrangeOwnerPhotoUrl) {
    entries.push({
      type: "proof_uploaded",
      title: "Owner Proof Uploaded",
      description: "The owner uploaded a proof photo during the arrangement stage.",
      status: "Arrange Meet Up",
      createdAt: trade.meetUpdatedAt || trade.updatedAt,
      meta: { proofSide: "owner" },
    });
  }

  if (trade.requesterMeetPhotoUrl || trade.arrangeRequesterPhotoUrl) {
    entries.push({
      type: "proof_uploaded",
      title: "Requester Proof Uploaded",
      description: "The requester uploaded a proof photo during the arrangement stage.",
      status: "Arrange Meet Up",
      createdAt: trade.meetUpdatedAt || trade.updatedAt,
      meta: { proofSide: "requester" },
    });
  }

  if (trade.status === "Receive" || trade.status === "Completed") {
    entries.push({
      type: "arrangement_agreed",
      title: "Arrangement Agreed",
      description: "Both users agreed on the arrangement details.",
      status: "Receive",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
      meta: {
        method: trade.fulfillmentMethod === "delivery" ? "delivery" : "meetup",
      },
    });
  }

  if (trade.ownerReceivePhotoUrl) {
    entries.push({
      type: "receive_confirmed",
      title: "Owner Receive Step Submitted",
      description: "The owner confirmed the receive step and submitted proof.",
      status: trade.status === "Completed" ? "Completed" : "Receive",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
      meta: { proofSide: "owner" },
    });
  }

  if (trade.requesterReceivePhotoUrl) {
    entries.push({
      type: "receive_confirmed",
      title: "Requester Receive Step Submitted",
      description: "The requester confirmed the receive step and submitted proof.",
      status: trade.status === "Completed" ? "Completed" : "Receive",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
      meta: { proofSide: "requester" },
    });
  }

  if (trade.status === "Completed") {
    entries.push({
      type: "transaction_completed",
      title: "Transaction Completed",
      description: "Both users finished the transaction successfully.",
      status: "Completed",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
    });
  }

  if (trade.ownerRating) {
    entries.push({
      type: "rating_submitted",
      title: "Owner Rating Submitted",
      description: "The owner submitted a rating for this transaction.",
      status: "Completed",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
      meta: {
        rating: Number(trade.ownerRating),
        review: trade.ownerReview || "",
      },
    });
  }

  if (trade.requesterRating) {
    entries.push({
      type: "rating_submitted",
      title: "Requester Rating Submitted",
      description: "The requester submitted a rating for this transaction.",
      status: "Completed",
      createdAt: trade.lastAcknowledgedAt || trade.updatedAt,
      meta: {
        rating: Number(trade.requesterRating),
        review: trade.requesterReview || "",
      },
    });
  }

  if (trade.status === "Cancelled") {
    entries.push({
      type: "transaction_cancelled",
      title: "Transaction Cancelled",
      description: "This transaction was cancelled.",
      status: "Cancelled",
      createdAt: trade.updatedAt,
      meta: { cancellationReason: trade.cancellationReason || "" },
    });
  }

  return entries.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
}
