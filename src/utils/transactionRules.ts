import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export const ACTIVE_TRANSACTION_STATUSES = new Set([
  "To Confirm",
  "Arrange Meet-Up",
  "Arrange Meet Up",
  "Receive",
]);

export const TO_CONFIRM_TRANSACTION_STATUSES = new Set(["To Confirm"]);

export const LOCKED_TRANSACTION_STATUSES = new Set([
  "Arrange Meet-Up",
  "Arrange Meet Up",
  "Receive",
  "Completed",
]);

export function hasLockedTransactionStatus(status?: string) {
  return LOCKED_TRANSACTION_STATUSES.has(String(status || ""));
}

export function isActiveTransactionStatus(status?: string) {
  return ACTIVE_TRANSACTION_STATUSES.has(String(status || ""));
}

export function deriveAvailabilityFromTrades(
  postId: string,
  trades: {
    requestedPostId?: string;
    offeredPostId?: string;
    status?: string;
  }[]
) {
  const hasLockedTransaction = trades.some((trade) => {
    return (
      (trade?.requestedPostId === postId || trade?.offeredPostId === postId) &&
      hasLockedTransactionStatus(trade?.status)
    );
  });

  return {
    status: hasLockedTransaction ? "Unavailable" : "Available",
    isAvailable: !hasLockedTransaction,
    isLocked: hasLockedTransaction,
    hasLockedTransaction,
  };
}

type TradeStateRow = {
  id: string;
  requestedPostId?: string;
  offeredPostId?: string;
  status?: string;
};

export type ItemTransactionState = {
  postId: string;
  postExists: boolean;
  postStatus: string;
  postIsLocked: boolean;
  postIsAvailable?: boolean;
  postLockedTradeRequestId: string | null;
  trades: TradeStateRow[];
  hasToConfirm: boolean;
  hasLockedTransaction: boolean;
  hasActiveTransaction: boolean;
  lockedTradeRequestId: string | null;
  isCompletedPost: boolean;
  isBlockedForNewRequests: boolean;
};

function mapTradeStateRow(id: string, data: any): TradeStateRow {
  return {
    id,
    requestedPostId: data?.requestedPostId || "",
    offeredPostId: data?.offeredPostId || "",
    status: data?.status || "",
  };
}

function getLockedTradeRequestIdForPost(postId: string, trades: TradeStateRow[]) {
  const lockedTrade = trades.find((trade) => {
    return (
      (trade.requestedPostId === postId || trade.offeredPostId === postId) &&
      hasLockedTransactionStatus(trade.status)
    );
  });

  return lockedTrade?.id || null;
}

export async function getItemTransactionState(
  postId: string
): Promise<ItemTransactionState> {
  const [offeredSnap, requestedSnap, postSnap] = await Promise.all([
    getDocs(query(collection(db, "tradeRequests"), where("offeredPostId", "==", postId))),
    getDocs(
      query(collection(db, "tradeRequests"), where("requestedPostId", "==", postId))
    ),
    getDoc(doc(db, "posts", postId)),
  ]);

  const tradeMap = new Map<string, TradeStateRow>();

  [...offeredSnap.docs, ...requestedSnap.docs].forEach((snapshot) => {
    tradeMap.set(snapshot.id, mapTradeStateRow(snapshot.id, snapshot.data()));
  });

  const trades = Array.from(tradeMap.values());
  const availability = deriveAvailabilityFromTrades(postId, trades);
  const hasToConfirm = trades.some((trade) =>
    TO_CONFIRM_TRANSACTION_STATUSES.has(String(trade.status || ""))
  );
  const hasActiveTransaction = trades.some((trade) =>
    isActiveTransactionStatus(trade.status)
  );
  const postData = postSnap.exists() ? (postSnap.data() as any) : null;
  const postStatus = String(postData?.status || "");
  const isCompletedPost = postStatus === "Completed";
  const lockedTradeRequestId = getLockedTradeRequestIdForPost(postId, trades);

  return {
    postId,
    postExists: postSnap.exists(),
    postStatus,
    postIsLocked: postData?.isLocked === true || availability.isLocked,
    postIsAvailable: postData?.isAvailable,
    postLockedTradeRequestId: postData?.lockedTradeRequestId || null,
    trades,
    hasToConfirm,
    hasLockedTransaction: availability.hasLockedTransaction,
    hasActiveTransaction,
    lockedTradeRequestId,
    isCompletedPost,
    isBlockedForNewRequests:
      !postSnap.exists() || availability.hasLockedTransaction || isCompletedPost,
  };
}

