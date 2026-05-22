// app/notifications.tsx
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import { SubmittedReportRecord } from "../src/utils/submittedReports";
import { TransactionReportRecord } from "../src/utils/transactionReports";
import {
  isTradeBlockedByItemState,
} from "../src/utils/transactionRules";
import { getMainScreenTopPadding } from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";
import EventsTabContent from "./EventsTabContent";

/* ============================================
   THEME
============================================ */
const THEME = {
  pink: "#de638a",
  mint: "#c6e2c6",
  lightPink: "#fff0f6",
  pinkLavender: "#f3d9f3",
  green: "#4caf50",
  orange: "#ff9800",
  red: "#f44336",
  blue: "#2196f3",
  textDark: "#333",
  textLight: "#fff",
  textMuted: "#6F6F6F",
  inactiveIcon: "#BDBDBD",
  cardBorder: "#E9E9E9",
  background: "#fff",
};

/* ============================================
   TYPES
============================================ */

export type TradeRequestDoc = {
  id: string;
  requesterId: string;
  ownerId: string;
  requestedPostId: string;
  offeredPostId: string;
  type?: string;
  status?: string;
  createdAt?: any;
  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;
};

type CommunityAlertItem = {
  id: string;
  source?: "notifications" | "tradeRequest" | "event" | "report" | "system";
  type:
    | "user_report"
    | "warning"
    | "admin_notice"
    | "system"
    | "event"
    | "account_action"
    | "social";
  title: string;
  message: string;
  details?: string;
  category?: string;
  eventId?: string;
  postId?: string;
  tradeRequestId?: string;
  interestedId?: string;
  actorUserId?: string;
  transactionType?: string;
  reporterId?: string;
  reportUserId?: string;
  status?: string;
  rating?: number;
  review?: string;
  createdAt?: any;
  isRead?: boolean;
};

type AlertDetailState = {
  post: null | {
    id: string;
    imageUrl?: string;
    clothingType?: string;
    size?: string;
    condition?: string;
    description?: string;
  };
  requestedPost: null | {
    id: string;
    imageUrl?: string;
    clothingType?: string;
    size?: string;
    condition?: string;
    description?: string;
  };
  offeredPost: null | {
    id: string;
    imageUrl?: string;
    clothingType?: string;
    size?: string;
    condition?: string;
    description?: string;
  };
  actorUser: null | {
    id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    photoURL?: string;
    messengerUsername?: string;
    messengerLink?: string;
  };
  tradeRequest: null | {
    id: string;
    requestedPostId?: string;
    offeredPostId?: string;
    requesterId?: string;
    ownerId?: string;
    status?: string;
    meetPlace?: string;
    meetDate?: string;
    meetTime?: string;
    cancellationReason?: string;
    fulfillmentMethod?: string;
  };
};

const buildTransactionAlertCopy = ({
  transactionType,
  status,
  isIncoming,
}: {
  transactionType?: string;
  status?: string;
  isIncoming?: boolean;
}) => {
  const isSwap = String(transactionType).toLowerCase() === "swap";
  const noun = isSwap ? "trade" : "giveaway";

  switch (status) {
    case "To Confirm":
      return isIncoming
        ? {
            title: isSwap ? "New Trade Request" : "New Giveaway Request",
            message: isSwap
              ? "Someone wants to trade your item."
              : "Someone wants your giveaway item.",
            details: isSwap
              ? "Review the items and decide if you want to confirm."
              : "Review the requester and decide if you want to confirm.",
          }
        : {
            title: isSwap ? "Trade Request Sent" : "Giveaway Request Sent",
            message: `Your ${noun} request is waiting for the item owner.`,
            details: "Please wait for the item owner to respond.",
          };
    case "Arrange Meet Up":
      return isIncoming
        ? {
            title: "Request Confirmed",
            message: isSwap
              ? "You confirmed this swap request. Set the arrangement details next."
              : "You confirmed this giveaway request. Set the arrangement details next.",
            details: "Set the arrangement details for the next step.",
          }
        : {
            title: "Request Confirmed",
            message:
              "The item owner confirmed your request. Check the arrangement details and continue with the next step.",
            details: "Review the latest arrangement details.",
          };
    case "Receive":
      return {
        title: "Ready for Receive Step",
        message: isIncoming
          ? "The arrangement is confirmed. This transaction is now ready for the receive step."
          : "The arrangement is confirmed. You can now continue to the receive step.",
        details: "Review the final arrangement details and complete the handoff.",
      };
    case "Completed":
      return {
        title: "Transaction Completed",
        message: `This ${noun} transaction has been completed.`,
        details: "Open this alert to review the final transaction details.",
      };
    case "Cancelled":
      return {
        title: "Transaction Cancelled",
        message: `This ${noun} transaction was cancelled.`,
        details: "",
      };
    case "Return":
      return {
        title: "Return Update",
        message: "A return step is now required for this transaction.",
        details: "Review the latest status and next steps.",
      };
    default:
      return {
        title: "Transaction Update",
        message: "There is a new update for one of your transactions.",
        details: "Open the alert to view the latest details.",
      };
  }
};

export type ItemUpdateStatus =
  | "To Confirm"
  | "Arrange Meet Up"
  | "Receive"
  | "Return"
  | "Completed"
  | "Cancelled";

export type ItemUpdate = {
  id: string;
  transactionType: "Swap" | "Give Away";
  status: ItemUpdateStatus;
  requestedPostId?: string;
  offeredPostId?: string;
  isIncoming: boolean;
  createdAt?: any;
  requesterId: string;
  ownerId: string;
  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;
};

export type StatusFilter = "ALL" | ItemUpdate["status"];
export type TransactionFilter = "ALL" | "Swap" | "Give Away";
type AlertFilter = "ALL" | "UNREAD" | "REPORTS" | "RESTRICTIONS";
type NotificationModalFilter = "ALL" | "Swap" | "Give Away" | "UNREAD";

type ItemNotification = {
  id: string;
  transactionId?: string;
  tradeRequestId?: string;
  postId?: string;
  transactionType: "Swap" | "Give Away";
  status: ItemUpdateStatus;
  title: string;
  message: string;
  createdAt?: any;
  isRead?: boolean;
};

const getReadAlertsStorageKey = (uid: string) => `readAlerts:${uid}`;
const getReadItemNotificationsStorageKey = (uid: string) =>
  `readItemNotifications:${uid}`;
const getReadEventNotificationsStorageKey = (uid: string) =>
  `readEventNotifications:${uid}`;

/* ============================================
   HELPERS
============================================ */

const mapStatusFromTrade = (s?: string): ItemUpdateStatus => {
  switch (s) {
    case "To Confirm":
    case "Arrange Meet Up":
    case "Receive":
    case "Return":
    case "Completed":
    case "Cancelled":
      return s;
    default:
      return "To Confirm";
  }
};

const mapTransactionTypeFromTrade = (t?: string): "Swap" | "Give Away" =>
  t === "GIVEAWAY" ? "Give Away" : "Swap";

const getTransactionPathFromStatus = (status?: string) => {
  const mappedStatus = mapStatusFromTrade(status);
  let path: any = "/confirmTransaction";

  if (mappedStatus === "Completed") path = "/completedTransaction";
  else if (mappedStatus === "Cancelled") path = "/cancelledTransaction";
  else if (mappedStatus === "Receive") path = "/receive";
  else if (mappedStatus === "Arrange Meet Up") path = "/arrangeMeetup";

  return path;
};

export const STATUS_FILTER_OPTIONS: {
  label: string;
  value: Exclude<StatusFilter, "ALL">;
}[] = [
  { label: "To Confirm", value: "To Confirm" },
  { label: "Arrange Meet Up", value: "Arrange Meet Up" },
  { label: "Receive", value: "Receive" },
  { label: "Completed", value: "Completed" },
  { label: "Cancelled", value: "Cancelled" },
];

export const TRANSACTION_FILTER_OPTIONS: {
  label: string;
  value: TransactionFilter;
}[] = [
  { label: "All Transactions", value: "ALL" },
  { label: "Swap", value: "Swap" },
  { label: "Give Away", value: "Give Away" },
];

export const STATUS_ORDER = {
  "To Confirm": 1,
  "Arrange Meet Up": 2,
  Receive: 3,
  Completed: 4,
  Cancelled: 5,
  Return: 6,
};

const getStatusColor = (status: string) => {
  switch (status) {
    case "To Confirm":
      return THEME.blue;
    case "Arrange Meet Up":
      return THEME.orange;
    case "Receive":
      return "#FFC107";
    case "Completed":
      return THEME.green;
    case "Cancelled":
      return THEME.red;
    default:
      return "#999";
  }
};

const getAlertIcon = (type: CommunityAlertItem["type"]) => {
  switch (type) {
    case "user_report":
      return "person-circle-outline";
    case "warning":
      return "warning-outline";
    case "event":
      return "calendar-outline";
    case "account_action":
      return "shield-checkmark-outline";
    case "social":
      return "heart-outline";
    case "admin_notice":
      return "notifications-outline";
    default:
      return "information-circle-outline";
  }
};

const getAlertColor = (type: CommunityAlertItem["type"]) => {
  switch (type) {
    case "user_report":
      return THEME.red;
    case "warning":
      return THEME.orange;
    case "event":
      return THEME.green;
    case "account_action":
      return THEME.red;
    case "social":
      return THEME.pink;
    case "admin_notice":
      return THEME.blue;
    default:
      return THEME.pink;
  }
};

const getTransactionIconName = (transactionType?: string) =>
  String(transactionType).toLowerCase() === "swap" ? "swap-horizontal" : "gift";

const buildPostPreview = (snap: any) => {
  if (!snap?.exists?.()) return null;
  const d = snap.data() as any;
  return {
    id: snap.id,
    imageUrl: d.images?.[0],
    clothingType: d.clothingType,
    size: d.size,
    condition: d.condition,
    description: d.description,
  };
};

const formatAlertDate = (createdAt: any) => {
  try {
    const date =
      typeof createdAt?.toDate === "function"
        ? createdAt.toDate()
        : createdAt instanceof Date
        ? createdAt
        : createdAt
        ? new Date(createdAt)
        : null;

    if (!date || Number.isNaN(date.getTime())) return "";

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
  } catch {
    return "";
  }
};

const getOneSentenceMessage = (message?: string) => {
  const clean = String(message || "").replace(/\s+/g, " ").trim();
  if (!clean) return "You have a new notification.";

  const sentenceMatch = clean.match(/^.*?[.!?](?=\s|$)/);
  return sentenceMatch ? sentenceMatch[0].trim() : clean;
};

const getEventDateValue = (data: any) => {
  const rawDate =
    data.eventDate ||
    data.date ||
    data.startDate ||
    data.eventStart ||
    data.createdAt;

  if (typeof rawDate?.toDate === "function") return rawDate.toDate();
  if (rawDate instanceof Date) return rawDate;

  const parsed = rawDate ? new Date(rawDate) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
};

