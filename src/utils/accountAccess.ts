import {
    collection,
    getDocs,
    query,
    where,
    type Firestore,
} from "firebase/firestore";

type TimestampLike = {
  seconds?: number;
  toDate?: () => Date;
  toMillis?: () => number;
};

export type UserAccountStatusData = {
  accountStatus?: string;
  suspendedUntil?: TimestampLike | Date | number | null;
  adminActionStatus?: string;
  actionSource?: string;
  adminActionSource?: string;
  enforcementSource?: string;
  moderationSource?: string;
  reportActionSource?: string;
  violationSource?: string;
  reviewStatus?: string;
  resolution?: string;
  actionTaken?: string;
  adminAction?: string;
  moderationAction?: string;
  suspensionReason?: string;
  banReason?: string;
  restrictionReason?: string;
  details?: string;
  message?: string;
};

export type AccountAccessDecision = {
  blockType: "none" | "suspended" | "banned";
  suspendedUntilMs: number;
  hasVerifiedAdminAction: boolean;
};

const PERMANENT_BAN_STATUSES = new Set([
  "banned",
  "permanently banned",
  "permanent ban",
  "permanently_banned",
  "permanent_ban",
  "permanently restricted",
]);

const USER_DOC_KEYS = [
  "accountStatus",
  "adminActionStatus",
  "actionSource",
  "adminActionSource",
  "enforcementSource",
  "moderationSource",
  "reportActionSource",
  "violationSource",
  "reviewStatus",
  "resolution",
  "actionTaken",
  "adminAction",
  "moderationAction",
  "suspensionReason",
  "banReason",
  "restrictionReason",
  "details",
  "message",
];

const RECORD_TEXT_KEYS = [
  "type",
  "category",
  "status",
  "reviewStatus",
  "resolution",
  "actionTaken",
  "adminAction",
  "moderationAction",
  "message",
  "notice",
  "details",
  "description",
  "reason",
  "correctionNotice",
  "correctionMessage",
  "source",
  "actionSource",
  "adminActionSource",
  "enforcementSource",
  "moderationSource",
];

function normalizeText(value: unknown) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function joinNormalizedValues(source: Record<string, unknown>, keys: readonly string[]) {
  return keys
    .map((key) => normalizeText(source[key]))
    .filter(Boolean)
    .join(" ");
}

function hasBlockingKeyword(text: string, blockType: "suspended" | "banned") {
  return blockType === "banned"
    ? /\bban(ned)?\b|\bpermanent(?:ly)?\s+restrict/.test(text)
    : /\bsuspend(?:ed|sion)?\b/.test(text);
}

function isRejectedSuspensionSource(text: string) {
  return (
    /false[\s_-]*report[\s_-]*abuse/.test(text) ||
    /dismiss(?:ed|al)/.test(text) ||
    /report[\s_-]*abuser[\s_-]*insight/.test(text) ||
    /trade[\s_-]*(restriction|restricted|suspension|suspended)/.test(text)
  );
}

function hasVerifiedAdminActionLanguage(text: string) {
  return (
    /\bverified\b/.test(text) ||
    /\badmin action\b/.test(text) ||
    /\bmoderation action\b/.test(text) ||
    /\badmin review\b/.test(text) ||
    /\bmoderation review\b/.test(text) ||
    /\bviolation\b/.test(text) ||
    /\bcommunity guideline\b/.test(text) ||
    /\bpolicy violation\b/.test(text)
  );
}

export function toMillis(value: TimestampLike | Date | number | null | undefined) {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime())
      ? date.getTime()
      : 0;
  }
  if (typeof value.seconds === "number") return value.seconds * 1000;
  return 0;
}

export function isPermanentBanStatus(status?: string) {
  return PERMANENT_BAN_STATUSES.has(normalizeText(status));
}

export function shouldApplySuspendedAccountStatus(context: Record<string, unknown>) {
  const text = joinNormalizedValues(context, RECORD_TEXT_KEYS);

  if (!hasBlockingKeyword(text, "suspended")) {
    return false;
  }

  if (isRejectedSuspensionSource(text)) {
    return false;
  }

  return hasVerifiedAdminActionLanguage(text);
}

async function hasVerifiedAccountBlockRecord(
  db: Firestore,
  uid: string,
  blockType: "suspended" | "banned"
) {
  const [communityAlertsSnap, notificationsSnap, reportsSnap] = await Promise.all([
    getDocs(query(collection(db, "communityAlerts"), where("userId", "==", uid))),
    getDocs(query(collection(db, "notifications"), where("userId", "==", uid))),
    getDocs(query(collection(db, "reports"), where("reportedUserId", "==", uid))),
  ]);

  const records = [
    ...communityAlertsSnap.docs.map((docSnap) => docSnap.data()),
    ...notificationsSnap.docs.map((docSnap) => docSnap.data()),
    ...reportsSnap.docs.map((docSnap) => docSnap.data()),
  ] as Record<string, unknown>[];

  return records.some((record) => {
    const text = joinNormalizedValues(record, RECORD_TEXT_KEYS);

    if (!hasBlockingKeyword(text, blockType)) {
      return false;
    }

    if (isRejectedSuspensionSource(text)) {
      return false;
    }

    return hasVerifiedAdminActionLanguage(text);
  });
}

export async function resolveAccountAccessDecision({
  db,
  uid,
  userData,
}: {
  db: Firestore;
  uid: string;
  userData: UserAccountStatusData | null | undefined;
}): Promise<AccountAccessDecision> {
  const normalizedStatus = normalizeText(userData?.accountStatus);
  const suspendedUntilMs = toMillis(userData?.suspendedUntil);

  if (!normalizedStatus) {
    return {
      blockType: "none",
      suspendedUntilMs: 0,
      hasVerifiedAdminAction: false,
    };
  }

  const requestedBlockType = isPermanentBanStatus(normalizedStatus)
    ? "banned"
    : normalizedStatus === "suspended"
      ? "suspended"
      : "none";

  if (requestedBlockType === "none") {
    return {
      blockType: "none",
      suspendedUntilMs: 0,
      hasVerifiedAdminAction: false,
    };
  }

  if (requestedBlockType === "suspended" && suspendedUntilMs <= Date.now()) {
    return {
      blockType: "none",
      suspendedUntilMs,
      hasVerifiedAdminAction: false,
    };
  }

  const userDocText = joinNormalizedValues(
    (userData || {}) as Record<string, unknown>,
    USER_DOC_KEYS
  );

  if (isRejectedSuspensionSource(userDocText)) {
    return {
      blockType: "none",
      suspendedUntilMs,
      hasVerifiedAdminAction: false,
    };
  }

  const hasVerifiedAdminAction =
    (hasBlockingKeyword(userDocText, requestedBlockType) &&
      hasVerifiedAdminActionLanguage(userDocText)) ||
    (await hasVerifiedAccountBlockRecord(db, uid, requestedBlockType));

  return {
    blockType: hasVerifiedAdminAction ? requestedBlockType : "none",
    suspendedUntilMs,
    hasVerifiedAdminAction,
  };
}