export async function syncItemAvailability(
  postId: string
): Promise<ItemTransactionState> {
  const state = await getItemTransactionState(postId);

  if (!state.postExists) {
    return state;
  }

  const nextIsLocked = state.hasLockedTransaction;
  const nextStatus = nextIsLocked
    ? state.postStatus === "Locked"
      ? "Locked"
      : "Unavailable"
    : state.isCompletedPost
    ? "Completed"
    : "Available";
  const nextLockedTradeRequestId = nextIsLocked ? state.lockedTradeRequestId : null;
  const nextIsAvailable = !nextIsLocked && !state.isCompletedPost;

  if (
    state.postStatus !== nextStatus ||
    state.postIsLocked !== nextIsLocked ||
    state.postLockedTradeRequestId !== nextLockedTradeRequestId ||
    state.postIsAvailable !== nextIsAvailable
  ) {
    await updateDoc(doc(db, "posts", postId), {
      status: nextStatus,
      isAvailable: nextIsAvailable,
      isLocked: nextIsLocked,
      lockedTradeRequestId: nextLockedTradeRequestId,
      updatedAt: new Date(),
    });
  }

  return {
    ...state,
    postStatus: nextStatus,
    postIsLocked: nextIsLocked,
    postIsAvailable: nextIsAvailable,
    postLockedTradeRequestId: nextLockedTradeRequestId,
  };
}

export type ReportRestrictionUserData = {
  reportingDisabled?: boolean;
  reportRestrictedUntil?: any;
  reportSuspendedUntil?: any;
  reportingSuspendedUntil?: any;
  reportRestrictionReason?: string;
  reportRestrictedReason?: string;
  reportingRestrictionReason?: string;
  reportDisabledReason?: string;
  restrictionReason?: string;
  reason?: string;
};

export type TradeRestrictionUserData = {
  tradeLimitedFeatures?: boolean;
  tradeRestrictedUntil?: any;
  tradeSuspendedUntil?: any;
  tradingSuspendedUntil?: any;
  tradeRestrictionReason?: string;
  tradeRestrictedReason?: string;
  tradingRestrictionReason?: string;
  tradeDisabledReason?: string;
  restrictionReason?: string;
  reason?: string;
};

function getDateFromUnknown(rawValue: any) {
  if (typeof rawValue?.toDate === "function") {
    return rawValue.toDate();
  }

  if (rawValue instanceof Date) {
    return rawValue;
  }

  const parsed = rawValue ? new Date(rawValue) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
}