const formatEventScheduleDate = (data: any) => {
  const date = getEventDateValue(data);
  if (!date) return "a date to be announced";

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const getItemNotificationDisplayCopy = (
  transactionType: "Swap" | "Give Away",
  status: ItemUpdateStatus,
  title?: string,
  message?: string
) => {
  if (status === "To Confirm" && transactionType === "Swap") {
    return {
      title: "New swap request",
      message: "Someone wants to swap with your item.",
    };
  }

  if (status === "To Confirm" && transactionType === "Give Away") {
    return {
      title: "New giveaway request",
      message: "Someone is interested in your giveaway item.",
    };
  }

  if (status === "Cancelled") {
    const noun = transactionType === "Swap" ? "trade" : "giveaway";
    return {
      title: "Transaction Cancelled",
      message: `This ${noun} transaction was cancelled.`,
    };
  }

  return {
    title: title || "Item update",
    message: message || "Your transaction has an update.",
  };
};

const resolveEffectiveTradeStatus = ({
  trade,
  requestedPost,
  offeredPost,
  requestedItemHasCompletedTrade,
  offeredItemHasCompletedTrade,
}: {
  trade: any;
  requestedPost?: any;
  offeredPost?: any;
  requestedItemHasCompletedTrade?: boolean;
  offeredItemHasCompletedTrade?: boolean;
}): ItemUpdateStatus => {
  const rawStatus = mapStatusFromTrade(trade?.status);
  if (
    isTradeBlockedByItemState({
      tradeId: trade?.id,
      rawStatus,
      requestedPost,
      offeredPost,
      requestedItemHasCompletedTrade,
      offeredItemHasCompletedTrade,
    })
  ) {
    return "Cancelled";
  }

  return rawStatus;
};

const buildAlertFromTradeUpdate = (item: ItemUpdate): CommunityAlertItem => {
  const copy = buildTransactionAlertCopy({
    transactionType: item.transactionType,
    status: item.status,
    isIncoming: item.isIncoming,
  });

  return {
    id: `trade-${item.id}`,
    source: "tradeRequest",
    type: "admin_notice",
    title: copy.title,
    message: copy.message,
    details: copy.details,
    category:
      item.status === "Cancelled" ? "Transaction Cancelled" : "Transaction",
    postId: item.requestedPostId,
    tradeRequestId: item.id,
    actorUserId: item.isIncoming ? item.requesterId : item.ownerId,
    transactionType: item.transactionType,
    status: item.status,
    createdAt: item.createdAt,
    isRead: false,
  };
};

const getSortableTime = (value: any) => {
  try {
    if (typeof value?.toMillis === "function") return value.toMillis();
    if (typeof value?.toDate === "function") return value.toDate().getTime();
    if (value instanceof Date) return value.getTime();
    if (typeof value === "string" || typeof value === "number") {
      const parsed = new Date(value).getTime();
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  } catch {
    return 0;
  }
};

const classifyNotificationAlert = (data: any): CommunityAlertItem | null => {
  const rawType = String(data?.type || "").toUpperCase();
  let title = String(data?.title || "").trim();
  let message = String(data?.message || "").trim();
  const status = String(data?.status || "").trim();
  const transactionType = String(data?.transactionType || "").trim();
  let details = String(data?.details || data?.reason || "").trim();
  let category =
    rawType === "ITEM_UPDATE" ? "Transaction Alerts" : "System and Safety";

  if (rawType === "ITEM_UPDATE") {
    const copy = buildTransactionAlertCopy({
      transactionType,
      status,
      isIncoming: true,
    });

    if (status === "Cancelled") {
      title = copy.title;
      message = copy.message;
      details = "";
      category = "Transaction Cancelled";
    } else {
      title = title || copy.title;
      message = message || copy.message;
      details = details || copy.details;
    }
  }

  const lowerTitle = title.toLowerCase();
  const lowerMessage = message.toLowerCase();
  const combined = `${lowerTitle} ${lowerMessage}`.trim();

  if (!title && !message) return null;

  let type: CommunityAlertItem["type"] = "system";

  const isEvent =
    !!data?.eventId ||
    rawType === "EVENT" ||
    combined.includes("event") ||
    combined.includes("rescheduled") ||
    combined.includes("cancelled event");

  const isAccountAction =
    rawType === "ACCOUNT_ACTION" ||
    combined.includes("warning") ||
    combined.includes("restricted") ||
    combined.includes("suspension") ||
    combined.includes("suspended") ||
    combined.includes("ban");

  const isSocial =
    rawType === "SOCIAL" ||
    combined.includes("liked your post") ||
    combined.includes("liked your diy") ||
    combined.includes("rated you") ||
    combined.includes("rated your transaction");

  const isAdminNotice =
    rawType === "ADMIN_NOTICE" ||
    rawType === "SYSTEM_ALERT" ||
    combined.includes("admin") ||
    combined.includes("reviewed") ||
    combined.includes("decision");

  if (isEvent) {
    type = "event";
    category = "Event Notifications";
  } else if (rawType === "ITEM_UPDATE") {
    type = "admin_notice";
    category = status === "Cancelled" ? "Transaction Cancelled" : "Transaction Alerts";
  } else if (isAccountAction) {
    type = "account_action";
    category = "Account Actions";
  } else if (isSocial) {
    type = "social";
    category =
      combined.includes("rated you") || combined.includes("rated your transaction")
        ? "Ratings"
        : "Social Alerts";
  } else if (isAdminNotice) {
    type = "admin_notice";
    category = "Admin Updates";
  }

  return {
    id: "",
    source: "notifications",
    type,
    title: title || "Community Alert",
    message: message || "You have a new community alert.",
    details,
    category,
    postId: data?.postId || "",
    tradeRequestId: data?.tradeRequestId || "",
    interestedId: data?.interestedId || "",
    actorUserId:
      data?.actorUserId ||
      data?.raterId ||
      data?.interestedId ||
      data?.reporterId ||
      data?.reportedUserId ||
      "",
    transactionType,
    reporterId: data?.reporterId || "",
    reportUserId: data?.reportedUserId || "",
    status: status || undefined,
    rating: Number(data?.rating || 0),
    review: data?.review || "",
    createdAt: data?.createdAt,
    isRead: !!(data?.isRead || data?.read),
  };
};

const buildReportAlert = ({
  id,
  data,
  isReporter,
}: {
  id: string;
  data: any;
  isReporter: boolean;
}): CommunityAlertItem => {
  const reason =
    String(data?.reason || data?.details || data?.category || data?.type || "").trim() ||
    "Report submitted";
  const status = String(data?.status || "").trim();

  return {
    id,
    source: "report",
    type: "user_report",
    title: isReporter ? "Report Submitted" : "Report Update",
    message: isReporter
      ? "Your report has been submitted. Please wait for admin review."
      : "A report involving your account or content has been recorded.",
    details: isReporter
      ? `Reason: ${reason}${status ? `\nStatus: ${status}` : ""}`
      : `Reason: ${reason}${status ? `\nStatus: ${status}` : ""}`,
    category: isReporter ? "My Reports" : "Reports",
    postId: data?.postId || data?.reportedPostId || "",
    reporterId: data?.reporterId || "",
    reportUserId: data?.reportedUserId || "",
    status: status || undefined,
    createdAt: data?.createdAt,
    isRead: !!(data?.userIsRead || data?.isRead || data?.read),
  };
};

const buildTransactionReportAlert = ({
  id,
  tradeRequestId,
  data,
  isReporter,
}: {
  id: string;
  tradeRequestId: string;
  data: TransactionReportRecord;
  isReporter: boolean;
}): CommunityAlertItem => {
  const reason = String(data?.details || data?.category || "Report submitted").trim();

  return {
    id,
    source: "report",
    type: "user_report",
    title: isReporter ? "Report Submitted" : "Report Update",
    message: isReporter
      ? "Your transaction report has been submitted for review."
      : "A transaction report involving you has been recorded.",
    details: `Reason: ${reason}\nStatus: ${data?.status || "pending"}`,
    category: isReporter ? "My Reports" : "Reports",
    actorUserId: data?.reporterId || "",
    reporterId: data?.reporterId || "",
    reportUserId: data?.reportedUserId || "",
    tradeRequestId,
    status: data?.status || "pending",
    createdAt: data?.createdAt,
    isRead: false,
  };
};

/* ============================================
   ITEM UPDATE CARD
============================================ */

const ItemUpdateCard = ({ item }: { item: ItemUpdate }) => {
  const router = useRouter();
  const [wantedPost, setWantedPost] = useState<any>(null);
  const [offeredPost, setOfferedPost] = useState<any>(null);
  const [otherUser, setOtherUser] = useState<any>(null);

  const uid = getAuth().currentUser?.uid || "";
  const isIncoming = item.isIncoming;
  const isRequester = uid === item.requesterId;

  useEffect(() => {
    const load = async () => {
      if (item.requestedPostId) {
        const snap = await getDoc(doc(db, "posts", item.requestedPostId));
        if (snap.exists()) {
          const d = snap.data() as any;
          setWantedPost({
            id: snap.id,
            imageUrl: d.images?.[0],
            clothingType: d.clothingType,
            size: d.size,
            condition: d.condition,
          });
        }
      }

      if (item.offeredPostId) {
        const snap = await getDoc(doc(db, "posts", item.offeredPostId));
        if (snap.exists()) {
          const d = snap.data() as any;
          setOfferedPost({
            id: snap.id,
            imageUrl: d.images?.[0],
            clothingType: d.clothingType,
            size: d.size,
            condition: d.condition,
          });
        }
      }

      const otherId = isIncoming ? item.requesterId : item.ownerId;

      if (otherId) {
        const usnap = await getDoc(doc(db, "users", otherId));
        if (usnap.exists()) {
          setOtherUser(usnap.data());
        }
      }
    };

    load();
  }, [
    item.requestedPostId,
    item.offeredPostId,
    item.requesterId,
    item.ownerId,
    isIncoming,
  ]);

  const primaryItem = isRequester ? wantedPost : offeredPost;
  const secondaryItem = isRequester ? offeredPost : wantedPost;

  const primaryLabel = isRequester ? "Requested Item" : "Offered Item";
  const secondaryLabel = isRequester ? "Offered Item" : "Requested Item";

  const openScreen = () => {
    let path: any = "/confirmTransaction";

    if (item.status === "Completed") path = "/completedTransaction";
    else if (item.status === "Cancelled") path = "/cancelledTransaction";
    else if (item.status === "Receive") path = "/receive";
    else if (item.status === "Arrange Meet Up") path = "/arrangeMeetup";

    router.push({
      pathname: path,
      params: { tradeRequestId: item.id },
    });
  };

  return (
    <TouchableOpacity style={stylesUpdate.card} onPress={openScreen}>
      <View style={stylesUpdate.headerRow}>
        <View style={stylesUpdate.leftHeader}>
          <Ionicons
            name={item.transactionType === "Swap" ? "swap-horizontal" : "gift"}
            size={18}
            color={THEME.pink}
          />
          <Text style={stylesUpdate.typeText}>{item.transactionType}</Text>
        </View>

        <View
          style={[
            stylesUpdate.badge,
            { borderColor: getStatusColor(item.status) },
          ]}
        >
          <Text
            style={[
              stylesUpdate.badgeText,
              { color: getStatusColor(item.status) },
            ]}
          >
            {item.status}
          </Text>
        </View>
      </View>

      {item.status === "To Confirm" && (
        <Text style={stylesUpdate.pendingText}>
          Pending — waiting for other user to accept
        </Text>
      )}

      <View style={stylesUpdate.itemBox}>
        <Text style={stylesUpdate.itemLabel}>{primaryLabel}</Text>

        <View style={stylesUpdate.itemContentRow}>
          {primaryItem?.imageUrl ? (
            <Image source={{ uri: primaryItem.imageUrl }} style={stylesUpdate.thumb} />
          ) : (
            <View style={stylesUpdate.thumbPlaceholder}>
              <Ionicons name="image" size={20} color="#999" />
            </View>
          )}

          <View style={{ flex: 1 }}>
            <Text style={stylesUpdate.itemTitle}>
              {primaryItem?.clothingType || "—"}
            </Text>
            <Text style={stylesUpdate.itemMeta}>
              Size: {primaryItem?.size || "—"} · Condition:{" "}
              {primaryItem?.condition || "—"}
            </Text>
          </View>
        </View>
      </View>

      <View style={stylesUpdate.itemBox}>
        <Text style={stylesUpdate.itemLabel}>{secondaryLabel}</Text>

        <View style={stylesUpdate.itemContentRow}>
          {secondaryItem?.imageUrl ? (
            <Image source={{ uri: secondaryItem.imageUrl }} style={stylesUpdate.thumb} />
          ) : (
            <View style={stylesUpdate.thumbPlaceholder}>
              <Ionicons name="cube" size={20} color="#999" />
            </View>
          )}

          <View style={{ flex: 1 }}>
            <Text style={stylesUpdate.itemTitle}>
              {secondaryItem?.clothingType || "—"}
            </Text>
            <Text style={stylesUpdate.itemMeta}>
              Size: {secondaryItem?.size || "—"} · Condition:{" "}
              {secondaryItem?.condition || "—"}
            </Text>
          </View>
        </View>
      </View>

      {otherUser && (
        <View style={stylesUpdate.bottomUserRow}>
          <Image
            source={{
              uri:
                otherUser.photoURL ||
                "https://cdn-icons-png.flaticon.com/512/149/149071.png",
            }}
            style={stylesUpdate.bottomUserPic}
          />

          <View>
            <Text style={stylesUpdate.bottomDisplayName}>
              {`${otherUser.firstName || ""} ${otherUser.lastName || ""}`.trim() ||
                "User"}
            </Text>

            <Text style={stylesUpdate.bottomUsername}>
              @{otherUser.username || "username"}
            </Text>
          </View>
        </View>
      )}

      <View style={stylesUpdate.footerRow}>
        <Text style={stylesUpdate.footerNote}>Open details</Text>
        <Ionicons name="chevron-forward" size={18} color="#999" />
      </View>
    </TouchableOpacity>
  );
};

/* ============================================
   COMMUNITY ALERT CARD
============================================ */

const CommunityAlertCard = ({
  item,
  onPress,
}: {
  item: CommunityAlertItem;
  onPress: () => void;
}) => {
  const isRatingAlert = /rated you|rating/i.test(`${item.title} ${item.message}`);
  const isTransactionAlert = !!item.transactionType;
  const iconName = isRatingAlert
    ? "star"
    : isTransactionAlert
    ? getTransactionIconName(item.transactionType)
    : getAlertIcon(item.type);
  const iconColor = isRatingAlert
    ? "#F59E0B"
    : isTransactionAlert
    ? THEME.pink
    : getAlertColor(item.type);
  const statusColor = item.status ? getStatusColor(item.status) : THEME.pink;

  return (
    <TouchableOpacity
      style={[stylesAlert.card, !item.isRead && stylesAlert.cardUnread]}
      onPress={onPress}
      activeOpacity={0.9}
    >
      <View style={stylesAlert.headerRow}>
        <View style={stylesAlert.leftHeader}>
          <View
            style={[
              stylesAlert.iconWrap,
              { backgroundColor: `${iconColor}18` },
            ]}
          >
            <Ionicons name={iconName as any} size={20} color={iconColor} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={stylesAlert.title}>{item.title}</Text>
            {!!item.createdAt && (
              <Text style={stylesAlert.dateText}>
                {formatAlertDate(item.createdAt)}
              </Text>
            )}
          </View>
        </View>

        {!item.isRead && <View style={stylesAlert.unreadDot} />}
      </View>

      <Text style={stylesAlert.message} numberOfLines={1}>
        {getOneSentenceMessage(item.message)}
      </Text>

      {!!item.details && (
        <Text style={stylesAlert.previewDetail} numberOfLines={2}>
          {item.details}
        </Text>
      )}

      {!!item.category && item.category !== "Transaction Alerts" && (
        <View style={stylesAlert.metaRow}>
          <Text style={stylesAlert.metaLabel}>Category:</Text>
          <Text style={stylesAlert.metaValue}>{item.category}</Text>
        </View>
      )}

      {!!item.status && (
        <View
          style={[
            stylesAlert.statusPill,
            {
              borderColor: statusColor,
              backgroundColor: `${statusColor}16`,
            },
          ]}
        >
          <Text style={[stylesAlert.statusText, { color: statusColor }]}>
            {String(item.status).toUpperCase()}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const ItemNotificationCard = ({
  item,
  onPress,
}: {
  item: ItemNotification;
  onPress: () => void;
}) => {
  const iconName =
    item.transactionType === "Swap" ? "swap-horizontal" : "gift-outline";
  const statusColor = getStatusColor(item.status);

  return (
    <TouchableOpacity style={stylesAlert.row} onPress={onPress} activeOpacity={0.85}>
      <View style={[stylesAlert.rowIconWrap, { backgroundColor: `${statusColor}18` }]}>
        <Ionicons name={iconName as any} size={22} color={statusColor} />
      </View>

      <View style={stylesAlert.rowContent}>
        <View style={stylesUpdate.notificationMetaRow}>
          <View style={stylesUpdate.notificationTypePill}>
            <Ionicons name={iconName as any} size={14} color={THEME.pink} />
            <Text style={stylesUpdate.notificationTypeText}>{item.transactionType}</Text>
          </View>

          <View
            style={[
              stylesUpdate.badge,
              stylesUpdate.notificationBadge,
              { borderColor: statusColor },
            ]}
          >
            <Text style={[stylesUpdate.badgeText, { color: statusColor }]}>
              {item.status}
            </Text>
          </View>
        </View>

        <Text
          style={[
            stylesAlert.rowTitle,
            item.isRead ? stylesAlert.titleRead : stylesAlert.titleUnread,
            stylesUpdate.notificationTitle,
          ]}
          numberOfLines={2}
        >
          {item.title}
        </Text>

        <Text
          style={[
            stylesAlert.rowMessage,
            !item.isRead && stylesAlert.messageUnread,
          ]}
          numberOfLines={1}
        >
          {getOneSentenceMessage(item.message)}
        </Text>

        {!!item.createdAt && (
          <Text
            style={[
              stylesAlert.rowDateText,
              !item.isRead && stylesAlert.dateUnread,
            ]}
          >
            {formatAlertDate(item.createdAt)}
          </Text>
        )}
      </View>

      {!item.isRead && <View style={stylesAlert.rowUnreadDot} />}
    </TouchableOpacity>
  );
};

/* ============================================
   MAIN NOTIFICATION SCREEN
============================================ */

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"item" | "event" | "alert">("item");

  const [communityAlerts, setCommunityAlerts] = useState<CommunityAlertItem[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(true);
  const [eventNotifications, setEventNotifications] = useState<CommunityAlertItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<CommunityAlertItem | null>(null);
  const [fallbackReadIds, setFallbackReadIds] = useState<string[]>([]);
  const [alertDetail, setAlertDetail] = useState<AlertDetailState>({
    post: null,
    requestedPost: null,
    offeredPost: null,
    actorUser: null,
    tradeRequest: null,
  });
  const [loadingAlertDetail, setLoadingAlertDetail] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [transactionFilter, setTransactionFilter] =
    useState<TransactionFilter>("ALL");
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("ALL");
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  const [tradeRequests, setTradeRequests] = useState<TradeRequestDoc[]>([]);
  const [itemNotifications, setItemNotifications] = useState<ItemNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showItemUpdatesModal, setShowItemUpdatesModal] = useState(false);
  const [showRestrictionModal, setShowRestrictionModal] = useState(false);
  const [selectedRestrictionAlert, setSelectedRestrictionAlert] =
    useState<CommunityAlertItem | null>(null);
  const [notificationModalFilter, setNotificationModalFilter] =
    useState<NotificationModalFilter>("ALL");

  const uid = getAuth().currentUser?.uid || null;

  useEffect(() => {
    let active = true;

    const loadAdminClaim = async () => {
      const user = getAuth().currentUser;
      if (!user) {
        if (active) setIsAdminUser(false);
        return;
      }

      try {
        const token = await user.getIdTokenResult();
        if (active) {
          setIsAdminUser(token.claims?.isAdmin === true);
        }
      } catch (error) {
        if (active) setIsAdminUser(false);
        console.log("loadAdminClaim error:", error);
      }
    };

    loadAdminClaim();

    return () => {
      active = false;
    };
  }, [uid]);

  const fetchAll = useCallback(async () => {
    if (!uid) {
      setTradeRequests([]);
      setItemNotifications([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setLoading(true);

    try {
      const qReq = query(
        collection(db, "tradeRequests"),
        where("requesterId", "==", uid)
      );
      const qOwn = query(
        collection(db, "tradeRequests"),
        where("ownerId", "==", uid)
      );
      const qItemNotifications = query(
        collection(db, "notifications"),
        where("userId", "==", uid)
      );

      const [snapReq, snapOwn, notificationSnap, storedReadItems] = await Promise.all([
        getDocs(qReq),
        getDocs(qOwn),
        getDocs(qItemNotifications),
        AsyncStorage.getItem(getReadItemNotificationsStorageKey(uid)),
      ]);

      const combined = [
        ...snapReq.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
        ...snapOwn.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
      ];

      const requestedPostIds = Array.from(
        new Set(
          combined
            .map((item: any) => String(item.requestedPostId || ""))
            .filter(Boolean)
        )
      );

      const requestedPostEntries = await Promise.all(
        requestedPostIds.map(async (postId) => {
          try {
            const snap = await getDoc(doc(db, "posts", postId));
            return [postId, snap.exists() ? { id: snap.id, ...(snap.data() as any) } : null] as const;
          } catch {
            return [postId, null] as const;
          }
        })
      );

      const requestedPostMap = new Map<string, any>(requestedPostEntries);

      const offeredPostIds = Array.from(
        new Set(
          combined
            .map((item: any) => String(item.offeredPostId || ""))
            .filter(Boolean)
        )
      );

      const offeredPostEntries = await Promise.all(
        offeredPostIds.map(async (postId) => {
          try {
            const snap = await getDoc(doc(db, "posts", postId));
            return [postId, snap.exists() ? { id: snap.id, ...(snap.data() as any) } : null] as const;
          } catch {
            return [postId, null] as const;
          }
        })
      );

      const offeredPostMap = new Map<string, any>(offeredPostEntries);

      const completedRequestedPostIds = new Set(
        combined
          .filter((item: any) => mapStatusFromTrade(item.status) === "Completed")
          .map((item: any) => String(item.requestedPostId || ""))
          .filter(Boolean)
      );

      const completedOfferedPostIds = new Set(
        combined
          .filter(
            (item: any) =>
              mapStatusFromTrade(item.status) === "Completed" &&
              mapTransactionTypeFromTrade(item.type) === "Swap"
          )
          .map((item: any) => String(item.offeredPostId || ""))
          .filter(Boolean)
      );

      const staleTradeUpdates: Promise<void>[] = [];

      const uniqueMap = new Map<string, TradeRequestDoc>();
      combined.forEach((item) => {
        const requestedPost = requestedPostMap.get(String((item as any).requestedPostId || ""));
        const offeredPost = offeredPostMap.get(String((item as any).offeredPostId || ""));
        const effectiveStatus = resolveEffectiveTradeStatus({
          trade: item,
          requestedPost,
          offeredPost,
          requestedItemHasCompletedTrade:
            completedRequestedPostIds.has(String((item as any).requestedPostId || "")) &&
            mapStatusFromTrade((item as any).status) !== "Completed",
          offeredItemHasCompletedTrade:
            completedOfferedPostIds.has(String((item as any).offeredPostId || "")) &&
            mapStatusFromTrade((item as any).status) !== "Completed",
        });

        if (
          effectiveStatus === "Cancelled" &&
          mapStatusFromTrade((item as any).status) !== "Cancelled" &&
          mapStatusFromTrade((item as any).status) !== "Completed"
        ) {
          let cancellationReason = "Another request was selected for this item.";

          if (
            completedOfferedPostIds.has(String((item as any).offeredPostId || "")) &&
            mapTransactionTypeFromTrade((item as any).type) === "Swap"
          ) {
            cancellationReason =
              "This request was cancelled because the offered item was already used in a completed transaction.";
          } else if (
            completedRequestedPostIds.has(String((item as any).requestedPostId || ""))
          ) {
            cancellationReason =
              "This request was cancelled because the item is already part of a completed transaction.";
          } else if (
            offeredPost?.isLocked === true &&
            !!offeredPost?.lockedTradeRequestId &&
            offeredPost.lockedTradeRequestId !== (item as any).id
          ) {
            cancellationReason =
              "This request was cancelled because the offered item was already committed to another transaction.";
          }

          staleTradeUpdates.push(
            updateDoc(doc(db, "tradeRequests", String((item as any).id)), {
              status: "Cancelled",
              updatedAt: new Date(),
              cancellationReason,
              cancelSource: "Notifications Reconcile",
            }).catch(() => {})
          );
        }

        uniqueMap.set(item.id, {
          ...(item as TradeRequestDoc),
          status: effectiveStatus,
        });
      });

      if (staleTradeUpdates.length > 0) {
        await Promise.all(staleTradeUpdates);
      }

      setTradeRequests(Array.from(uniqueMap.values()));

      const readItemIds = new Set<string>(
        storedReadItems ? (JSON.parse(storedReadItems) as string[]) : []
      );

      const itemRows: ItemNotification[] = notificationSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((n: any) => n.type === "ITEM_UPDATE")
        .map((n: any) => {
          const transactionType = mapTransactionTypeFromTrade(
            n.transactionType || n.type
          );
          const relatedTrade = uniqueMap.get(String(n.tradeRequestId || n.transactionId || ""));
          const status = relatedTrade
            ? mapStatusFromTrade(relatedTrade.status)
            : mapStatusFromTrade(n.status);
          const copy = getItemNotificationDisplayCopy(
            transactionType,
            status,
            n.title,
            n.message
          );

          return {
            id: n.id,
            transactionId: n.transactionId ? String(n.transactionId) : undefined,
            tradeRequestId: n.tradeRequestId ? String(n.tradeRequestId) : undefined,
            postId: n.postId ? String(n.postId) : undefined,
            transactionType,
            status,
            title: copy.title,
            message: copy.message,
            createdAt: n.createdAt || new Date(),
            isRead: n.isRead === true || readItemIds.has(n.id),
          };
        })
        .sort(
          (a, b) => getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
        );

      setItemNotifications(itemRows);
    } catch (error) {
      console.log("fetchAll error:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [uid]);

  const fetchCommunityAlerts = useCallback(async () => {
    if (!uid) {
      setCommunityAlerts([]);
      setLoadingAlerts(false);
      return;
    }

    setLoadingAlerts(true);

    try {
      const qUserNotifications = query(
        collection(db, "notifications"),
        where("userId", "==", uid)
      );
      const reporterReportsQuery = query(
        collection(db, "reports"),
        where("reporterId", "==", uid)
      );
      const reportedReportsQuery = query(
        collection(db, "reports"),
        where("reportedUserId", "==", uid)
      );
      const tradeReportsPromise = isAdminUser
        ? getDocs(collection(db, "tradeRequests"))
        : Promise.all([
            getDocs(
              query(collection(db, "tradeRequests"), where("ownerId", "==", uid))
            ),
            getDocs(
              query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
            ),
          ]);
      const userSubmittedReportsPromise = isAdminUser
        ? getDocs(collection(db, "users"))
        : Promise.resolve(null);

      const [
        snap,
        reporterReportsSnap,
        reportedReportsSnap,
        tradeReportsResult,
        userSubmittedReportsResult,
        storedReadAlerts,
        userSnap,
      ] =
        await Promise.all([
          getDocs(qUserNotifications),
          getDocs(reporterReportsQuery),
          getDocs(reportedReportsQuery),
          tradeReportsPromise,
          userSubmittedReportsPromise,
          AsyncStorage.getItem(getReadAlertsStorageKey(uid)),
          getDoc(doc(db, "users", uid)),
        ]);

      const readAlertIds = new Set<string>(
        storedReadAlerts ? (JSON.parse(storedReadAlerts) as string[]) : []
      );

      const alerts = snap.docs
        .map((d) => {
          const raw = d.data() as any;
          if (raw?.type === "ITEM_UPDATE" || raw?.eventId) return null;
          const alert = classifyNotificationAlert(d.data());
          return alert
            ? { ...alert, id: d.id, isRead: !!alert.isRead || readAlertIds.has(d.id) }
            : null;
        })
        .filter(Boolean)
        .sort(
          (a: any, b: any) =>
            getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
        ) as CommunityAlertItem[];

      const userData = userSnap.exists() ? (userSnap.data() as any) : null;
      const restrictionAlerts: CommunityAlertItem[] = [];
      const nowMs = Date.now();

      const tradeUntil =
        userData?.tradeSuspendedUntil?.toDate?.()?.getTime?.() ||
        userData?.tradeRestrictedUntil?.toDate?.()?.getTime?.() ||
        userData?.tradingSuspendedUntil?.toDate?.()?.getTime?.() ||
        0;

      if (userData?.tradeLimitedFeatures === true && tradeUntil > nowMs) {
        restrictionAlerts.push({
          id: `restriction-trade-${uid}`,
          type: "warning",
          source: "system",
          title: "Transaction restriction active",
          message: "You are temporarily restricted from starting transactions.",
          details: `Restriction ends on ${new Date(tradeUntil).toLocaleString()}.`,
          category: "Restriction",
          status: "active",
          createdAt: userData?.tradeSuspendedAt || userData?.updatedAt || new Date(),
          isRead: readAlertIds.has(`restriction-trade-${uid}`),
        });
      }

      const reportUntil =
        userData?.reportRestrictedUntil?.toDate?.()?.getTime?.() || 0;

      if (userData?.reportingDisabled === true && reportUntil > nowMs) {
        restrictionAlerts.push({
          id: `restriction-report-${uid}`,
          type: "warning",
          source: "system",
          title: "Report restriction active",
          message: "You are temporarily restricted from submitting reports.",
          details: `Restriction ends on ${new Date(reportUntil).toLocaleString()}.`,
          category: "Restriction",
          status: "active",
          createdAt: userData?.reportRestrictedAt || userData?.updatedAt || new Date(),
          isRead: readAlertIds.has(`restriction-report-${uid}`),
        });
      }

      const reportMap = new Map<string, CommunityAlertItem>();

      reporterReportsSnap.docs.forEach((d) => {
        const alertId = `reporter-${d.id}`;
        const baseAlert = buildReportAlert({
          id: alertId,
          data: d.data(),
          isReporter: true,
        });
        reportMap.set(
          alertId,
          { ...baseAlert, isRead: !!baseAlert.isRead || readAlertIds.has(alertId) }
        );
      });

      reportedReportsSnap.docs.forEach((d) => {
        const alertId = `reported-${d.id}`;
        const baseAlert = buildReportAlert({
          id: alertId,
          data: d.data(),
          isReporter: false,
        });
        reportMap.set(
          alertId,
          { ...baseAlert, isRead: !!baseAlert.isRead || readAlertIds.has(alertId) }
        );
      });

      const addSubmittedReports = (userId: string, userData: any) => {
        const reports = Array.isArray(userData?.submittedReports)
          ? (userData.submittedReports as SubmittedReportRecord[])
          : [];

        reports.forEach((entry, index) => {
          const alertId = `submitted-${userId}-${entry?.id || index}`;
          const baseAlert = buildReportAlert({
            id: alertId,
            data: entry,
            isReporter: entry?.reporterId === uid || isAdminUser,
          });

          reportMap.set(
            alertId,
            {
              ...baseAlert,
              id: alertId,
              isRead: !!baseAlert.isRead || readAlertIds.has(alertId),
            }
          );
        });
      };

      addSubmittedReports(uid, userData);

      if (isAdminUser && userSubmittedReportsResult) {
        (userSubmittedReportsResult as any).docs.forEach((docSnap: any) => {
          if (docSnap.id === uid) return;
          addSubmittedReports(docSnap.id, docSnap.data() as any);
        });
      }

      const tradeReportDocs = new Map<string, any>();

      if (isAdminUser) {
        (tradeReportsResult as any).docs.forEach((docSnap: any) => {
          tradeReportDocs.set(docSnap.id, docSnap);
        });
      } else {
        (tradeReportsResult as any[]).forEach((snapGroup: any) => {
          snapGroup.docs.forEach((docSnap: any) => {
            tradeReportDocs.set(docSnap.id, docSnap);
          });
        });
      }

      tradeReportDocs.forEach((docSnap, tradeId) => {
        const tradeData = docSnap.data() as any;
        const reports = Array.isArray(tradeData?.transactionReports)
          ? (tradeData.transactionReports as TransactionReportRecord[])
          : [];

        reports.forEach((entry, index) => {
          const isReporter = entry?.reporterId === uid;
          const isReported = entry?.reportedUserId === uid;

          if (!isAdminUser && !isReporter && !isReported) {
            return;
          }

          const alertId = `trade-report-${tradeId}-${entry?.id || index}`;
          const baseAlert = buildTransactionReportAlert({
            id: alertId,
            tradeRequestId: tradeId,
            data: entry,
            isReporter: isAdminUser ? false : isReporter,
          });

          reportMap.set(
            alertId,
            { ...baseAlert, isRead: !!baseAlert.isRead || readAlertIds.has(alertId) }
          );
        });
      });

      setCommunityAlerts(
        [...restrictionAlerts, ...alerts, ...Array.from(reportMap.values())].sort(
          (a, b) => getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
        )
      );
    } catch (error) {
      console.log("fetchCommunityAlerts error:", error);
    } finally {
      setLoadingAlerts(false);
    }
  }, [isAdminUser, uid]);

  const fetchEventNotifications = useCallback(async () => {
    if (!uid) {
      setEventNotifications([]);
      setLoadingEvents(false);
      return;
    }

    setLoadingEvents(true);

    try {
      const [eventSnap, notificationSnap, storedReadItems] = await Promise.all([
        getDocs(query(collection(db, "events"))),
        getDocs(query(collection(db, "notifications"), where("userId", "==", uid))),
        AsyncStorage.getItem(getReadEventNotificationsStorageKey(uid)),
      ]);

      const readIds = new Set<string>(
        storedReadItems ? (JSON.parse(storedReadItems) as string[]) : []
      );

      const createdEventNotifications: CommunityAlertItem[] = eventSnap.docs.map((d) => {
        const data = d.data() as any;
        const title =
          data.title || data.eventTitle || data.name || "Community Event";
        const date = formatEventScheduleDate(data);

        return {
          id: `event-created-${d.id}`,
          type: "event",
          source: "event",
          eventId: d.id,
          title: "New community event",
          message: `${title} is happening on ${date}. Tap for details.`,
          details: data.description || "",
          category: "Event",
          status: "created",
          createdAt: data.createdAt || data.eventDate || data.date,
          isRead: readIds.has(`event-created-${d.id}`),
        };
      });

      const joinedEventNotifications: CommunityAlertItem[] = notificationSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((n: any) => !!n.eventId)
        .map((n: any) => ({
          id: `event-joined-${n.id}`,
          type: "event" as const,
          source: "event" as const,
          eventId: String(n.eventId),
          title: n.title || "Joined event",
          message: n.message || "You joined this event.",
          details: "",
          category: "Event",
          status: "joined",
          createdAt: n.createdAt || new Date(),
          isRead: readIds.has(`event-joined-${n.id}`),
        }));

      const merged = [...joinedEventNotifications, ...createdEventNotifications].sort(
        (a, b) => getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
      );

      setEventNotifications(merged);
    } catch (error) {
      console.log("fetchEventNotifications error:", error);
    } finally {
      setLoadingEvents(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      fetchAll();
      fetchEventNotifications();
      fetchCommunityAlerts();
    }, [fetchAll, fetchEventNotifications, fetchCommunityAlerts])
  );

  const markEventNotificationAsRead = async (item: CommunityAlertItem) => {
    if (!uid || item.isRead) return;

    try {
      const storageKey = getReadEventNotificationsStorageKey(uid);
      const current = await AsyncStorage.getItem(storageKey);
      const ids = new Set<string>(current ? (JSON.parse(current) as string[]) : []);
      ids.add(item.id);
      await AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(ids)));

      setEventNotifications((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry))
      );
    } catch (error) {
      console.log("markEventNotificationAsRead error:", error);
    }
  };

  const markItemNotificationAsRead = async (item: ItemNotification) => {
    if (!uid || item.isRead) return;

    try {
      await updateDoc(doc(db, "notifications", item.id), {
        isRead: true,
        read: true,
      });

      const storageKey = getReadItemNotificationsStorageKey(uid);
      const current = await AsyncStorage.getItem(storageKey);
      const ids = new Set<string>(current ? (JSON.parse(current) as string[]) : []);
      ids.add(item.id);
      await AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(ids)));

      setItemNotifications((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, isRead: true } : entry
        )
      );
    } catch (error) {
      console.log("markItemNotificationAsRead error:", error);
    }
  };

  const markAlertAsRead = async (alert: CommunityAlertItem) => {
    if (!uid || alert.isRead) return;

    try {
      const storageKey = getReadAlertsStorageKey(uid);
      const current = await AsyncStorage.getItem(storageKey);
      const ids = new Set<string>(current ? (JSON.parse(current) as string[]) : []);
      ids.add(alert.id);
      await AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(ids)));

      setCommunityAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, isRead: true } : a))
      );

      setEventNotifications((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, isRead: true } : a))
      );

      setFallbackReadIds((prev) =>
        prev.includes(alert.id) ? prev : [...prev, alert.id]
      );

      setSelectedAlert((prev) =>
        prev?.id === alert.id ? { ...prev, isRead: true } : prev
      );

      setSelectedRestrictionAlert((prev) =>
        prev?.id === alert.id ? { ...prev, isRead: true } : prev
      );

      if (alert.source === "notifications") {
        await updateDoc(doc(db, "notifications", alert.id), {
          isRead: true,
          read: true,
        });
      }
    } catch (error) {
      console.log("markAlertAsRead error:", error);
    }
  };

  const openRestrictionAlert = async (alert: CommunityAlertItem) => {
    await markAlertAsRead(alert);
    setSelectedRestrictionAlert(alert);
    setShowRestrictionModal(true);
  };

  const openAlertDetails = async (alert: CommunityAlertItem) => {
    setSelectedAlert(alert);
    setAlertDetail({
      post: null,
      requestedPost: null,
      offeredPost: null,
      actorUser: null,
      tradeRequest: null,
    });
    setLoadingAlertDetail(true);

    if (!alert.isRead) {
      await markAlertAsRead(alert);
      setSelectedAlert({ ...alert, isRead: true });
    }

    try {
      const [userSnap, tradeSnap, fallbackPostSnap] = await Promise.all([
        alert.actorUserId ? getDoc(doc(db, "users", alert.actorUserId)) : Promise.resolve(null),
        alert.tradeRequestId
          ? getDoc(doc(db, "tradeRequests", alert.tradeRequestId))
          : Promise.resolve(null),
        alert.postId ? getDoc(doc(db, "posts", alert.postId)) : Promise.resolve(null),
      ]);

      const tradeData =
        tradeSnap && "exists" in tradeSnap && tradeSnap.exists()
          ? (tradeSnap.data() as any)
          : null;

      const [requestedPostSnap, offeredPostSnap] = await Promise.all([
        tradeData?.requestedPostId
          ? getDoc(doc(db, "posts", tradeData.requestedPostId))
          : Promise.resolve(null),
        tradeData?.offeredPostId
          ? getDoc(doc(db, "posts", tradeData.offeredPostId))
          : Promise.resolve(null),
      ]);

      const requestedPost = buildPostPreview(requestedPostSnap);
      const offeredPost = buildPostPreview(offeredPostSnap);
      const singlePost = requestedPost || offeredPost || buildPostPreview(fallbackPostSnap);

      setAlertDetail({
        post: singlePost,
        requestedPost,
        offeredPost,
        actorUser:
          userSnap && "exists" in userSnap && userSnap.exists()
            ? {
                id: userSnap.id,
                ...(userSnap.data() as any),
              }
            : null,
        tradeRequest:
          tradeData
            ? {
                id: tradeSnap?.id || alert.tradeRequestId || "",
                requestedPostId: tradeData.requestedPostId,
                offeredPostId: tradeData.offeredPostId,
                requesterId: tradeData.requesterId,
                ownerId: tradeData.ownerId,
                status: tradeData.status,
                meetPlace: tradeData.meetPlace,
                meetDate: tradeData.meetDate,
                meetTime: tradeData.meetTime,
                cancellationReason: tradeData.cancellationReason,
                fulfillmentMethod: tradeData.fulfillmentMethod,
              }
            : null,
      });
    } catch (error) {
      console.log("openAlertDetails error:", error);
    } finally {
      setLoadingAlertDetail(false);
    }
  };

  const closeAlertDetails = () => {
    setSelectedAlert(null);
    setAlertDetail({
      post: null,
      requestedPost: null,
      offeredPost: null,
      actorUser: null,
      tradeRequest: null,
    });
    setLoadingAlertDetail(false);
  };

  const openAlertTransaction = () => {
    if (!selectedAlert?.tradeRequestId) return;

    let path: any = "/confirmTransaction";
    const status = selectedAlert.status || alertDetail.tradeRequest?.status;

    if (status === "Completed") path = "/completedTransaction";
    else if (status === "Cancelled") path = "/cancelledTransaction";
    else if (status === "Receive") path = "/receive";
    else if (status === "Arrange Meet Up") path = "/arrangeMeetup";

    closeAlertDetails();
    router.push({
      pathname: path,
      params: { tradeRequestId: selectedAlert.tradeRequestId },
    });
  };

  const openMessengerForAlert = async () => {
    const link = alertDetail.actorUser?.messengerLink?.trim();
    const username = alertDetail.actorUser?.messengerUsername?.trim();
    const url = link || (username ? `https://m.me/${username}` : "");

    if (!url) {
      Alert.alert("No Messenger", "This user has no Messenger details yet.");
      return;
    }

    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) {
      Alert.alert("Cannot Open Link", "This Messenger link cannot be opened.");
      return;
    }

    await Linking.openURL(url);
  };

  const updates: ItemUpdate[] = tradeRequests
    .filter((t) => {
      if (t.status === "Completed") return true;
      if (!t.requestedPostId) return false;
      if (t.type === "SWAP" && !t.offeredPostId) return false;
      return true;
    })
    .map((t) => ({
      id: t.id,
      transactionType: mapTransactionTypeFromTrade(t.type),
      status: mapStatusFromTrade(t.status),
      requestedPostId: t.requestedPostId,
      offeredPostId: t.offeredPostId,
      isIncoming: uid === t.ownerId,
      createdAt: t.createdAt,
      requesterId: t.requesterId,
      ownerId: t.ownerId,
      meetPlace: t.meetPlace,
      meetDate: t.meetDate,
      meetTime: t.meetTime,
    }));

  const sorted = [...updates].sort((a, b) => {
    const x = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (x !== 0) return x;
    return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
  });

  const filtered = sorted.filter((u) => {
    const matchStatus =
      statusFilter === "ALL" ? true : u.status === statusFilter;

    const matchType =
      transactionFilter === "ALL"
        ? true
        : u.transactionType === transactionFilter;

    return matchStatus && matchType;
  });

  const modalItemNotifications = itemNotifications.filter((n) => {
    if (notificationModalFilter === "UNREAD") return !n.isRead;
    if (notificationModalFilter === "ALL") return true;
    return n.transactionType === notificationModalFilter;
  });
  const hasItemUpdateRows = itemNotifications.length > 0 || filtered.length > 0;

  const openItemNotification = async (item: ItemNotification) => {
    await markItemNotificationAsRead(item);

    const relatedTransactionId = item.transactionId || item.tradeRequestId;
    if (!relatedTransactionId) return;

    try {
      const tradeSnap = await getDoc(doc(db, "tradeRequests", relatedTransactionId));

      if (!tradeSnap.exists()) {
        console.log("Related transaction missing:", relatedTransactionId);
        return;
      }

      const trade = tradeSnap.data() as TradeRequestDoc;
      const currentStatus = trade.status || item.status;

      setShowItemUpdatesModal(false);
      router.push({
        pathname: getTransactionPathFromStatus(currentStatus),
        params: { tradeRequestId: relatedTransactionId },
      });
    } catch (error) {
      console.log("openItemNotification error:", error);
    }
  };

  const inlineAllLabel =
    transactionFilter === "ALL" ? "All" : transactionFilter;
  const fallbackCommunityAlerts = sorted.map((item) => ({
    ...buildAlertFromTradeUpdate(item),
    isRead: fallbackReadIds.includes(`trade-${item.id}`),
  }));
  const mergedAlerts = [
    ...fallbackCommunityAlerts,
    ...eventNotifications,
    ...communityAlerts,
  ].sort(
    (a, b) => getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
  );
  const visibleCommunityAlerts =
    mergedAlerts.length > 0 ? mergedAlerts : fallbackCommunityAlerts;
  const filteredAlerts = visibleCommunityAlerts.filter((alert) => {
    if (alertFilter === "UNREAD") return !alert.isRead;
    if (alertFilter === "REPORTS") {
      return alert.type === "user_report" || alert.source === "report";
    }
    if (alertFilter === "RESTRICTIONS") {
      return alert.category === "Restriction";
    }
    return true;
  });
  const allAlertCount = visibleCommunityAlerts.length;
  const unreadAlertCount = visibleCommunityAlerts.filter((alert) => !alert.isRead).length;
  const reportAlertCount = visibleCommunityAlerts.filter(
    (alert) => alert.type === "user_report" || alert.source === "report"
  ).length;
  const restrictionAlertCount = visibleCommunityAlerts.filter(
    (alert) => alert.category === "Restriction"
  ).length;
  const allItemNotificationCount = itemNotifications.length;
  const swapItemNotificationCount = itemNotifications.filter(
    (item) => item.transactionType === "Swap"
  ).length;
  const giveawayItemNotificationCount = itemNotifications.filter(
    (item) => item.transactionType === "Give Away"
  ).length;
  const unreadItemNotificationCount = itemNotifications.filter(
    (item) => !item.isRead
  ).length;
  const notificationModalOptions: {
    label: string;
    value: NotificationModalFilter;
  }[] = [
    { label: `All (${allItemNotificationCount})`, value: "ALL" },
    { label: `Swap (${swapItemNotificationCount})`, value: "Swap" },
    { label: `Giveaway (${giveawayItemNotificationCount})`, value: "Give Away" },
    { label: `Unread (${unreadItemNotificationCount})`, value: "UNREAD" },
  ];
  const selectedAlertIsRatingAlert = selectedAlert
    ? /rated you|rating/i.test(`${selectedAlert.title} ${selectedAlert.message}`)
    : false;

  return (
    <View style={styles.container}>
      <View style={[styles.menu, { paddingTop: getMainScreenTopPadding(insets.top) }]}>
        {[
          { key: "item", label: "Item Updates" },
          { key: "event", label: "Events" },
          { key: "alert", label: "Inbox" },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setTab(t.key as any)}
            style={[styles.menuBtn, tab === t.key && styles.menuActive]}
          >
            <Text style={[styles.menuText, tab === t.key && styles.menuTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "event" ? (
        <>
          <ScrollView
            contentContainerStyle={{ paddingTop: 16, paddingBottom: 120 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchEventNotifications().finally(() => setRefreshing(false));
                }}
                colors={[THEME.pink]}
                tintColor={THEME.pink}
              />
            }
          >
            {eventNotifications.length > 0 ? (
              <EventsTabContent />
            ) : (
              <View style={stylesAlert.emptyWrap}>
                <Ionicons
                  name="calendar-outline"
                  size={38}
                  color={THEME.pink}
                />
                <Text style={stylesAlert.emptyTitle}>No event notifications yet</Text>
                <Text style={stylesAlert.emptyText}>
                  Event notifications will appear here once there are event updates for you.
                </Text>
              </View>
            )}
          </ScrollView>
          <BottomNav />
        </>
      ) : tab === "alert" ? (
        <>
          {loadingAlerts || loadingEvents ? (
            <ActivityIndicator
              size="large"
              color={THEME.pink}
              style={{ marginTop: 20 }}
            />
          ) : (
            <FlatList
              data={filteredAlerts}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingTop: 16, paddingBottom: 120 }}
              ListHeaderComponent={
                <View style={styles.filterSection}>
                  <Text style={styles.filterLabel}>Community Filters</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterRowContent}
                  >
                    {[
                      { label: `All (${allAlertCount})`, value: "ALL" as const },
                      { label: `Unread (${unreadAlertCount})`, value: "UNREAD" as const },
                      { label: `Reports (${reportAlertCount})`, value: "REPORTS" as const },
                      {
                        label: `Restrictions (${restrictionAlertCount})`,
                        value: "RESTRICTIONS" as const,
                      },
                    ].map((option) => {
                      const active = alertFilter === option.value;
                      return (
                        <TouchableOpacity
                          key={option.value}
                          onPress={() => setAlertFilter(option.value)}
                          style={[
                            styles.alertFilterChip,
                            active && styles.alertFilterChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.alertFilterText,
                              active && styles.alertFilterTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              }
              renderItem={({ item }) => (
                <CommunityAlertCard
                  item={item}
                  onPress={() => {
                    if (item.category === "Restriction") {
                      openRestrictionAlert(item);
                      return;
                    }

                    if (item.source === "event" && item.eventId) {
                      markEventNotificationAsRead(item).then(() => {
                        router.push({
                          pathname: "/eventDetails",
                          params: { id: item.eventId as string },
                        });
                      });
                      return;
                    }

                    openAlertDetails(item);
                  }}
                />
              )}
              ListEmptyComponent={
                <View style={stylesAlert.emptyWrap}>
                  <Ionicons
                    name="notifications-outline"
                    size={38}
                    color={THEME.pink}
                  />
                  <Text style={stylesAlert.emptyTitle}>
                    {alertFilter === "REPORTS"
                      ? "No report alerts yet"
                      : alertFilter === "RESTRICTIONS"
                      ? "No restriction alerts"
                      : alertFilter === "UNREAD"
                      ? "No unread alerts"
                      : "No community alerts yet"}
                  </Text>
                  <Text style={stylesAlert.emptyText}>
                    {alertFilter === "REPORTS"
                      ? "Report-related alerts will appear here."
                      : alertFilter === "RESTRICTIONS"
                      ? "Active transaction or report restrictions will appear here."
                      : alertFilter === "UNREAD"
                      ? "All caught up for now."
                      : "You'll see important community updates here."}
                  </Text>
                </View>
              }
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                Promise.all([fetchCommunityAlerts(), fetchEventNotifications()]).finally(
                  () => setRefreshing(false)
                );
              }}
            />
          )}

          <Modal
            visible={showRestrictionModal && !!selectedRestrictionAlert}
            transparent
            animationType="fade"
            onRequestClose={() => {
              setShowRestrictionModal(false);
              setSelectedRestrictionAlert(null);
            }}
          >
            <Pressable
              style={stylesAlert.restrictionModalOverlay}
              onPress={() => {
                setShowRestrictionModal(false);
                setSelectedRestrictionAlert(null);
              }}
            >
              <Pressable
                style={stylesAlert.restrictionModalCard}
                onPress={() => {}}
              >
                <View style={stylesAlert.restrictionIconWrap}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={26}
                    color={THEME.pink}
                  />
                </View>

                <Text style={stylesAlert.restrictionKicker}>
                  Restriction notice
                </Text>

                <Text style={stylesAlert.restrictionTitle}>
                  {selectedRestrictionAlert?.title || "Restriction active"}
                </Text>

                <Text style={stylesAlert.restrictionMessage}>
                  {selectedRestrictionAlert?.message ||
                    "A temporary restriction is currently active on your account."}
                </Text>

                <View style={stylesAlert.restrictionDetailsBox}>
                  <Text style={stylesAlert.restrictionDetailsLabel}>
                    Details
                  </Text>
                  <Text style={stylesAlert.restrictionDetailsText}>
                    {selectedRestrictionAlert?.details ||
                      "No additional restriction details were provided."}
                  </Text>
                </View>

                <TouchableOpacity
                  style={stylesAlert.restrictionCloseButton}
                  onPress={() => {
                    setShowRestrictionModal(false);
                    setSelectedRestrictionAlert(null);
                  }}
                >
                  <Text style={stylesAlert.restrictionCloseButtonText}>
                    Close
                  </Text>
                </TouchableOpacity>
              </Pressable>
            </Pressable>
          </Modal>
          <Modal
            visible={showItemUpdatesModal}
            transparent
            animationType="slide"
            onRequestClose={() => setShowItemUpdatesModal(false)}
          >
            <Pressable
              style={styles.itemUpdatesSheetOverlay}
              onPress={() => setShowItemUpdatesModal(false)}
            >
              <Pressable style={styles.itemUpdatesSheet} onPress={() => {}}>
                <View style={styles.itemUpdatesSheetHandle} />

                <View style={styles.itemUpdatesSheetHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemUpdatesSheetTitle}>Item Updates</Text>
                    <Text style={styles.itemUpdatesSheetSubtitle}>
                      Filter your update notifications by type or unread status.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.itemUpdatesSheetClose}
                    onPress={() => setShowItemUpdatesModal(false)}
                  >
                    <Ionicons name="close" size={22} color={THEME.textDark} />
                  </TouchableOpacity>
                </View>

                <View style={{ minHeight: 58, justifyContent: "center" }}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ height: 58, flexGrow: 0 }}
                    contentContainerStyle={styles.itemUpdatesModalFilters}
                  >
                    {notificationModalOptions.map((option) => {
                      const active = notificationModalFilter === option.value;

                      return (
                        <TouchableOpacity
                          key={option.value}
                          style={[
                            styles.sheetFilterChip,
                            active && styles.sheetFilterChipActive,
                          ]}
                          onPress={() => setNotificationModalFilter(option.value)}
                        >
                          <Text
                            numberOfLines={1}
                            ellipsizeMode="tail"
                            style={[
                              styles.sheetFilterChipText,
                              active && styles.sheetFilterChipTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                <FlatList
                  style={{ flex: 1 }}
                  data={modalItemNotifications}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <ItemNotificationCard
                      item={item}
                      onPress={() => openItemNotification(item)}
                    />
                  )}
                  ItemSeparatorComponent={() => <View style={stylesAlert.separator} />}
                  ListEmptyComponent={
                    <View style={stylesAlert.emptyWrap}>
                      <Ionicons
                        name="notifications-outline"
                        size={38}
                        color={THEME.pink}
                      />
                      <Text style={stylesAlert.emptyTitle}>
                        {notificationModalFilter === "UNREAD"
                          ? "No unread item updates"
                          : "No item updates"}
                      </Text>
                      <Text style={stylesAlert.emptyText}>
                        Item update notifications will appear here.
                      </Text>
                    </View>
                  }
                  contentContainerStyle={styles.itemUpdatesModalList}
                />
              </Pressable>
            </Pressable>
          </Modal>

          <Modal
            visible={!!selectedAlert}
            transparent
            animationType="slide"
            onRequestClose={closeAlertDetails}
          >
            <View style={stylesAlert.modalOverlay}>
              <Pressable
                style={stylesAlert.modalBackdrop}
                onPress={closeAlertDetails}
              />
              <View style={stylesAlert.modalCard}>
                {selectedAlert && (
                  <ScrollView
                    style={stylesAlert.modalScroll}
                    contentContainerStyle={stylesAlert.modalContent}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                  >
                    <View style={stylesAlert.modalTopRow}>
                      <View style={stylesAlert.modalTitleWrap}>
                        <View style={stylesAlert.modalIconWrap}>
                          <Ionicons
                            name={
                              (selectedAlertIsRatingAlert
                                ? "star"
                                : selectedAlert.transactionType
                                ? getTransactionIconName(selectedAlert.transactionType)
                                : getAlertIcon(selectedAlert.type)) as any
                            }
                            size={20}
                            color={
                              selectedAlertIsRatingAlert
                                ? "#F59E0B"
                                : selectedAlert.transactionType
                                ? THEME.pink
                                : getAlertColor(selectedAlert.type)
                            }
                          />
                        </View>
                        <Text style={stylesAlert.modalTitle}>{selectedAlert.title}</Text>
                      </View>
                      <TouchableOpacity onPress={closeAlertDetails}>
                        <Ionicons name="close" size={22} color="#666" />
                      </TouchableOpacity>
                    </View>

                    <Text style={stylesAlert.modalMessage}>{selectedAlert.message}</Text>

                    {!!selectedAlert.createdAt && (
                      <Text style={stylesAlert.modalDate}>
                        {formatAlertDate(selectedAlert.createdAt)}
                      </Text>
                    )}

                    <View style={stylesAlert.modalBadgeRow}>
                      {!!selectedAlert.category &&
                        selectedAlert.category !== "Transaction Alerts" && (
                        <View style={stylesAlert.detailPill}>
                          <Text style={stylesAlert.detailPillText}>
                            {selectedAlert.category}
                          </Text>
                        </View>
                      )}
                      {!!selectedAlert.status && (
                        <View
                          style={[
                            stylesAlert.detailPill,
                            {
                              borderColor: getStatusColor(selectedAlert.status),
                              backgroundColor: `${getStatusColor(selectedAlert.status)}16`,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              stylesAlert.detailPillText,
                              { color: getStatusColor(selectedAlert.status) },
                            ]}
                          >
                            {selectedAlert.status}
                          </Text>
                        </View>
                      )}
                      <View
                        style={[
                          stylesAlert.detailPill,
                          selectedAlert.isRead
                            ? stylesAlert.readPill
                            : stylesAlert.unreadPill,
                        ]}
                      >
                        <Text
                          style={[
                            stylesAlert.detailPillText,
                            selectedAlert.isRead
                              ? stylesAlert.readPillText
                              : stylesAlert.unreadPillText,
                          ]}
                        >
                          {selectedAlert.isRead ? "Read" : "Unread"}
                        </Text>
                      </View>
                    </View>

                    {loadingAlertDetail ? (
                      <ActivityIndicator
                        size="large"
                        color={THEME.pink}
                        style={{ marginTop: 24 }}
                      />
                    ) : (
                      <>
                        {!!selectedAlert.details && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>Details</Text>
                            <Text style={stylesAlert.detailSectionText}>
                              {selectedAlert.details}
                            </Text>
                          </View>
                        )}

                        {selectedAlertIsRatingAlert && !!selectedAlert.rating && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>Rating Received</Text>
                            <View style={stylesAlert.ratingCard}>
                              <View style={stylesAlert.ratingStarsRow}>
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Ionicons
                                    key={`rating-star-${star}`}
                                    name={selectedAlert.rating && selectedAlert.rating >= star ? "star" : "star-outline"}
                                    size={18}
                                    color="#F59E0B"
                                  />
                                ))}
                              </View>
                              <Text style={stylesAlert.ratingValueText}>
                                {selectedAlert.rating}/5 stars
                              </Text>
                              {!!selectedAlert.review && (
                                <Text style={stylesAlert.ratingReviewText}>
                                  {selectedAlert.review}
                                </Text>
                              )}
                            </View>
                          </View>
                        )}

                        {(alertDetail.requestedPost || alertDetail.offeredPost) && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>
                              {selectedAlert.transactionType === "Swap"
                                ? "Swap Item Details"
                                : "Item Details"}
                            </Text>

                            {alertDetail.requestedPost && (
                              <View style={stylesAlert.itemCard}>
                                <Text style={stylesAlert.itemCardLabel}>Requested Item</Text>
                                <View style={stylesAlert.itemCardRow}>
                                  {alertDetail.requestedPost.imageUrl ? (
                                    <Image
                                      source={{ uri: alertDetail.requestedPost.imageUrl }}
                                      style={stylesAlert.detailThumb}
                                    />
                                  ) : (
                                    <View style={stylesAlert.detailThumbPlaceholder}>
                                      <Ionicons name="image-outline" size={24} color="#999" />
                                    </View>
                                  )}
                                  <View style={{ flex: 1 }}>
                                    <Text style={stylesAlert.itemDetailTitle}>
                                      {alertDetail.requestedPost.clothingType || "Item"}
                                    </Text>
                                    <Text style={stylesAlert.itemDetailMeta}>
                                      Size: {alertDetail.requestedPost.size || "N/A"} · Condition:{" "}
                                      {alertDetail.requestedPost.condition || "N/A"}
                                    </Text>
                                    {!!alertDetail.requestedPost.description && (
                                      <Text style={stylesAlert.detailSectionText}>
                                        {alertDetail.requestedPost.description}
                                      </Text>
                                    )}
                                  </View>
                                </View>
                              </View>
                            )}

                            {alertDetail.offeredPost && (
                              <View style={stylesAlert.itemCard}>
                                <Text style={stylesAlert.itemCardLabel}>Offered Item</Text>
                                <View style={stylesAlert.itemCardRow}>
                                  {alertDetail.offeredPost.imageUrl ? (
                                    <Image
                                      source={{ uri: alertDetail.offeredPost.imageUrl }}
                                      style={stylesAlert.detailThumb}
                                    />
                                  ) : (
                                    <View style={stylesAlert.detailThumbPlaceholder}>
                                      <Ionicons name="cube-outline" size={24} color="#999" />
                                    </View>
                                  )}
                                  <View style={{ flex: 1 }}>
                                    <Text style={stylesAlert.itemDetailTitle}>
                                      {alertDetail.offeredPost.clothingType || "Item"}
                                    </Text>
                                    <Text style={stylesAlert.itemDetailMeta}>
                                      Size: {alertDetail.offeredPost.size || "N/A"} · Condition:{" "}
                                      {alertDetail.offeredPost.condition || "N/A"}
                                    </Text>
                                    {!!alertDetail.offeredPost.description && (
                                      <Text style={stylesAlert.detailSectionText}>
                                        {alertDetail.offeredPost.description}
                                      </Text>
                                    )}
                                  </View>
                                </View>
                              </View>
                            )}
                          </View>
                        )}

                        {!alertDetail.requestedPost &&
                          !alertDetail.offeredPost &&
                          alertDetail.post && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>Related Item</Text>
                            {alertDetail.post.imageUrl ? (
                              <Image
                                source={{ uri: alertDetail.post.imageUrl }}
                                style={stylesAlert.detailImage}
                              />
                            ) : (
                              <View style={stylesAlert.detailImagePlaceholder}>
                                <Ionicons name="image-outline" size={28} color="#999" />
                              </View>
                            )}
                            <Text style={stylesAlert.itemDetailTitle}>
                              {alertDetail.post.clothingType || "Item"}
                            </Text>
                            <Text style={stylesAlert.itemDetailMeta}>
                              Size: {alertDetail.post.size || "N/A"} · Condition:{" "}
                              {alertDetail.post.condition || "N/A"}
                            </Text>
                            {!!alertDetail.post.description && (
                              <Text style={stylesAlert.detailSectionText}>
                                {alertDetail.post.description}
                              </Text>
                            )}
                          </View>
                        )}

                        {alertDetail.actorUser && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>User</Text>
                            <View style={stylesAlert.userRow}>
                              <Image
                                source={{
                                  uri:
                                    alertDetail.actorUser.photoURL ||
                                    "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                                }}
                                style={stylesAlert.userAvatar}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={stylesAlert.userName}>
                                  {`${alertDetail.actorUser.firstName || ""} ${
                                    alertDetail.actorUser.lastName || ""
                                  }`.trim() || "User"}
                                </Text>
                                <Text style={stylesAlert.userHandle}>
                                  @{alertDetail.actorUser.username || "username"}
                                </Text>
                                <Text style={stylesAlert.userMessenger}>
                                  {alertDetail.actorUser.messengerUsername
                                    ? `Messenger: @${alertDetail.actorUser.messengerUsername}`
                                    : "Messenger: Not provided"}
                                </Text>
                              </View>
                            </View>
                            {!!(
                              alertDetail.actorUser.messengerUsername ||
                              alertDetail.actorUser.messengerLink
                            ) && (
                              <TouchableOpacity
                                style={stylesAlert.messengerButton}
                                onPress={openMessengerForAlert}
                              >
                                <Ionicons
                                  name="logo-facebook"
                                  size={18}
                                  color="#1877F2"
                                />
                                <Text style={stylesAlert.messengerButtonText}>
                                  Chat on Messenger
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}

                        {alertDetail.tradeRequest && (
                          <View style={stylesAlert.detailSection}>
                            <Text style={stylesAlert.detailSectionTitle}>
                              Transaction Details
                            </Text>
                            <Text style={stylesAlert.detailSectionText}>
                              Type: {selectedAlert.transactionType || "Transaction"}
                            </Text>
                            <Text style={stylesAlert.detailSectionText}>
                              Status: {alertDetail.tradeRequest.status || selectedAlert.status || "N/A"}
                            </Text>
                            {!!alertDetail.tradeRequest.fulfillmentMethod && (
                              <Text style={stylesAlert.detailSectionText}>
                                Fulfillment: {alertDetail.tradeRequest.fulfillmentMethod}
                              </Text>
                            )}
                            {!!alertDetail.tradeRequest.meetPlace && (
                              <Text style={stylesAlert.detailSectionText}>
                                Meetup Place: {alertDetail.tradeRequest.meetPlace}
                              </Text>
                            )}
                            {!!alertDetail.tradeRequest.meetDate && (
                              <Text style={stylesAlert.detailSectionText}>
                                Meetup Date: {alertDetail.tradeRequest.meetDate}
                              </Text>
                            )}
                            {!!alertDetail.tradeRequest.meetTime && (
                              <Text style={stylesAlert.detailSectionText}>
                                Meetup Time: {alertDetail.tradeRequest.meetTime}
                              </Text>
                            )}
                            {selectedAlert.status === "Arrange Meet Up" && (
                              <Text style={stylesAlert.detailHint}>
                                Review the arrangement details above, then continue in the
                                full transaction screen to save or confirm the next step.
                              </Text>
                            )}
                            {selectedAlert.status === "Receive" && (
                              <Text style={stylesAlert.detailHint}>
                                This transaction is already in the receive stage. Complete
                                the handoff first, then submit proof in the transaction
                                screen when the exchange is done.
                              </Text>
                            )}
                            {selectedAlert.status === "Completed" && (
                              <Text style={stylesAlert.detailHint}>
                                This transaction is already finished. Open the full
                                transaction screen if you want to review the final proof and
                                arrangement details.
                              </Text>
                            )}
                            {selectedAlert.status === "Cancelled" && (
                              <Text style={stylesAlert.detailHint}>
                                This request is no longer active.
                              </Text>
                            )}
                            {!!alertDetail.tradeRequest.cancellationReason && (
                              <View style={stylesAlert.reasonBox}>
                                <Text style={stylesAlert.reasonTitle}>
                                  Cancellation Reason
                                </Text>
                                <Text style={stylesAlert.reasonText}>
                                  {alertDetail.tradeRequest.cancellationReason}
                                </Text>
                              </View>
                            )}
                          </View>
                        )}
                      </>
                    )}

                    <View style={stylesAlert.actionRow}>
  {!!selectedAlert.tradeRequestId && (
    <TouchableOpacity
      style={[stylesAlert.actionButton, stylesAlert.primaryButton]}
      onPress={openAlertTransaction}
    >
      <Text style={stylesAlert.primaryButtonText}>
        See More
      </Text>
    </TouchableOpacity>
  )}
</View>
                  </ScrollView>
                )}
              </View>
            </View>
          </Modal>
          <BottomNav />
        </>
      ) : (
        <>
          <View style={styles.subMenu}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subMenuContent}
            >
              <TouchableOpacity
                style={[
                  styles.subChip,
                  styles.dropdownChip,
                  transactionFilter !== "ALL" && styles.subChipActive,
                ]}
                onPress={() => setShowFilterDropdown(true)}
              >
                <Text
                  style={[
                    styles.subChipText,
                    transactionFilter !== "ALL" && styles.subChipTextActive,
                  ]}
                >
                  {inlineAllLabel}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={14}
                  color={transactionFilter !== "ALL" ? "#fff" : "#444"}
                  style={{ marginLeft: 4 }}
                />
              </TouchableOpacity>

              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;

                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() =>
                      setStatusFilter((prev) =>
                        prev === opt.value ? "ALL" : opt.value
                      )
                    }
                    style={[styles.subChip, active && styles.subChipActive]}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        active && styles.subChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <Modal
            visible={showFilterDropdown}
            transparent
            animationType="fade"
            onRequestClose={() => setShowFilterDropdown(false)}
          >
            <Pressable
              style={styles.dropdownOverlay}
              onPress={() => setShowFilterDropdown(false)}
            >
              <View style={styles.dropdownMenu}>
                {TRANSACTION_FILTER_OPTIONS.map((opt, index) => {
                  const active = transactionFilter === opt.value;
                  const isLast = index === TRANSACTION_FILTER_OPTIONS.length - 1;

                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.dropdownItem,
                        active && styles.dropdownItemActive,
                        isLast && { borderBottomWidth: 0 },
                      ]}
                      onPress={() => {
                        setTransactionFilter(opt.value);
                        setShowFilterDropdown(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          active && styles.dropdownItemTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Pressable>
          </Modal>

          {loading ? (
            <ActivityIndicator
              size="large"
              color={THEME.pink}
              style={{ marginTop: 20 }}
            />
          ) : (
            <FlatList
              data={filtered}
              ListHeaderComponent={
                filtered.length > 0 ? (
                  <View style={styles.itemUpdatesHeader}>
                    <View style={styles.currentTransactionsHeader}>
                      <Text style={styles.itemSectionTitle}>Transactions</Text>
                      <Text style={styles.currentTransactionsSubtext}>
                        Tap any card to continue the transaction flow.
                      </Text>
                    </View>
                  </View>
                ) : null
              }
              renderItem={({ item }) => <ItemUpdateCard item={item} />}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingTop: 16, paddingBottom: 120 }}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchAll();
              }}
              ListEmptyComponent={
                <View style={stylesAlert.emptyWrap}>
                  <Ionicons
                    name="swap-horizontal-outline"
                    size={38}
                    color={THEME.pink}
                  />
                  <Text style={stylesAlert.emptyTitle}>
                    {hasItemUpdateRows
                      ? "No matching transactions"
                      : "No transaction notifications yet"}
                  </Text>
                  <Text style={stylesAlert.emptyText}>
                    {hasItemUpdateRows
                      ? "Try changing the transaction type or status filters."
                      : "Your swap and giveaway transaction updates will appear here."}
                  </Text>
                </View>
              }
            />
          )}

          <BottomNav />
        </>
      )}
    </View>
  );
}

/* ============================================
   BOTTOM NAVIGATION
============================================ */

const BottomNav = () => {
  return (
    <BottomNavBar
      activeTab="notifications"
      profileRoute="/profile"
      absolute
    />
  );
};

/* ============================================
   STYLES
============================================ */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  menu: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: THEME.pinkLavender,
    paddingTop: 28,
  },
  menuBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  menuText: {
    fontSize: 14,
    color: "#666",
    fontWeight: "600",
  },
  menuActive: {
    borderBottomWidth: 3,
    borderBottomColor: THEME.pink,
  },
  menuTextActive: {
    color: THEME.pink,
    fontWeight: "800",
  },
  subMenu: {
    backgroundColor: THEME.lightPink,
    borderBottomWidth: 1,
    borderColor: THEME.pinkLavender,
    paddingVertical: 12,
    paddingHorizontal: 8,
    minHeight: 68,
    justifyContent: "center",
  },
  subMenuContent: {
    alignItems: "center",
    paddingLeft: 4,
    paddingRight: 8,
  },
  subChip: {
    minHeight: 42,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    marginRight: 8,
    backgroundColor: "#fff",
    justifyContent: "center",
  },
  dropdownChip: {
    flexDirection: "row",
    alignItems: "center",
  },
  subChipActive: {
    backgroundColor: THEME.pink,
    borderColor: THEME.pink,
  },
  subChipText: {
    fontSize: 12,
    color: "#444",
    fontWeight: "600",
  },
  subChipTextActive: {
    color: "#fff",
    fontWeight: "700",
  },
  dropdownOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.18)",
    justifyContent: "flex-start",
    paddingTop: 280,
    paddingHorizontal: 40,
  },
  dropdownMenu: {
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f3e4ee",
  },
  dropdownItemActive: {
    backgroundColor: THEME.lightPink,
  },
  dropdownItemText: {
    fontSize: 14,
    color: THEME.textDark,
    fontWeight: "600",
  },
  dropdownItemTextActive: {
    color: THEME.pink,
    fontWeight: "800",
  },
  filterSection: {
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: "#fff",
  },
  filterLabel: {
    paddingHorizontal: 14,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: "800",
    color: "#777",
    textTransform: "uppercase",
  },
  filterRowContent: {
    paddingHorizontal: 14,
    paddingRight: 6,
    alignItems: "center",
  },
  alertFilterChip: {
    minHeight: 38,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#fff",
    marginRight: 10,
    flexShrink: 0,
    minWidth: 88,
  },
  alertFilterChipActive: {
    backgroundColor: THEME.pink,
    borderColor: THEME.pink,
  },
  alertFilterText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#555",
    flexShrink: 0,
  },
  alertFilterTextActive: {
    color: "#fff",
  },
  itemNotificationList: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#f2e1ec",
    paddingTop: 6,
    marginHorizontal: 12,
    marginTop: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    overflow: "hidden",
  },
  itemNotificationHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  itemNotificationHeading: {
    fontSize: 12,
    fontWeight: "800",
    color: "#777",
    textTransform: "uppercase",
  },
  inlineUnreadBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#fff1f6",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  inlineUnreadBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.pink,
  },
  itemUpdatesHeader: {
    backgroundColor: "#fff",
  },
  itemNotificationPreview: {
    maxHeight: 250,
    overflow: "hidden",
  },
  itemSectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#777",
    textTransform: "uppercase",
  },
  currentTransactionsHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  currentTransactionsSubtext: {
    marginTop: 4,
    fontSize: 12,
    color: "#888",
  },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#f2e1ec",
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: "700",
    color: THEME.pink,
    marginRight: 8,
  },
  itemUpdatesSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  itemUpdatesSheet: {
    maxHeight: "82%",
    minHeight: "78%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    paddingTop: 8,
    paddingBottom: 18,
    overflow: "hidden",
  },
  itemUpdatesSheetHandle: {
    alignSelf: "center",
    width: 44,
    height: 4,
    borderRadius: 999,
    backgroundColor: "#e7c7da",
    marginBottom: 10,
  },
  itemUpdatesSheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  itemUpdatesSheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },
  itemUpdatesSheetSubtitle: {
    marginTop: 4,
    fontSize: 12.5,
    color: "#777",
    lineHeight: 18,
  },
  itemUpdatesSheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
  },
  itemUpdatesModalFilters: {
    flexDirection: "row",
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  sheetFilterChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#fff",
    marginRight: 10,
  },
  sheetFilterChipActive: {
    backgroundColor: THEME.pink,
    borderColor: THEME.pink,
  },
  sheetFilterChipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#555",
  },
  sheetFilterChipTextActive: {
    color: "#fff",
  },
  itemUpdatesModalList: {
    paddingBottom: 30,
    flexGrow: 1,
  },
  navBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: "#FFF7F8",
    paddingHorizontal: 10,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  navText: {
    fontSize: 12,
    color: THEME.textDark,
    fontWeight: "600",
    marginTop: 2,
  },
});