export function formatRestrictionCountdown(targetTimeMs: number) {
  const remainingMs = Math.max(targetTimeMs - Date.now(), 0);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];

  if (days > 0) parts.push(`${days} day(s)`);
  if (days > 0 || hours > 0) parts.push(`${hours} hour(s)`);
  if (days > 0 || hours > 0 || minutes > 0) {
    parts.push(`${minutes} minute(s)`);
  }
  parts.push(`${seconds} second(s)`);

  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function getFirstNonEmptyString(values: any[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return "";
}

export function getReportRestrictionState(
  userData?: ReportRestrictionUserData
) {
  const restrictedUntil =
    getDateFromUnknown(userData?.reportRestrictedUntil)?.getTime() ||
    getDateFromUnknown(userData?.reportSuspendedUntil)?.getTime() ||
    getDateFromUnknown(userData?.reportingSuspendedUntil)?.getTime() ||
    0;

  const isRestricted =
    userData?.reportingDisabled === true && restrictedUntil > Date.now();

  return {
    isRestricted,
    endsAtMs: isRestricted ? restrictedUntil : null,
    endsAtText: isRestricted
      ? new Date(restrictedUntil).toLocaleString()
      : "",
    countdownText: isRestricted
      ? formatRestrictionCountdown(restrictedUntil)
      : "",
    reasonText: getFirstNonEmptyString([
      userData?.reportRestrictionReason,
      userData?.reportRestrictedReason,
      userData?.reportingRestrictionReason,
      userData?.reportDisabledReason,
      userData?.restrictionReason,
      userData?.reason,
    ]),
  };
}

export function getTradeRestrictionState(
  userData?: TradeRestrictionUserData
) {
  const restrictedUntil =
    getDateFromUnknown(userData?.tradeSuspendedUntil)?.getTime() ||
    getDateFromUnknown(userData?.tradeRestrictedUntil)?.getTime() ||
    getDateFromUnknown(userData?.tradingSuspendedUntil)?.getTime() ||
    0;

  const isRestricted =
    userData?.tradeLimitedFeatures === true && restrictedUntil > Date.now();

  return {
    isRestricted,
    endsAtMs: isRestricted ? restrictedUntil : null,
    endsAtText: isRestricted
      ? new Date(restrictedUntil).toLocaleString()
      : "",
    countdownText: isRestricted
      ? formatRestrictionCountdown(restrictedUntil)
      : "",
    reasonText: getFirstNonEmptyString([
      userData?.tradeRestrictionReason,
      userData?.tradeRestrictedReason,
      userData?.tradingRestrictionReason,
      userData?.tradeDisabledReason,
      userData?.restrictionReason,
      userData?.reason,
    ]),
  };
}

export function isTradeBlockedByItemState({
  tradeId,
  rawStatus,
  requestedPost,
  offeredPost,
  requestedItemHasCompletedTrade,
  offeredItemHasCompletedTrade,
}: {
  tradeId?: string;
  rawStatus?: string;
  requestedPost?: { isLocked?: boolean; lockedTradeRequestId?: string | null } | null;
  offeredPost?: { isLocked?: boolean; lockedTradeRequestId?: string | null } | null;
  requestedItemHasCompletedTrade?: boolean;
  offeredItemHasCompletedTrade?: boolean;
}) {
  const requestedLockedToOtherTrade =
    requestedPost?.isLocked === true &&
    !!requestedPost?.lockedTradeRequestId &&
    requestedPost.lockedTradeRequestId !== tradeId;

  const offeredLockedToOtherTrade =
    offeredPost?.isLocked === true &&
    !!offeredPost?.lockedTradeRequestId &&
    offeredPost.lockedTradeRequestId !== tradeId;

  const staleBecauseAnotherTradeCompleted =
    !!requestedItemHasCompletedTrade || !!offeredItemHasCompletedTrade;

  if (rawStatus === "Cancelled" || rawStatus === "Completed") {
    return false;
  }

  return (
    requestedLockedToOtherTrade ||
    offeredLockedToOtherTrade ||
    staleBecauseAnotherTradeCompleted
  );
}

export type MeetUpStatus = "pending" | "agreed" | "rejected";
export type MeetUpMethod = "meetup" | "delivery";
export type MeetUpInputBy = "owner" | "requester";

export function isHttpsUrl(value?: string | null) {
  return /^https:\/\//i.test(String(value || "").trim());
}

export function toMeetUpDateTimeString(date?: string | null, time?: string | null) {
  const cleanDate = String(date || "").trim();
  const cleanTime = String(time || "").trim();

  if (!cleanDate && !cleanTime) return "";
  if (!cleanDate) return cleanTime;
  if (!cleanTime) return cleanDate;

  return `${cleanDate} ${cleanTime}`;
}

export function getMeetUpInputBy({
  tradeType,
  encoderId,
  ownerId,
}: {
  tradeType?: string;
  encoderId?: string | null;
  ownerId?: string | null;
}): MeetUpInputBy {
  if (tradeType === "GIVEAWAY") return "owner";
  return encoderId === ownerId ? "owner" : "requester";
}

export function getMeetUpStatus(rawValue: any): MeetUpStatus {
  if (rawValue === "agreed" || rawValue === "rejected" || rawValue === "pending") {
    return rawValue;
  }

  return "pending";
}

export function getMeetUpMethod(rawValue: any): MeetUpMethod {
  return rawValue === "delivery" ? "delivery" : "meetup";
}

function toSafeNumber(value: any) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function calculateAverageRating(ratingSum?: any, totalRatings?: any) {
  const sum = toSafeNumber(ratingSum);
  const total = toSafeNumber(totalRatings);
  if (total <= 0) return 0;
  return Number((sum / total).toFixed(2));
}

export function calculateTrustScore({
  averageRating,
  completedTransactions,
  cancelledTransactions,
  reportCount,
}: {
  averageRating?: any;
  completedTransactions?: any;
  cancelledTransactions?: any;
  reportCount?: any;
}) {
  const avg = toSafeNumber(averageRating);
  const completed = toSafeNumber(completedTransactions);
  const cancelled = toSafeNumber(cancelledTransactions);
  const reports = toSafeNumber(reportCount);

  return avg * 40 + completed * 5 - cancelled * 3 - reports * 10;
}

export function buildRatingMetricsUpdate(userData: any, rating: number) {
  const currentRatingSum = toSafeNumber(userData?.ratingSum);
  const currentTotalRatings = toSafeNumber(userData?.totalRatings);
  const completedTransactions = toSafeNumber(userData?.completedTransactions);
  const cancelledTransactions = toSafeNumber(userData?.cancelledTransactions);
  const reportCount = toSafeNumber(userData?.reportCount);

  const ratingSum = currentRatingSum + rating;
  const totalRatings = currentTotalRatings + 1;
  const averageRating = calculateAverageRating(ratingSum, totalRatings);
  const trustScore = calculateTrustScore({
    averageRating,
    completedTransactions,
    cancelledTransactions,
    reportCount,
  });

  return {
    ratingSum,
    totalRatings,
    averageRating,
    trustScore,
  };
}

export function buildTrustScoreUpdate(userData: any) {
  const averageRating = calculateAverageRating(
    userData?.ratingSum,
    userData?.totalRatings
  );

  return {
    averageRating,
    totalRatings: toSafeNumber(userData?.totalRatings),
    ratingSum: toSafeNumber(userData?.ratingSum),
    completedTransactions: toSafeNumber(userData?.completedTransactions),
    cancelledTransactions: toSafeNumber(userData?.cancelledTransactions),
    reportCount: toSafeNumber(userData?.reportCount),
    trustScore: calculateTrustScore({
      averageRating,
      completedTransactions: userData?.completedTransactions,
      cancelledTransactions: userData?.cancelledTransactions,
      reportCount: userData?.reportCount,
    }),
  };
}

export function calculateFinalDisplayedRating({
  averageRating,
  totalRatings,
}: {
  averageRating?: any;
  totalRatings?: any;
}) {
  const avg = toSafeNumber(averageRating);
  const total = toSafeNumber(totalRatings);

  if (total <= 0) return 0;
  return Number(Math.max(1, Math.min(5, avg)).toFixed(1));
}