const stylesUpdate = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    marginHorizontal: 12,
    marginVertical: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  leftHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  typeText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: "700",
    color: THEME.pink,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  notificationHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  notificationMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    columnGap: 10,
  },
  notificationTypePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "#fff1f7",
    borderWidth: 1,
    borderColor: "#f8cddd",
    columnGap: 6,
  },
  notificationTypeText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.pink,
  },
  notificationTitle: {
    marginRight: 0,
    marginBottom: 4,
  },
  notificationBadge: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  pendingText: {
    fontSize: 12,
    color: THEME.pink,
    fontWeight: "600",
    marginTop: 6,
    marginBottom: 10,
  },
  itemBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  itemLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  itemContentRow: {
    flexDirection: "row",
  },
  thumb: {
    width: 55,
    height: 55,
    borderRadius: 10,
    marginRight: 10,
  },
  thumbPlaceholder: {
    width: 55,
    height: 55,
    borderRadius: 10,
    marginRight: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#eee",
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  itemMeta: {
    fontSize: 11,
    color: "#555",
  },
  bottomUserRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
    marginBottom: 10,
    gap: 12,
  },
  bottomUserPic: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: "#eee",
  },
  bottomDisplayName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#333",
  },
  bottomUsername: {
    fontSize: 12,
    color: "#777",
    marginTop: 2,
  },
  footerRow: {
    flexDirection: "row",
    marginTop: 12,
    alignItems: "center",
  },
  footerNote: {
    flex: 1,
    fontSize: 12,
    color: "#777",
  },
});

const stylesAlert = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#fff",
  },
  separator: {
    height: 1,
    backgroundColor: "#f2e1ec",
    marginLeft: 74,
  },
  rowIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    color: THEME.textDark,
    marginBottom: 2,
  },
  titleUnread: {
    fontWeight: "800",
  },
  titleRead: {
    fontWeight: "600",
    color: "#444",
  },
  rowMessage: {
    fontSize: 14,
    color: "#555",
    lineHeight: 20,
  },
  messageUnread: {
    color: "#333",
  },
  rowDateText: {
    fontSize: 12,
    color: THEME.pink,
    marginTop: 8,
    fontWeight: "700",
  },
  dateUnread: {
    color: THEME.pink,
    fontWeight: "700",
  },
  rowUnreadDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: THEME.pink,
    marginLeft: 8,
    marginTop: 20,
  },
  card: {
    backgroundColor: "#fff",
    marginHorizontal: 12,
    marginVertical: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  cardUnread: {
    backgroundColor: "#fff8fb",
    borderColor: THEME.pink,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  leftHeader: {
    flexDirection: "row",
    flex: 1,
    alignItems: "flex-start",
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textDark,
  },
  dateText: {
    fontSize: 11,
    color: "#777",
    marginTop: 2,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: THEME.pink,
    marginLeft: 8,
    marginTop: 4,
  },
  message: {
    fontSize: 13,
    color: "#444",
    marginTop: 10,
    lineHeight: 19,
  },
  previewDetail: {
    fontSize: 12,
    color: "#666",
    marginTop: 8,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: "row",
    marginTop: 10,
  },
  metaBlock: {
    marginTop: 10,
  },
  metaLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.textDark,
    marginRight: 6,
  },
  metaValue: {
    fontSize: 12,
    color: "#666",
    flex: 1,
  },
  detailsText: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
    lineHeight: 18,
  },
  statusPill: {
    alignSelf: "flex-start",
    marginTop: 12,
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.pink,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  modalCard: {
    maxHeight: "86%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  modalScroll: {
    flexGrow: 0,
  },
  modalContent: {
    padding: 20,
    paddingBottom: 36,
  },
  modalTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  modalTitleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 12,
  },
  modalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    marginRight: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: THEME.textDark,
    flexShrink: 1,
  },
  modalMessage: {
    fontSize: 14,
    color: "#444",
    lineHeight: 21,
  },
  modalDate: {
    fontSize: 12,
    color: "#777",
    marginTop: 8,
  },
  modalBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  detailPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  detailPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: THEME.textDark,
  },
  unreadPill: {
    backgroundColor: "#fff1f6",
    borderColor: THEME.pink,
  },
  unreadPillText: {
    color: THEME.pink,
  },
  readPill: {
    backgroundColor: "#eef7ef",
    borderColor: "#9ccc9c",
  },
  readPillText: {
    color: THEME.green,
  },
  detailSection: {
    marginTop: 20,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#fffafc",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  detailSectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
    marginBottom: 8,
  },
  detailSectionText: {
    fontSize: 13,
    color: "#555",
    lineHeight: 20,
  },
  ratingCard: {
    marginTop: 4,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#fff",
  },
  ratingStarsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingValueText: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
  },
  ratingReviewText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: THEME.textMuted,
  },
  detailImage: {
    width: "100%",
    height: 220,
    borderRadius: 14,
    backgroundColor: "#f2f2f2",
    marginBottom: 12,
  },
  detailImagePlaceholder: {
    width: "100%",
    height: 220,
    borderRadius: 14,
    backgroundColor: "#f3f3f3",
    marginBottom: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#fff",
  },
  itemCardLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: THEME.pink,
    marginBottom: 8,
  },
  itemCardRow: {
    flexDirection: "row",
  },
  detailThumb: {
    width: 74,
    height: 74,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: "#f2f2f2",
  },
  detailThumbPlaceholder: {
    width: 74,
    height: 74,
    borderRadius: 12,
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f3f3",
  },
  itemDetailTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
  },
  itemDetailMeta: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
    marginBottom: 8,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  userAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#eee",
  },
  userName: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textDark,
  },
  userHandle: {
    fontSize: 12,
    color: "#777",
    marginTop: 3,
  },
  userMessenger: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  messengerButton: {
    marginTop: 12,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#b7d4ff",
    backgroundColor: "#eef5ff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  messengerButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1877F2",
  },
  detailHint: {
    fontSize: 12,
    color: "#666",
    lineHeight: 18,
    marginTop: 10,
  },
  reasonBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#fff4f4",
    borderWidth: 1,
    borderColor: "#f3c4c4",
  },
  reasonTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: THEME.red,
    marginBottom: 6,
  },
  reasonText: {
    fontSize: 13,
    color: "#6a3c3c",
    lineHeight: 19,
  },
  actionRow: {
    marginTop: 22,
    gap: 10,
  },
  actionButton: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryButton: {
    backgroundColor: THEME.pink,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  secondaryButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: THEME.pink,
  },
  secondaryButtonText: {
    color: THEME.pink,
    fontSize: 14,
    fontWeight: "800",
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
    marginTop: 10,
  },
  emptyText: {
    fontSize: 13,
    color: "#777",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 19,
  },
  restrictionModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  restrictionModalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#fff7fb",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#f3d9f0",
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    alignItems: "center",
  },
  restrictionIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#ffe6f1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  restrictionKicker: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: THEME.pink,
    marginBottom: 6,
    textAlign: "center",
  },
  restrictionTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "800",
    color: THEME.textDark,
    textAlign: "center",
  },
  restrictionMessage: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: "#5c5c5c",
    textAlign: "center",
  },
  restrictionDetailsBox: {
    width: "100%",
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f1cfe0",
    backgroundColor: "#fff",
    padding: 14,
  },
  restrictionDetailsLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: THEME.pink,
    marginBottom: 6,
  },
  restrictionDetailsText: {
    fontSize: 13,
    lineHeight: 19,
    color: THEME.textDark,
  },
  restrictionCloseButton: {
    width: "100%",
    marginTop: 16,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: THEME.pink,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  restrictionCloseButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
});
