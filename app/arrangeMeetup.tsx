// app/arrangeMeetup.tsx

import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import { addTradeHistoryEntry } from "../src/utils/transactionHistory";
import {
  cancelTransactionAfterReport,
  saveTransactionReportToTrade,
} from "../src/utils/transactionReports";
import {
  getMeetUpInputBy,
  getMeetUpStatus,
  getReportRestrictionState,
  isHttpsUrl,
  isTradeBlockedByItemState,
  syncItemAvailability,
  toMeetUpDateTimeString,
} from "../src/utils/transactionRules";
import { loadUserProfileWithRating } from "../src/utils/userProfile";

let MapView: any = () => null;
let Marker: any = () => null;
try {
  if (Platform.OS !== "web") {
    const maps = require("react-native-maps");
    MapView = maps.default;
    Marker = maps.Marker;
  }
} catch (err) {
  console.log("MapView not loaded on web:", err);
}

const Theme = {
  primary: "#DE638A",
  bg: "#FFF6FA",
  card: "#FFFFFF",
  border: "#F1D9E7",
  text: "#2F2F2F",
  subtext: "#6E6E6E",
  blue: "#2196F3",
  orange: "#FF9800",
  yellow: "#FFC107",
  green: "#4CAF50",
  red: "#F44336",
  muted: "#999",
  messengerBlue: "#1877F2",
};

type LocationMode = "gps" | "manual" | "map";
type FulfillmentMethod = "meetup" | "delivery";
type MethodSelection = FulfillmentMethod | "none";
type ArrangementStatus = "none" | "pending" | "agreed" | "declined";
type ArrangementDecision = "pending" | "agreed" | "declined";
type DeliveryAgreementStatus = "none" | "pending" | "agreed" | "declined";
type DeliveryAgreementDecision = "pending" | "agreed" | "declined";

type DeliveryProvider =
  | "Grab Express"
  | "Lalamove"
  | "J&T Express"
  | "Ninja Van"
  | "Other"
  | "";

type DeliveryInfo = {
  provider?: DeliveryProvider;
  bookingLink?: string;
  notes?: string;
  customProviderName?: string;
};

type DeliveryState = {
  owner?: DeliveryInfo;
  requester?: DeliveryInfo;
  shared?: DeliveryInfo;
};

type TradeRequestDoc = {
  id: string;
  ownerId: string;
  requesterId: string;
  requestedPostId?: string;
  offeredPostId?: string;
  type?: string;
  status?: string;

  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;
  meetNotes?: string;
  meetLocationMode?: LocationMode;
  meetLat?: number;
  meetLng?: number;

  meetUpStatus?: "pending" | "agreed" | "rejected";
  ownerConfirmed?: boolean;
  requesterConfirmed?: boolean;
  inputBy?: "owner" | "requester";
  method?: FulfillmentMethod | null;
  location?: string;
  dateTime?: string;
  notes?: string;
  deliveryLink?: string;
  acknowledgedByOwner?: boolean;
  acknowledgedByRequester?: boolean;
  lastAcknowledgedAction?: string;
  lastAcknowledgedAt?: any;
  receiverConfirmed?: boolean;

  arrangementStatus?: ArrangementStatus;
  arrangementMethod?: MethodSelection | null;
  arrangementEncoderId?: string;
  arrangementVersion?: number;
  ownerArrangementDecision?: ArrangementDecision;
  requesterArrangementDecision?: ArrangementDecision;
  declinedBy?: string;
  declineReason?: string;
  lastActionBy?: string;
  lastActionAt?: any;

  arrangeConfirmedOwner?: boolean;
  arrangeConfirmedRequester?: boolean;
  arrangeOwnerPhotoUrl?: string | null;
  arrangeRequesterPhotoUrl?: string | null;
  ownerMeetPhotoUrl?: string | null;
  requesterMeetPhotoUrl?: string | null;

  meetUpdatedAt?: any;

  fulfillmentMethod?: MethodSelection | null;
  delivery?: DeliveryState;
  deliveryAgreementStatus?: DeliveryAgreementStatus;
  ownerDeliveryAgreementDecision?: DeliveryAgreementDecision;
  requesterDeliveryAgreementDecision?: DeliveryAgreementDecision;
  deliveryAgreementLastActionBy?: string;
  deliveryAgreementLastActionAt?: any;

  cancellationReason?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancelSource?: string;
};

type PostDoc = {
  id: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  itemTitle?: string;
  itemDescription?: string;
  description?: string;
  genderFit?: string;
  sizeDescription?: string;
  defectNotes?: string;
  extraDetails?: string;
  images?: string[];
  status?: string;
  isLocked?: boolean;
  isAvailable?: boolean;
  lockedTradeRequestId?: string | null;
};

type UserProfile = {
  id: string;
  displayName?: string;
  username?: string;
  photoURL?: string;
  messengerUsername?: string;
  messengerLink?: string;
  averageRating?: number;
  totalRatings?: number;
  finalRating?: number;
};

type CompetingRequest = {
  id: string;
  ownerId: string;
  requesterId: string;
  type?: string;
  status?: string;
  requestedPostId?: string;
  offeredPostId?: string;
  requesterProfile?: UserProfile | null;
  requestedItemPreview?: PostDoc | null;
  offeredItemPreview?: PostDoc | null;
};

const CANCEL_REASONS = [
  "Changed my mind",
  "Found a better option",
  "User not responding",
  "Location too far",
  "Waiting time too long",
  "Incomplete or unclear details",
  "Item no longer needed",
  "Other",
];

const OTHER_LABEL = "Other (open text box)";

const REPORT_TRANSACTION_REASONS = [
  "No show at meet-up",
  "Harassment or Bullying",
  "Scam or Fraud Behavior",
  "Misleading item details",
  "Suspicious Activity",
  "User constantly cancels transactions",
  OTHER_LABEL,
];

const REPORT_USER_REASONS = [
  "Fake Account",
  "Impersonation",
  "Harassment or Bullying",
  "Scam or Fraud Behavior",
  "Posting inappropriate items",
  "Suspicious Activity",
  "Spam or automated behavior",
  "User constantly cancels transactions",
  OTHER_LABEL,
];

function isValidMeetTimeWindow(timeStr: string): boolean {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return false;

  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  if (minute < 0 || minute > 59) return false;
  if (hour < 1 || hour > 12) return false;

  const ampm = match[3].toUpperCase();
  if (ampm === "PM" && hour !== 12) hour += 12;
  if (ampm === "AM" && hour === 12) hour = 0;

  const totalMinutes = hour * 60 + minute;
  return totalMinutes >= 480 && totalMinutes <= 1080;
}

const getStatusColor = (status?: string) => {
  switch (status) {
    case "To Confirm":
      return Theme.blue;
    case "Arrange Meet Up":
      return Theme.orange;
    case "Locked":
      return Theme.orange;
    case "Receive":
      return Theme.yellow;
    case "Completed":
      return Theme.green;
    case "Cancelled":
      return Theme.red;
    default:
      return Theme.muted;
  }
};

const formatTransactionLabel = (type?: string) => {
  return type === "GIVEAWAY" ? "Give Away" : "Swap";
};

const shortenChipLabel = (value?: string, maxLength = 11) => {
  const clean = String(value || "").trim();
  if (!clean) return "";
  return clean.length > maxLength ? `${clean.slice(0, maxLength).trimEnd()}...` : clean;
};

const DELIVERY_APPS = [
  { label: "Grab Express", url: "https://www.grab.com/ph/express/" },
  { label: "Lalamove", url: "https://www.lalamove.com/en-ph/" },
  { label: "J&T Express", url: "https://www.jtexpress.ph/" },
  { label: "Ninja Van", url: "https://www.ninjavan.co/en-ph" },
] as const;

const hasDeliveryDetails = (info?: DeliveryInfo | null) => {
  if (!info) return false;

  return (
    !!info.provider ||
    !!info.bookingLink?.trim() ||
    !!info.notes?.trim() ||
    !!info.customProviderName?.trim()
  );
};

const hasRequiredDeliveryDetails = (info?: DeliveryInfo | null) => {
  if (!info) return false;

  const hasProvider =
    !!info.provider &&
    (info.provider !== "Other" || !!info.customProviderName?.trim());
  const hasTrackingLink = !!info.bookingLink?.trim() && isHttpsUrl(info.bookingLink);

  return hasProvider && hasTrackingLink;
};

const hasMeetUpDetails = (data?: Partial<TradeRequestDoc> | null) => {
  if (!data) return false;

  return (
    !!data.meetPlace?.trim() ||
    !!data.meetDate?.trim() ||
    !!data.meetTime?.trim() ||
    !!data.location?.trim() ||
    !!data.dateTime?.trim()
  );
};

const normalizeArrangementStatus = (
  rawValue: any,
  fallback: ArrangementStatus = "none"
): ArrangementStatus => {
  if (
    rawValue === "none" ||
    rawValue === "pending" ||
    rawValue === "agreed" ||
    rawValue === "declined"
  ) {
    return rawValue;
  }

  return fallback;
};

const normalizeArrangementDecision = (
  rawValue: any,
  fallback: ArrangementDecision = "pending"
): ArrangementDecision => {
  if (
    rawValue === "pending" ||
    rawValue === "agreed" ||
    rawValue === "declined"
  ) {
    return rawValue;
  }

  return fallback;
};

const getLegacyArrangementStatus = (data: any): ArrangementStatus => {
  if (data?.status === "Receive") return "agreed";
  if (
    data?.arrangeConfirmedOwner === true &&
    data?.arrangeConfirmedRequester === true
  ) {
    return "agreed";
  }
  if (data?.status === "Arrange Meet Up" || data?.status === "Arrange Meet-Up") {
    if (
      !!data?.meetPlace ||
      !!data?.meetDate ||
      !!data?.meetTime ||
      hasDeliveryDetails(data?.delivery?.shared) ||
      hasDeliveryDetails(data?.delivery?.owner) ||
      hasDeliveryDetails(data?.delivery?.requester)
    ) {
      return "pending";
    }
  }

  return "none";
};

const getSharedDeliveryDetails = (delivery?: DeliveryState | null) => {
  if (hasDeliveryDetails(delivery?.shared)) return delivery?.shared || null;
  if (hasDeliveryDetails(delivery?.owner)) return delivery?.owner || null;
  if (hasDeliveryDetails(delivery?.requester)) return delivery?.requester || null;
  return null;
};

const isSwapDeliveryComplete = (trade?: TradeRequestDoc | null) => {
  if (!trade || trade.type !== "SWAP") return false;

  return (
    hasRequiredDeliveryDetails(trade.delivery?.owner) &&
    hasRequiredDeliveryDetails(trade.delivery?.requester)
  );
};

const getDeliveryDetailsForUser = (
  trade: TradeRequestDoc | null | undefined,
  userId: string | null
) => {
  if (!trade || !userId) return null;
  if (userId === trade.ownerId) {
    return trade.delivery?.owner || null;
  }
  if (userId === trade.requesterId) {
    return trade.delivery?.requester || null;
  }
  return null;
};

const formatDeliveryProviderLabel = (info?: DeliveryInfo | null) => {
  if (!info) return "Not set yet";
  if (info.provider === "Other") {
    return info.customProviderName?.trim() || "Other";
  }
  return info.provider || "Not set yet";
};

const getLegacyDeliveryAgreementStatus = (
  data?: Partial<TradeRequestDoc> | null
): DeliveryAgreementStatus => {
  if (!data) return "none";

  const hasDeliverySelected =
    data?.method === "delivery" ||
    data?.arrangementMethod === "delivery" ||
    data?.fulfillmentMethod === "delivery";

  if (
    hasDeliverySelected ||
    hasDeliveryDetails(data?.delivery?.shared) ||
    hasDeliveryDetails(data?.delivery?.owner) ||
    hasDeliveryDetails(data?.delivery?.requester)
  ) {
    return "agreed";
  }

  return "none";
};

const getArrangementMethodValue = (
  data?: Partial<TradeRequestDoc> | null
): MethodSelection => {
  if (data?.method === "delivery") return "delivery";
  if (data?.arrangementMethod === "delivery") return "delivery";
  if (data?.fulfillmentMethod === "delivery") return "delivery";
  if (data?.method === "meetup") return "meetup";
  if (data?.arrangementMethod === "meetup") return "meetup";
  if (data?.fulfillmentMethod === "meetup") return "meetup";
  if (hasMeetUpDetails(data)) return "meetup";
  return "none";
};

const buildTradeRequestDoc = (id: string, data: any): TradeRequestDoc => ({
  id,
  ownerId: data.ownerId,
  requesterId: data.requesterId,
  requestedPostId: data.requestedPostId,
  offeredPostId: data.offeredPostId,
  type: data.type,
  status: data.status,

  meetPlace: data.meetPlace || "",
  meetDate: data.meetDate || "",
  meetTime: data.meetTime || "",
  meetNotes: data.meetNotes || data.notes || "",
  meetLocationMode: data.meetLocationMode || "manual",
  meetLat: typeof data.meetLat === "number" ? data.meetLat : undefined,
  meetLng: typeof data.meetLng === "number" ? data.meetLng : undefined,

  meetUpStatus: getMeetUpStatus(data.meetUpStatus),
  ownerConfirmed:
    typeof data.ownerConfirmed === "boolean"
      ? data.ownerConfirmed
      : data.arrangeConfirmedOwner === true,
  requesterConfirmed:
    typeof data.requesterConfirmed === "boolean"
      ? data.requesterConfirmed
      : data.arrangeConfirmedRequester === true,
  inputBy:
    data.inputBy ||
    getMeetUpInputBy({
      tradeType: data.type,
      encoderId: data.arrangementEncoderId,
      ownerId: data.ownerId,
    }),
  method:
    data.method === "delivery" || data.method === "meetup"
      ? data.method
      : data.arrangementMethod === "delivery" || data.arrangementMethod === "meetup"
      ? data.arrangementMethod
      : data.fulfillmentMethod === "delivery" || data.fulfillmentMethod === "meetup"
      ? data.fulfillmentMethod
      : undefined,
  location: data.location || data.meetPlace || "",
  dateTime:
    data.dateTime || toMeetUpDateTimeString(data.meetDate || "", data.meetTime || ""),
  notes: data.notes || data.meetNotes || "",
  deliveryLink:
    data.deliveryLink ||
    data.delivery?.shared?.bookingLink ||
    data.delivery?.owner?.bookingLink ||
    data.delivery?.requester?.bookingLink ||
    "",
  acknowledgedByOwner:
    typeof data.acknowledgedByOwner === "boolean"
      ? data.acknowledgedByOwner
      : false,
  acknowledgedByRequester:
    typeof data.acknowledgedByRequester === "boolean"
      ? data.acknowledgedByRequester
      : false,
  lastAcknowledgedAction: data.lastAcknowledgedAction || "",
  lastAcknowledgedAt: data.lastAcknowledgedAt || null,
  receiverConfirmed:
    typeof data.receiverConfirmed === "boolean"
      ? data.receiverConfirmed
      : data.type === "GIVEAWAY" && data.requesterConfirmed === true,

  arrangementStatus: normalizeArrangementStatus(
    data.arrangementStatus,
    getLegacyArrangementStatus(data)
  ),
  arrangementMethod: getArrangementMethodValue(data),
  arrangementEncoderId: data.arrangementEncoderId || "",
  arrangementVersion:
    typeof data.arrangementVersion === "number" ? data.arrangementVersion : 0,
  ownerArrangementDecision: normalizeArrangementDecision(
    data.ownerArrangementDecision,
    data.arrangeConfirmedOwner === true ? "agreed" : "pending"
  ),
  requesterArrangementDecision: normalizeArrangementDecision(
    data.requesterArrangementDecision,
    data.arrangeConfirmedRequester === true ? "agreed" : "pending"
  ),
  declinedBy: data.declinedBy || "",
  declineReason: data.declineReason || "",
  lastActionBy: data.lastActionBy || "",
  lastActionAt: data.lastActionAt || null,

  arrangeConfirmedOwner:
    typeof data.arrangeConfirmedOwner === "boolean"
      ? data.arrangeConfirmedOwner
      : false,
  arrangeConfirmedRequester:
    typeof data.arrangeConfirmedRequester === "boolean"
      ? data.arrangeConfirmedRequester
      : false,
  arrangeOwnerPhotoUrl:
    data.arrangeOwnerPhotoUrl || data.ownerMeetPhotoUrl || null,
  arrangeRequesterPhotoUrl:
    data.arrangeRequesterPhotoUrl || data.requesterMeetPhotoUrl || null,
  ownerMeetPhotoUrl:
    data.ownerMeetPhotoUrl || data.arrangeOwnerPhotoUrl || null,
  requesterMeetPhotoUrl:
    data.requesterMeetPhotoUrl || data.arrangeRequesterPhotoUrl || null,

  meetUpdatedAt: data.meetUpdatedAt,

  fulfillmentMethod: getArrangementMethodValue(data),
  delivery: (data.delivery || {}) as DeliveryState,
  deliveryAgreementStatus: normalizeArrangementStatus(
    data.deliveryAgreementStatus,
    getLegacyDeliveryAgreementStatus(data)
  ),
  ownerDeliveryAgreementDecision: normalizeArrangementDecision(
    data.ownerDeliveryAgreementDecision,
    normalizeArrangementStatus(
      data.deliveryAgreementStatus,
      getLegacyDeliveryAgreementStatus(data)
    ) === "agreed"
      ? "agreed"
      : "pending"
  ),
  requesterDeliveryAgreementDecision: normalizeArrangementDecision(
    data.requesterDeliveryAgreementDecision,
    normalizeArrangementStatus(
      data.deliveryAgreementStatus,
      getLegacyDeliveryAgreementStatus(data)
    ) === "agreed"
      ? "agreed"
      : "pending"
  ),
  deliveryAgreementLastActionBy: data.deliveryAgreementLastActionBy || "",
  deliveryAgreementLastActionAt: data.deliveryAgreementLastActionAt || null,

  cancellationReason: data.cancellationReason || "",
  cancelledBy: data.cancelledBy || "",
  cancelledByName: data.cancelledByName || "",
  cancelSource: data.cancelSource || "",
});

const getBestItemTitle = (item: PostDoc | null) => {
  if (!item) return "Item";
  return item.itemTitle || item.description || item.clothingType || "Item";
};

const getBestDescription = (item: PostDoc | null) => {
  if (!item) return "";
  return item.description || item.itemDescription || "";
};

const ItemSection = ({
  title,
  item,
}: {
  title: string;
  item: PostDoc | null;
}) => {
  const [expanded, setExpanded] = useState(false);

  const itemTitle = getBestItemTitle(item);
  const itemDescription = getBestDescription(item);
  const hasMoreDetails =
    !!item?.clothingType ||
    !!item?.size ||
    !!item?.condition ||
    !!item?.genderFit ||
    !!item?.sizeDescription ||
    !!item?.defectNotes ||
    !!item?.extraDetails ||
    !!itemDescription;

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>

      <View style={styles.itemRow}>
        {item?.images?.[0] ? (
          <Image source={{ uri: item.images[0] }} style={styles.itemImage} />
        ) : (
          <View style={styles.placeholderImage}>
            <Ionicons name="image-outline" size={22} color="#999" />
          </View>
        )}

        <View style={{ flex: 1 }}>
          <Text style={styles.itemName}>{itemTitle}</Text>
          <Text style={styles.itemMeta}>Description: {itemDescription || "-"}</Text>
          <Text style={styles.itemMeta}>Size: {item?.size || "-"}</Text>

          {hasMoreDetails && (
            <>
              <TouchableOpacity onPress={() => setExpanded(!expanded)}>
                <Text style={styles.seeMoreText}>
                  {expanded ? "See Less" : "See More"}
                </Text>
              </TouchableOpacity>

              {expanded && (
                <View style={{ marginTop: 6 }}>
                  {!!item?.clothingType && (
                    <Text style={styles.extraText}>Type: {item.clothingType}</Text>
                  )}
                  {!!item?.condition && (
                    <Text style={styles.extraText}>Condition: {item.condition}</Text>
                  )}
                  {!!item?.genderFit && (
                    <Text style={styles.extraText}>Fit: {item.genderFit}</Text>
                  )}
                  {!!item?.sizeDescription && (
                    <Text style={styles.extraText}>
                      Measurements: {item.sizeDescription}
                    </Text>
                  )}
                  {!!item?.defectNotes && (
                    <Text style={styles.extraText}>Defects: {item.defectNotes}</Text>
                  )}
                  {!!item?.extraDetails && (
                    <Text style={styles.extraText}>
                      Extra Details: {item.extraDetails}
                    </Text>
                  )}
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </View>
  );
};

export default function ArrangeMeetupScreen() {
  const { tradeRequestId } = useLocalSearchParams<{ tradeRequestId?: string }>();
  const router = useRouter();
  const auth = getAuth();
  const currentUserId = auth.currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [trade, setTrade] = useState<TradeRequestDoc | null>(null);
  const [mainPost, setMainPost] = useState<PostDoc | null>(null);
  const [offerPost, setOfferPost] = useState<PostDoc | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<UserProfile | null>(null);
  const [requesterProfile, setRequesterProfile] = useState<UserProfile | null>(
    null
  );

  const [providerWebsite, setProviderWebsite] = useState("");

  const [meetPlace, setMeetPlace] = useState("");
  const [meetDate, setMeetDate] = useState("");
  const [meetTime, setMeetTime] = useState("");
  const [meetNotes, setMeetNotes] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [locationMode, setLocationMode] = useState<LocationMode>("manual");
  const [meetLat, setMeetLat] = useState<number | null>(null);
  const [meetLng, setMeetLng] = useState<number | null>(null);

  const [fulfillmentMethod, setFulfillmentMethod] =
    useState<MethodSelection>("none");

  const [myDeliveryProvider, setMyDeliveryProvider] =
    useState<DeliveryProvider>("");
  const [myDeliveryNotes, setMyDeliveryNotes] = useState("");
  const [myDeliveryLink, setMyDeliveryLink] = useState("");
  const [myCustomProviderName, setMyCustomProviderName] = useState("");
  const [selectedEncoderId, setSelectedEncoderId] = useState("");

  const [showChooseModal, setShowChooseModal] = useState(false);
  const [competingRequests, setCompetingRequests] = useState<CompetingRequest[]>(
    []
  );
  const [choosingId, setChoosingId] = useState<string | null>(null);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showOtherModal, setShowOtherModal] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState("");
  const [otherReasonText, setOtherReasonText] = useState("");

  const [showReportMenuModal, setShowReportMenuModal] = useState(false);
  const [showReportReasonModal, setShowReportReasonModal] = useState(false);
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<"transaction" | "user" | null>(
    null
  );
  const [customReportReason, setCustomReportReason] = useState("");
  const [showProofPhotoSourceModal, setShowProofPhotoSourceModal] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    buttonText: string;
    variant: "primary" | "danger" | "warning";
    onClose: (() => void) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    buttonText: "OK",
    variant: "primary",
    onClose: null,
  });
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    variant: "primary" | "danger";
    onConfirm: (() => void) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    cancelText: "Cancel",
    variant: "primary",
    onConfirm: null,
  });
  const hasRedirectedToReceive = useRef(false);

  const isOwner = !!trade && currentUserId === trade.ownerId;
  const isRequester = !!trade && currentUserId === trade.requesterId;

  const otherProfile: UserProfile | null =
    isOwner ? requesterProfile : isRequester ? ownerProfile : null;
  const otherUserId = isOwner
    ? trade?.requesterId || ""
    : isRequester
    ? trade?.ownerId || ""
    : "";
  const arrangementStatus = normalizeArrangementStatus(
    trade?.arrangementStatus,
    trade ? getLegacyArrangementStatus(trade) : "none"
  );
  const arrangementMethod = getArrangementMethodValue(trade);
  const deliveryAgreementStatus = normalizeArrangementStatus(
    trade?.deliveryAgreementStatus,
    trade ? getLegacyDeliveryAgreementStatus(trade) : "none"
  );
  const sharedDelivery = useMemo(
    () => getSharedDeliveryDetails(trade?.delivery),
    [trade?.delivery]
  );
  const ownerDelivery = trade?.delivery?.owner || null;
  const requesterDelivery = trade?.delivery?.requester || null;
  const isSwapDelivery = trade?.type === "SWAP";
  const isDeliveryMethodSelected =
    arrangementMethod === "delivery" || fulfillmentMethod === "delivery";

  const showFeedbackModal = useCallback(
    ({
      title,
      message,
      buttonText = "OK",
      variant = "primary",
      onClose = null,
    }: {
      title: string;
      message: string;
      buttonText?: string;
      variant?: "primary" | "danger" | "warning";
      onClose?: (() => void) | null;
    }) => {
      setFeedbackModal({
        visible: true,
        title,
        message,
        buttonText,
        variant,
        onClose,
      });
    },
    []
  );

  const closeFeedbackModal = useCallback(() => {
    const nextAction = feedbackModal.onClose;

    setFeedbackModal((prev) => ({
      ...prev,
      visible: false,
      onClose: null,
    }));

    if (nextAction) {
      nextAction();
    }
  }, [feedbackModal.onClose]);

  const showConfirmModal = useCallback(
    ({
      title,
      message,
      confirmText = "Confirm",
      cancelText = "Cancel",
      variant = "primary",
      onConfirm,
    }: {
      title: string;
      message: string;
      confirmText?: string;
      cancelText?: string;
      variant?: "primary" | "danger";
      onConfirm: () => void;
    }) => {
      setConfirmModal({
        visible: true,
        title,
        message,
        confirmText,
        cancelText,
        variant,
        onConfirm,
      });
    },
    []
  );

  const closeConfirmModal = useCallback(() => {
    setConfirmModal((prev) => ({
      ...prev,
      visible: false,
      onConfirm: null,
    }));
  }, []);

  const handleConfirmModalAction = useCallback(() => {
    const nextAction = confirmModal.onConfirm;

    setConfirmModal((prev) => ({
      ...prev,
      visible: false,
      onConfirm: null,
    }));

    nextAction?.();
  }, [confirmModal.onConfirm]);
  const logTradeHistory = useCallback(
    async (tradeId: string, entry: Parameters<typeof addTradeHistoryEntry>[0]["entry"]) => {
      try {
        await addTradeHistoryEntry({
          db,
          tradeId,
          entry,
        });
      } catch (error) {
        console.log("trade history log error:", error);
      }
    },
    []
  );
  const myDeliveryDetails = useMemo(
    () => getDeliveryDetailsForUser(trade, currentUserId),
    [currentUserId, trade]
  );
  const otherDeliveryDetails = useMemo(
    () => getDeliveryDetailsForUser(trade, otherUserId || null),
    [otherUserId, trade]
  );
  const arrangementVersion = trade?.arrangementVersion || 0;
  const proposalEncoderId =
    trade?.type === "GIVEAWAY"
      ? trade?.ownerId || ""
      : trade?.arrangementEncoderId || "";
  const detailsEditorRole =
    trade?.inputBy ||
    getMeetUpInputBy({
      tradeType: trade?.type,
      encoderId: proposalEncoderId,
      ownerId: trade?.ownerId,
    });
  const effectiveSelectedEncoderId =
    trade?.type === "GIVEAWAY"
      ? trade?.ownerId || ""
      : selectedEncoderId || proposalEncoderId || currentUserId || "";

  const transactionType = formatTransactionLabel(trade?.type);

  const yourDecision = isOwner
    ? normalizeArrangementDecision(trade?.ownerArrangementDecision)
    : normalizeArrangementDecision(trade?.requesterArrangementDecision);
  const otherDecision = isOwner
    ? normalizeArrangementDecision(trade?.requesterArrangementDecision)
    : normalizeArrangementDecision(trade?.ownerArrangementDecision);
  const yourDeliveryAgreementDecision = isOwner
    ? normalizeArrangementDecision(trade?.ownerDeliveryAgreementDecision)
    : normalizeArrangementDecision(trade?.requesterDeliveryAgreementDecision);
  const otherDeliveryAgreementDecision = isOwner
    ? normalizeArrangementDecision(trade?.requesterDeliveryAgreementDecision)
    : normalizeArrangementDecision(trade?.ownerDeliveryAgreementDecision);
  const isProposalEncoder =
    !!currentUserId &&
    !!proposalEncoderId &&
    currentUserId === proposalEncoderId;
  const proposalHasSavedArrangementDetails = useMemo(() => {
    if (!trade) return false;

    if (isDeliveryMethodSelected) {
      if (deliveryAgreementStatus !== "agreed") {
        return false;
      }
      return trade.type === "SWAP"
        ? isSwapDeliveryComplete(trade)
        : hasRequiredDeliveryDetails(sharedDelivery);
    }

    return !!trade.meetPlace || !!trade.meetDate || !!trade.meetTime;
  }, [deliveryAgreementStatus, isDeliveryMethodSelected, sharedDelivery, trade]);
  const canChooseEncoder = useMemo(() => {
    if (!trade || !currentUserId) return false;
    if (trade.type === "GIVEAWAY") return false;
    if (trade.meetUpStatus === "agreed" || arrangementStatus === "agreed") return false;
    if (isDeliveryMethodSelected && deliveryAgreementStatus !== "none") return false;
    return !proposalHasSavedArrangementDetails;
  }, [
    arrangementStatus,
    currentUserId,
    deliveryAgreementStatus,
    isDeliveryMethodSelected,
    proposalHasSavedArrangementDetails,
    trade,
  ]);
  const canEditArrange = useMemo(() => {
    if (!trade || !currentUserId) return false;
    if (trade.meetUpStatus === "agreed" || arrangementStatus === "agreed") return false;
    if (isDeliveryMethodSelected && deliveryAgreementStatus !== "none") return false;

    if (trade.type === "GIVEAWAY") {
      return isOwner;
    }

    if (!proposalHasSavedArrangementDetails) {
      return effectiveSelectedEncoderId === currentUserId || !effectiveSelectedEncoderId;
    }

    if (arrangementStatus === "pending" || trade.meetUpStatus === "pending") {
      return false;
    }

    return true;
  }, [
    arrangementStatus,
    currentUserId,
    deliveryAgreementStatus,
    effectiveSelectedEncoderId,
    isDeliveryMethodSelected,
    isOwner,
    isProposalEncoder,
    proposalHasSavedArrangementDetails,
    proposalEncoderId,
    trade,
  ]);
  const canRespondToProposal =
    arrangementStatus === "pending" &&
    !!trade &&
    !!currentUserId &&
    (trade.type === "SWAP" || !isOwner);
  const canDeclineProposal = canRespondToProposal;

  const arrangementLocked =
    mainPost?.isLocked === true &&
    !!mainPost?.lockedTradeRequestId &&
    !!trade?.id &&
    mainPost.lockedTradeRequestId !== trade.id;

  const hasSavedArrangementDetails = proposalHasSavedArrangementDetails;
  const mySavedDeliveryComplete = hasRequiredDeliveryDetails(myDeliveryDetails);
  const otherSavedDeliveryComplete = hasRequiredDeliveryDetails(otherDeliveryDetails);
  const canEditDeliveryDetails = useMemo(() => {
    if (!trade || !currentUserId) return false;
    if (trade.meetUpStatus === "agreed" || arrangementStatus === "agreed") return false;
    if (!isDeliveryMethodSelected) return false;
    if (deliveryAgreementStatus !== "agreed") return false;

    if (trade.type === "GIVEAWAY") {
      return isOwner && !hasRequiredDeliveryDetails(sharedDelivery);
    }

    if (trade.type === "SWAP") {
      return !hasRequiredDeliveryDetails(myDeliveryDetails);
    }

    return false;
  }, [
    arrangementStatus,
    currentUserId,
    deliveryAgreementStatus,
    isDeliveryMethodSelected,
    isOwner,
    myDeliveryDetails,
    sharedDelivery,
    trade,
  ]);
  const canAgreeProposal =
    canRespondToProposal &&
    yourDecision !== "agreed" &&
    hasSavedArrangementDetails;

  const canUploadProofPhoto =
    !!trade &&
    !!currentUserId &&
    (isDeliveryMethodSelected
      ? mySavedDeliveryComplete
      : hasSavedArrangementDetails);
  const ownerMeetProofPhoto =
    trade?.ownerMeetPhotoUrl || trade?.arrangeOwnerPhotoUrl || null;
  const requesterMeetProofPhoto =
    trade?.requesterMeetPhotoUrl || trade?.arrangeRequesterPhotoUrl || null;
  const yourMeetProofPhoto = isOwner
    ? ownerMeetProofPhoto
    : requesterMeetProofPhoto;
  const otherMeetProofPhoto = isOwner
    ? requesterMeetProofPhoto
    : ownerMeetProofPhoto;
  const isMeetUpArrangement =
    arrangementMethod === "meetup" || fulfillmentMethod === "meetup";

  const selectDeliveryProvider = (providerLabel: string) => {
    const found = DELIVERY_APPS.find((a) => a.label === providerLabel);
    setMyDeliveryProvider(providerLabel as DeliveryProvider);
    setProviderWebsite(found?.url || "");
    setMyCustomProviderName("");
  };

  const openProviderWebsite = async () => {
    if (!providerWebsite) return;

    try {
      const supported = await Linking.canOpenURL(providerWebsite);
      if (!supported) {
        showFeedbackModal({
          title: "Cannot open link",
          message: "This provider website cannot be opened right now.",
          variant: "warning",
        });
        return;
      }
      await Linking.openURL(providerWebsite);
    } catch {
      showFeedbackModal({
        title: "Unable to open",
        message: "Could not open the provider website.",
        variant: "danger",
      });
    }
  };

  const openOtherUserProfile = () => {
    if (!otherProfile?.id || !trade?.id) return;

    router.push({
      pathname: "/otherUserProfile",
      params: {
        userId: otherProfile.id,
        returnTo: "arrangeMeetup",
        tradeRequestId: trade.id,
      },
    } as any);
  };

  const handleSelectMeetupMethod = () => {
    if (!canEditArrange) return;
    if (isDeliveryMethodSelected && deliveryAgreementStatus !== "none") {
      showFeedbackModal({
        title: "Delivery in progress",
        message:
          "Finish or decline the delivery option first before choosing another method.",
        variant: "warning",
      });
      return;
    }

    setFulfillmentMethod("meetup");
  };

  const handleSelectDeliveryMethod = async () => {
    if (!trade || !currentUserId || !canEditArrange) return;

    if (isDeliveryMethodSelected && deliveryAgreementStatus !== "none") {
      setFulfillmentMethod("delivery");
      return;
    }

    setSaving(true);
    try {
      const refTrade = doc(db, "tradeRequests", trade.id);
      let nextTradeDoc: TradeRequestDoc | null = null;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) throw new Error("ARRANGEMENT_NOT_FOUND");

        const update: any = {
          deliveryAgreementStatus: "pending",
          ownerDeliveryAgreementDecision: "pending",
          requesterDeliveryAgreementDecision: "pending",
          deliveryAgreementLastActionBy: currentUserId,
          deliveryAgreementLastActionAt: new Date(),
          fulfillmentMethod: "delivery",
          arrangementMethod: null,
          method: null,
          arrangementStatus: "none",
          ownerArrangementDecision: "pending",
          requesterArrangementDecision: "pending",
          declinedBy: "",
          declineReason: "",
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          meetUpdatedAt: new Date(),
          delivery: {},
          deliveryLink: "",
          location: "",
          dateTime: "",
          notes: "",
          meetPlace: "",
          meetDate: "",
          meetTime: "",
          meetNotes: "",
          meetLat: null,
          meetLng: null,
          meetLocationMode: "manual",
          arrangeOwnerPhotoUrl: null,
          arrangeRequesterPhotoUrl: null,
          ownerMeetPhotoUrl: null,
          requesterMeetPhotoUrl: null,
        };

        transaction.update(refTrade, update);
        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }
      setFulfillmentMethod("delivery");
    } catch (error) {
      console.log("handleSelectDeliveryMethod error:", error);
      showFeedbackModal({
        title: "Unable to select delivery",
        message: "Could not start the delivery agreement step.",
        variant: "danger",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRespondToDeliveryAgreement = async (
    decision: "agreed" | "declined"
  ) => {
    if (!trade || !currentUserId) return;

    setSaving(true);
    try {
      const refTrade = doc(db, "tradeRequests", trade.id);
      let nextTradeDoc: TradeRequestDoc | null = null;
      let wasDeclined = false;
      let bothAgreed = false;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) throw new Error("ARRANGEMENT_NOT_FOUND");

        const latest = buildTradeRequestDoc(snap.id, snap.data());

        if (decision === "declined") {
          wasDeclined = true;
          const resetUpdate: any = {
            deliveryAgreementStatus: "none",
            ownerDeliveryAgreementDecision: "pending",
            requesterDeliveryAgreementDecision: "pending",
            deliveryAgreementLastActionBy: currentUserId,
            deliveryAgreementLastActionAt: new Date(),
            fulfillmentMethod: null,
            arrangementMethod: null,
            method: null,
            arrangementStatus: "none",
            ownerArrangementDecision: "pending",
            requesterArrangementDecision: "pending",
            declinedBy: "",
            declineReason: "",
            lastActionBy: currentUserId,
            lastActionAt: new Date(),
            lastAcknowledgedAction: "delivery_option_declined",
            lastAcknowledgedAt: new Date(),
            meetUpdatedAt: new Date(),
            delivery: {},
            deliveryLink: "",
            location: "",
            dateTime: "",
            notes: "",
            meetPlace: "",
            meetDate: "",
            meetTime: "",
            meetNotes: "",
            meetLat: null,
            meetLng: null,
            meetLocationMode: "manual",
            ownerConfirmed: false,
            requesterConfirmed: false,
            receiverConfirmed: false,
            acknowledgedByOwner: currentUserId === latest.ownerId,
            acknowledgedByRequester: currentUserId === latest.requesterId,
            arrangeConfirmedOwner: false,
            arrangeConfirmedRequester: false,
            arrangeOwnerPhotoUrl: null,
            arrangeRequesterPhotoUrl: null,
            ownerMeetPhotoUrl: null,
            requesterMeetPhotoUrl: null,
            status: "Arrange Meet Up",
          };

          transaction.update(refTrade, resetUpdate);
          nextTradeDoc = buildTradeRequestDoc(snap.id, {
            ...snap.data(),
            ...resetUpdate,
          });
          return;
        }

        const ownerDecision =
          currentUserId === latest.ownerId
            ? "agreed"
            : normalizeArrangementDecision(
                latest.ownerDeliveryAgreementDecision,
                "pending"
              );
        const requesterDecision =
          currentUserId === latest.requesterId
            ? "agreed"
            : normalizeArrangementDecision(
                latest.requesterDeliveryAgreementDecision,
                "pending"
              );

        bothAgreed =
          ownerDecision === "agreed" && requesterDecision === "agreed";

        const update: any = {
          deliveryAgreementStatus: bothAgreed ? "agreed" : "pending",
          ownerDeliveryAgreementDecision: ownerDecision,
          requesterDeliveryAgreementDecision: requesterDecision,
          deliveryAgreementLastActionBy: currentUserId,
          deliveryAgreementLastActionAt: new Date(),
          fulfillmentMethod: "delivery",
          arrangementMethod: bothAgreed ? "delivery" : null,
          method: null,
          arrangementStatus: "none",
          ownerArrangementDecision: "pending",
          requesterArrangementDecision: "pending",
          declinedBy: "",
          declineReason: "",
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          meetUpdatedAt: new Date(),
          status: "Arrange Meet Up",
        };

        transaction.update(refTrade, update);
        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }

      if (wasDeclined) {
        setFulfillmentMethod("none");
        showFeedbackModal({
          title: "Delivery option declined",
          message: "Delivery option was declined. Please choose a method again.",
          variant: "warning",
        });
        return;
      }

      setFulfillmentMethod("delivery");
      showFeedbackModal({
        title: bothAgreed ? "Delivery approved" : "Agreement saved",
        message: bothAgreed
          ? "Both users agreed to use Delivery. You can now enter delivery details."
          : "Your delivery agreement was saved. Please wait for the other user.",
      });
    } catch (error) {
      console.log("handleRespondToDeliveryAgreement error:", error);
      showFeedbackModal({
        title: "Unable to update delivery agreement",
        message: "Could not save the delivery agreement right now.",
        variant: "danger",
      });
    } finally {
      setSaving(false);
    }
  };

  const uploadProofPhoto = async (uri: string) => {
    if (!trade || !currentUserId) return null;

    try {
      setUploadingProof(true);

      const form = new FormData();
      form.append(
        "file",
        {
          uri,
          type: "image/jpeg",
          name: `meet_proof_${trade.id}_${currentUserId}.jpg`,
        } as any
      );
      form.append("upload_preset", "unsigned_present");
      form.append("cloud_name", "ds63bguzo");

      const response = await fetch(
        "https://api.cloudinary.com/v1_1/ds63bguzo/image/upload",
        {
          method: "POST",
          body: form,
        }
      );

      const data = await response.json();
      return data.secure_url || null;
    } catch (error) {
      console.log("uploadProofPhoto error:", error);
      showFeedbackModal({
        title: "Upload failed",
        message: "Failed to upload proof photo.",
        variant: "danger",
      });
      return null;
    } finally {
      setUploadingProof(false);
    }
  };

  const savePickedProofPhoto = async (uri: string) => {
    if (!trade || !currentUserId) return;

    const uploadedUrl = await uploadProofPhoto(uri);
    if (!uploadedUrl) return;

    const isCurrentOwner = currentUserId === trade.ownerId;
    const update = isCurrentOwner
      ? {
          ownerMeetPhotoUrl: uploadedUrl,
          arrangeOwnerPhotoUrl: uploadedUrl,
          meetUpdatedAt: new Date(),
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
        }
      : {
          requesterMeetPhotoUrl: uploadedUrl,
          arrangeRequesterPhotoUrl: uploadedUrl,
          meetUpdatedAt: new Date(),
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
        };

    try {
      await updateDoc(doc(db, "tradeRequests", trade.id), update);

      setTrade((prev) =>
        prev
          ? {
              ...prev,
              ...update,
            }
          : prev
      );

      if (otherUserId) {
        await sendStatusNotification({
          toUserId: otherUserId,
          status: trade.status || "Arrange Meet Up",
          title: "Proof photo updated",
          message:
            "The other user uploaded an item proof photo. Please review it in the arrangement screen.",
          requestId: trade.id,
          postId: trade.requestedPostId,
        });
      }

      await logTradeHistory(trade.id, {
        type: "proof_uploaded",
        title: isCurrentOwner ? "Owner Proof Uploaded" : "Requester Proof Uploaded",
        description: isCurrentOwner
          ? "The owner uploaded a proof photo during the arrangement stage."
          : "The requester uploaded a proof photo during the arrangement stage.",
        status: trade.status || "Arrange Meet Up",
        actorId: currentUserId,
        actorLabel: isCurrentOwner ? "Owner" : "Requester",
        meta: {
          proofSide: isCurrentOwner ? "owner" : "requester",
          photoUrl: uploadedUrl,
        },
      });

      showFeedbackModal({
        title: "Proof Uploaded",
        message: "Your proof photo has been submitted successfully.",
      });
    } catch (error) {
      console.log("savePickedProofPhoto error:", error);
      showFeedbackModal({
        title: "Save failed",
        message: "Failed to save proof photo.",
        variant: "danger",
      });
    }
  };

  const handleTakeProofPhoto = async () => {
    if (!trade || !currentUserId) return;
    setShowProofPhotoSourceModal(false);

    const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();

    if (cameraPermission.status !== "granted") {
      showFeedbackModal({
        title: "Permission required",
        message: "Camera permission is needed to take a proof photo.",
        variant: "warning",
      });
      return;
    }

    const picked = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.85,
    });

    if (picked.canceled || !picked.assets?.[0]?.uri) return;

    await savePickedProofPhoto(picked.assets[0].uri);
  };

  const handleChooseProofPhotoFromGallery = async () => {
    if (!trade || !currentUserId) return;
    setShowProofPhotoSourceModal(false);

    const libraryPermission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (libraryPermission.status !== "granted") {
      showFeedbackModal({
        title: "Permission required",
        message: "Photo library permission is needed to choose a proof photo.",
        variant: "warning",
      });
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.85,
    });

    if (picked.canceled || !picked.assets?.[0]?.uri) return;

    await savePickedProofPhoto(picked.assets[0].uri);
  };

  const handleUploadMeetProofPhoto = async () => {
    if (!trade || !currentUserId || uploadingProof) return;

    if (!canUploadProofPhoto) {
      showFeedbackModal({
        title: "Save details first",
        message:
          isDeliveryMethodSelected
            ? "Please save your delivery details before uploading proof photos."
            : "Please wait until arrangement details are saved before uploading proof photos.",
        variant: "warning",
      });
      return;
    }

    setShowProofPhotoSourceModal(true);
  };
  useEffect(() => {
    const loadAll = async () => {
      if (!tradeRequestId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        const refTrade = doc(db, "tradeRequests", tradeRequestId);
        const snap = await getDoc(refTrade);

        if (!snap.exists()) {
          showFeedbackModal({
            title: "Transaction not found",
            message: "This transaction no longer exists.",
            variant: "warning",
            onClose: () => router.replace("/notifications"),
          });
          setLoading(false);
          return;
        }

        const data = snap.data() as any;

        const [loadedOwnerProfile, loadedRequesterProfile] = await Promise.all([
          data.ownerId
            ? loadUserProfileWithRating({
                db,
                userId: data.ownerId,
                fallbackName: "Owner",
              })
            : Promise.resolve(null),
          data.requesterId
            ? loadUserProfileWithRating({
                db,
                userId: data.requesterId,
                fallbackName: "Requester",
              })
            : Promise.resolve(null),
        ]);

        setOwnerProfile(loadedOwnerProfile);
        setRequesterProfile(loadedRequesterProfile);

        const t = buildTradeRequestDoc(snap.id, data);

        setTrade(t);

        setMeetPlace(t.meetPlace || "");
        setMeetDate(t.meetDate || "");
        setMeetTime(t.meetTime || "");
        setMeetNotes(t.meetNotes || t.notes || "");
        setLocationMode(t.meetLocationMode || "manual");
        setMeetLat(typeof t.meetLat === "number" ? t.meetLat : null);
        setMeetLng(typeof t.meetLng === "number" ? t.meetLng : null);

        setFulfillmentMethod(getArrangementMethodValue(t));
        setSelectedEncoderId(
          t.type === "GIVEAWAY"
            ? t.ownerId
            : t.arrangementEncoderId || currentUserId || t.ownerId
        );

        const savedDelivery = getDeliveryDetailsForUser(t, currentUserId);
        const savedProvider = (savedDelivery?.provider as DeliveryProvider) || "";
        setMyDeliveryProvider(savedProvider);
        setMyDeliveryNotes(savedDelivery?.notes || "");
        setMyDeliveryLink(savedDelivery?.bookingLink || "");
        setMyCustomProviderName(savedDelivery?.customProviderName || "");

        const foundProvider = DELIVERY_APPS.find((a) => a.label === savedProvider);
        setProviderWebsite(foundProvider?.url || "");

        if (data.requestedPostId) {
          const mainSnap = await getDoc(doc(db, "posts", data.requestedPostId));
          if (mainSnap.exists()) {
            const requestedState = await syncItemAvailability(data.requestedPostId);
            const requestedData = {
              id: mainSnap.id,
              ...(mainSnap.data() as any),
              status: requestedState.postStatus,
              isLocked: requestedState.postIsLocked,
              lockedTradeRequestId: requestedState.postLockedTradeRequestId,
            } as PostDoc;

            if (
              isTradeBlockedByItemState({
                tradeId: t.id,
                rawStatus: t.status,
                requestedPost: requestedData,
              })
            ) {
              await autoCancelConflictingTransaction({
                request: t,
                reason: "Another request was selected for this item.",
              });

              showFeedbackModal({
                title: "Transaction no longer available",
                message: "Another request was already selected for this item.",
                variant: "warning",
                onClose: () => router.replace("/notifications"),
              });
              return;
            }

            setMainPost(requestedData);
          }
        }

        if (data.offeredPostId) {
          const offerSnap = await getDoc(doc(db, "posts", data.offeredPostId));
          if (offerSnap.exists()) {
            const offeredState = await syncItemAvailability(data.offeredPostId);
            const offeredData = {
              id: offerSnap.id,
              ...(offerSnap.data() as any),
              status: offeredState.postStatus,
              isLocked: offeredState.postIsLocked,
              lockedTradeRequestId: offeredState.postLockedTradeRequestId,
            } as PostDoc;

            if (
              isTradeBlockedByItemState({
                tradeId: t.id,
                rawStatus: t.status,
                offeredPost: offeredData,
              })
            ) {
              await autoCancelConflictingTransaction({
                request: t,
                reason:
                  "This request was cancelled because the offered item was already committed to another transaction.",
              });

              showFeedbackModal({
                title: "Transaction no longer available",
                message:
                  "This request was cancelled because the offered item is already committed to another transaction.",
                variant: "warning",
                onClose: () => router.replace("/notifications"),
              });
              return;
            }

            setOfferPost(offeredData);
          }
        }
      } catch (err) {
        console.log("ArrangeMeetup loadAll error:", err);
        showFeedbackModal({
          title: "Unable to load",
          message: "Failed to load meetup details.",
          variant: "danger",
        });
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, [currentUserId, router, showFeedbackModal, tradeRequestId]);

  useEffect(() => {
    if (!tradeRequestId) return;

    const unsubscribe = onSnapshot(
      doc(db, "tradeRequests", String(tradeRequestId)),
      (snap) => {
        if (!snap.exists()) return;

        const data = snap.data() as any;
        setTrade(buildTradeRequestDoc(snap.id, data));
      },
      (error) => {
        console.log("arrangeMeetup live transaction error:", error);
      }
    );

    return unsubscribe;
  }, [tradeRequestId]);

  useEffect(() => {
    if (!trade) return;

    setMeetPlace(trade.meetPlace || "");
    setMeetDate(trade.meetDate || "");
    setMeetTime(trade.meetTime || "");
    setMeetNotes(trade.meetNotes || trade.notes || "");
    setLocationMode(trade.meetLocationMode || "manual");
    setMeetLat(typeof trade.meetLat === "number" ? trade.meetLat : null);
    setMeetLng(typeof trade.meetLng === "number" ? trade.meetLng : null);
    setFulfillmentMethod(getArrangementMethodValue(trade));

    const savedDelivery = getDeliveryDetailsForUser(trade, currentUserId);
    const savedProvider = (savedDelivery?.provider as DeliveryProvider) || "";
    setMyDeliveryProvider(savedProvider);
    setMyDeliveryNotes(savedDelivery?.notes || "");
    setMyDeliveryLink(savedDelivery?.bookingLink || "");
    setMyCustomProviderName(savedDelivery?.customProviderName || "");
    setSelectedEncoderId(
      trade.type === "GIVEAWAY"
        ? trade.ownerId
        : trade.arrangementEncoderId || currentUserId || trade.ownerId
    );

    const foundProvider = DELIVERY_APPS.find((a) => a.label === savedProvider);
    setProviderWebsite(foundProvider?.url || "");
  }, [
    currentUserId,
    trade?.arrangementEncoderId,
    trade?.arrangementMethod,
    trade?.arrangementVersion,
    trade?.delivery,
    trade?.id,
    trade?.meetDate,
    trade?.meetLat,
    trade?.meetLng,
    trade?.meetLocationMode,
    trade?.meetNotes,
    trade?.meetPlace,
    trade?.meetTime,
    trade?.notes,
    trade?.ownerId,
    trade?.type,
  ]);

  useEffect(() => {
    if (!trade?.id) return;

    if (trade.status !== "Receive") {
      hasRedirectedToReceive.current = false;
      return;
    }

    if (hasRedirectedToReceive.current) return;
    hasRedirectedToReceive.current = true;

    router.replace({
      pathname: "/receive",
      params: { tradeRequestId: trade.id },
    });
  }, [trade?.id, trade?.status, router]);

  const useCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showFeedbackModal({
          title: "Location denied",
          message: "Enable location access to use GPS.",
          variant: "warning",
        });
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const la = pos.coords.latitude;
      const ln = pos.coords.longitude;
      setMeetLat(la);
      setMeetLng(ln);

      const places = await Location.reverseGeocodeAsync({
        latitude: la,
        longitude: ln,
      });

      if (places.length > 0) {
        const p = places[0];
        const formatted = [p.name, p.subregion || p.district, p.city, p.region]
          .filter(Boolean)
          .join(", ");
        setMeetPlace(formatted || `${la.toFixed(3)}, ${ln.toFixed(3)}`);
      } else {
        setMeetPlace(`${la.toFixed(3)}, ${ln.toFixed(3)}`);
      }
    } catch (e) {
      console.error("useCurrentLocation error:", e);
      showFeedbackModal({
        title: "Location error",
        message:
          "Current location is unavailable. Please enable GPS or use Manual/Map.",
        variant: "warning",
      });
    }
  };

  const sendStatusNotification = useCallback(async ({
    toUserId,
    status,
    title,
    message,
    requestId,
    postId,
  }: {
    toUserId: string;
    status: string;
    title: string;
    message: string;
    requestId: string;
    postId?: string;
  }) => {
    await addDoc(collection(db, "notifications"), {
      userId: toUserId,
      type: "ITEM_UPDATE",
      transactionType,
      status,
      postId: postId || trade?.requestedPostId || null,
      tradeRequestId: requestId,
      title,
      message,
      isRead: false,
      createdAt: new Date(),
    });
  }, [trade?.requestedPostId, transactionType]);

  const autoCancelConflictingTransaction = useCallback(async ({
    request,
    reason,
  }: {
    request: TradeRequestDoc;
    reason: string;
  }) => {
    await updateDoc(doc(db, "tradeRequests", request.id), {
      status: "Cancelled",
      updatedAt: new Date(),
      cancellationReason: reason,
      cancelSource: "Auto Reconcile",
    });

    await sendStatusNotification({
      toUserId: request.requesterId,
      status: "Cancelled",
      title: "Request cancelled",
      message: reason,
      requestId: request.id,
      postId: request.requestedPostId,
    });
  }, [sendStatusNotification]);

  const getActiveRequestsForSameItem = async (
    requestedPostId: string,
    ownerId: string
  ): Promise<CompetingRequest[]> => {
    const q = query(
      collection(db, "tradeRequests"),
      where("requestedPostId", "==", requestedPostId),
      where("ownerId", "==", ownerId)
    );

    const snap = await getDocs(q);

    const rows = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }))
      .filter(
        (req: any) => req.status !== "Cancelled" && req.status !== "Completed"
      ) as CompetingRequest[];

    const loadPostPreview = async (postId?: string) => {
      if (!postId) return null;
      try {
        const snap = await getDoc(doc(db, "posts", postId));
        if (!snap.exists()) return null;
        return { id: snap.id, ...(snap.data() as any) } as PostDoc;
      } catch {
        return null;
      }
    };

    const rowsWithProfiles = await Promise.all(
      rows.map(async (req) => {
        const [requestedItemPreview, offeredItemPreview] = await Promise.all([
          loadPostPreview(req.requestedPostId),
          loadPostPreview(req.offeredPostId),
        ]);

        try {
          const userSnap = await getDoc(doc(db, "users", req.requesterId));
          if (userSnap.exists()) {
            const u = userSnap.data() as any;
            return {
              ...req,
              requestedItemPreview,
              offeredItemPreview,
              requesterProfile: {
                id: req.requesterId,
                displayName: u.displayName || u.name || u.username || "User",
                photoURL: u.photoURL || "",
                messengerUsername: u.messengerUsername || "",
                messengerLink: u.messengerLink || "",
              } as UserProfile,
            };
          }
        } catch (error) {
          console.log("requester profile load error:", error);
        }

        return {
          ...req,
          requestedItemPreview,
          offeredItemPreview,
          requesterProfile: null,
        };
      })
    );

    return rowsWithProfiles;
  };

  const getActiveRequestsForSameOfferedItem = async (
    offeredPostId: string,
    requesterId: string
  ): Promise<CompetingRequest[]> => {
    const q = query(
      collection(db, "tradeRequests"),
      where("offeredPostId", "==", offeredPostId),
      where("requesterId", "==", requesterId)
    );

    const snap = await getDocs(q);

    const rows = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }))
      .filter(
        (req: any) => req.status !== "Cancelled" && req.status !== "Completed"
      ) as CompetingRequest[];

    const loadPostPreview = async (postId?: string) => {
      if (!postId) return null;
      try {
        const postSnap = await getDoc(doc(db, "posts", postId));
        if (!postSnap.exists()) return null;
        return { id: postSnap.id, ...(postSnap.data() as any) } as PostDoc;
      } catch {
        return null;
      }
    };

    return Promise.all(
      rows.map(async (req) => ({
        ...req,
        requestedItemPreview: await loadPostPreview(req.requestedPostId),
        offeredItemPreview: await loadPostPreview(req.offeredPostId),
      }))
    );
  };

  const getConflictingRequestsForSelection = async (
    selectedRequest: CompetingRequest
  ): Promise<CompetingRequest[]> => {
    const ownerSideRequests = selectedRequest.requestedPostId
      ? await getActiveRequestsForSameItem(
          selectedRequest.requestedPostId,
          selectedRequest.ownerId
        )
      : [];

    const requesterSideRequests =
      selectedRequest.offeredPostId && selectedRequest.type === "SWAP"
        ? await getActiveRequestsForSameOfferedItem(
            selectedRequest.offeredPostId,
            selectedRequest.requesterId
          )
        : [];

    const merged = new Map<string, CompetingRequest>();
    [...ownerSideRequests, ...requesterSideRequests].forEach((req) => {
      merged.set(req.id, req);
    });

    return Array.from(merged.values());
  };

  const chooseSingleTransaction = async (selectedRequest: CompetingRequest) => {
    if (!trade || !selectedRequest.requestedPostId) return false;

    setChoosingId(selectedRequest.id);

    try {
      const activeRequests = await getConflictingRequestsForSelection(
        selectedRequest
      );

      const batch = writeBatch(db);

      activeRequests.forEach((req) => {
        const ref = doc(db, "tradeRequests", req.id);

        if (req.id === selectedRequest.id) {
          batch.update(ref, {
            status: "Arrange Meet Up",
            updatedAt: new Date(),
            arrangementStatus: "none",
            arrangementMethod: "meetup",
            arrangementEncoderId: selectedRequest.ownerId,
            arrangementVersion: 0,
            ownerArrangementDecision: "pending",
            requesterArrangementDecision: "pending",
            declinedBy: "",
            declineReason: "",
            lastActionBy: "",
            lastActionAt: null,
            arrangeConfirmedOwner: false,
            arrangeConfirmedRequester: false,
            arrangeOwnerPhotoUrl: null,
            arrangeRequesterPhotoUrl: null,
          });
        } else {
          const cancelledBecauseOfferedItemWasUsed =
            !!selectedRequest.offeredPostId &&
            req.offeredPostId === selectedRequest.offeredPostId &&
            req.requesterId === selectedRequest.requesterId;

          batch.update(ref, {
            status: "Cancelled",
            updatedAt: new Date(),
            cancellationReason: cancelledBecauseOfferedItemWasUsed
              ? "This request was cancelled because the offered item was already committed to another transaction."
              : "Another request was selected for this item.",
            cancelledBy: selectedRequest.ownerId,
            cancelledByName: ownerProfile?.displayName || "Owner",
            cancelSource: "Arrange Meet Up",
          });
        }
      });

      batch.update(doc(db, "posts", selectedRequest.requestedPostId), {
        status: "Locked",
        isLocked: true,
        lockedTradeRequestId: selectedRequest.id,
        isAvailable: false,
        updatedAt: new Date(),
      });

      if (selectedRequest.offeredPostId) {
        batch.update(doc(db, "posts", selectedRequest.offeredPostId), {
          status: "Locked",
          isLocked: true,
          lockedTradeRequestId: selectedRequest.id,
          isAvailable: false,
          updatedAt: new Date(),
        });
      }

      await batch.commit();

      for (const req of activeRequests) {
        if (req.id === selectedRequest.id) {
          await sendStatusNotification({
            toUserId: req.requesterId,
            status: "Arrange Meet Up",
            title: "Request accepted",
            message:
              "Your request was selected. You can now proceed to Arrange Meet Up.",
            requestId: req.id,
            postId: req.requestedPostId,
          });
        } else {
          const cancelledBecauseOfferedItemWasUsed =
            !!selectedRequest.offeredPostId &&
            req.offeredPostId === selectedRequest.offeredPostId &&
            req.requesterId === selectedRequest.requesterId;

          await sendStatusNotification({
            toUserId: req.requesterId,
            status: "Cancelled",
            title: "Request cancelled",
            message: cancelledBecauseOfferedItemWasUsed
              ? "This request was cancelled because the offered item was already committed to another transaction."
              : "Another request was selected for this item.",
            requestId: req.id,
            postId: req.requestedPostId,
          });
        }
      }

      if (selectedRequest.id !== trade.id) {
        showFeedbackModal({
          title: "Another request was chosen",
          message: "This item was locked to another transaction.",
          variant: "warning",
          onClose: () => router.replace("/notifications"),
        });
        return false;
      }

      setTrade((prev) =>
        prev
          ? {
              ...prev,
              status: "Arrange Meet Up",
              arrangementStatus: "none",
              arrangementMethod: "meetup",
              arrangementEncoderId: selectedRequest.ownerId,
              arrangementVersion: 0,
              ownerArrangementDecision: "pending",
              requesterArrangementDecision: "pending",
              declinedBy: "",
              declineReason: "",
              lastActionBy: "",
              lastActionAt: null,
              arrangeConfirmedOwner: false,
              arrangeConfirmedRequester: false,
              arrangeOwnerPhotoUrl: null,
              arrangeRequesterPhotoUrl: null,
            }
          : prev
      );

      setMainPost((prev) =>
        prev
          ? {
              ...prev,
              status: "Locked",
              isLocked: true,
              isAvailable: false,
              lockedTradeRequestId: selectedRequest.id,
            }
          : prev
      );

      setShowChooseModal(false);
      return true;
    } catch (error) {
      console.log("chooseSingleTransaction error:", error);
      showFeedbackModal({
        title: "Unable to continue",
        message: "Failed to update requests.",
        variant: "danger",
      });
      return false;
    } finally {
      setChoosingId(null);
    }
  };

  const ensureSingleSelectionBeforeArrange = async () => {
    if (!trade || !trade.requestedPostId) return true;

    if (!isOwner) {
      if (
        mainPost?.isLocked === true &&
        mainPost?.lockedTradeRequestId &&
        mainPost.lockedTradeRequestId !== trade.id
      ) {
        showFeedbackModal({
          title: "Item no longer available",
          message: "Another request was already selected for this item.",
          variant: "warning",
          onClose: () => router.replace("/notifications"),
        });
        return false;
      }
      return true;
    }

    const competing = await getActiveRequestsForSameItem(
      trade.requestedPostId,
      trade.ownerId
    );

    if (competing.length > 1) {
      setCompetingRequests(competing);
      setShowChooseModal(true);
      return false;
    }

    if (competing.length === 1 && mainPost?.lockedTradeRequestId !== trade.id) {
      return await chooseSingleTransaction(competing[0]);
    }

    return true;
  };

  const confirmCancel = (reason: string) => {
    showConfirmModal({
      title: "Confirm Cancellation",
      message: `Are you sure you want to cancel?\n\nReason: ${reason}`,
      confirmText: "Yes, Cancel",
      cancelText: "Keep Transaction",
      variant: "danger",
      onConfirm: () => executeCancel(reason),
    });
  };

  const executeCancel = async (reason: string) => {
    if (!trade || !currentUserId) return;

    try {
      setSaving(true);

      const refTrade = doc(db, "tradeRequests", trade.id);
      const postId = trade.requestedPostId;

      const currentUserSnap = await getDoc(doc(db, "users", currentUserId));
      const currentUserData = currentUserSnap.exists()
        ? (currentUserSnap.data() as any)
        : null;

      const cancelledByName =
        currentUserData?.username ||
        currentUserData?.displayName ||
        `${currentUserData?.firstName || ""} ${
          currentUserData?.lastName || ""
        }`.trim() ||
        currentUserData?.name ||
        "Unknown User";

      await updateDoc(refTrade, {
        status: "Cancelled",
        cancellationReason: reason,
        cancelledBy: currentUserId,
        cancelledByName,
        cancelSource: "Arrange Meet Up",
        updatedAt: new Date(),
      });

      if (postId) {
        const postRef = doc(db, "posts", postId);
        const postSnap = await getDoc(postRef);

        if (postSnap.exists()) {
          const postData = postSnap.data() as any;
          const lockedTradeRequestId = postData?.lockedTradeRequestId || null;
          const isLocked = postData?.isLocked === true;

          if (isLocked && lockedTradeRequestId === trade.id) {
            const activeReqSnap = await getDocs(
              query(
                collection(db, "tradeRequests"),
                where("requestedPostId", "==", postId),
                where("ownerId", "==", trade.ownerId)
              )
            );

            const remainingActive = activeReqSnap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as any),
              }))
              .filter(
                (req: any) =>
                  req.id !== trade.id &&
                  req.status !== "Cancelled" &&
                  req.status !== "Completed"
              );

            if (remainingActive.length === 0) {
              await updateDoc(postRef, {
                status: "Available",
                isLocked: false,
                isAvailable: true,
                lockedTradeRequestId: null,
                updatedAt: new Date(),
              });

              setMainPost((prev) =>
                prev
                  ? {
                      ...prev,
                      status: "Available",
                      isLocked: false,
                      isAvailable: true,
                      lockedTradeRequestId: null,
                    }
                  : prev
              );
            }
          }
        }
      }

      const otherId =
        currentUserId === trade.ownerId ? trade.requesterId : trade.ownerId;

      await addDoc(collection(db, "notifications"), {
        userId: otherId,
        type: "ITEM_UPDATE",
        transactionType,
        status: "Cancelled",
        postId: trade.requestedPostId,
        tradeRequestId: trade.id,
        title: "Transaction Cancelled",
        message: `The other user cancelled the transaction.\nReason: ${reason}`,
        isRead: false,
        createdAt: new Date(),
      });

      await logTradeHistory(trade.id, {
        type: "transaction_cancelled",
        title: "Transaction Cancelled",
        description: `${cancelledByName} cancelled the transaction.`,
        status: "Cancelled",
        actorId: currentUserId,
        actorLabel: cancelledByName,
        meta: {
          cancellationReason: reason,
        },
      });

      showFeedbackModal({
        title: "Transaction cancelled",
        message: "This transaction has been cancelled.",
        onClose: () => router.replace("/notifications"),
      });
    } catch (e) {
      console.log("Cancellation error:", e);
      showFeedbackModal({
        title: "Unable to cancel",
        message: "Could not cancel transaction.",
        variant: "danger",
      });
    } finally {
      setSaving(false);
      setSelectedCancelReason("");
      setOtherReasonText("");
      setShowCancelModal(false);
      setShowOtherModal(false);
    }
  };

  const handleCancelTransaction = () => {
    if (!trade || !currentUserId) return;
    setSelectedCancelReason("");
    setOtherReasonText("");
    setShowCancelModal(true);
  };

  const handleSelectCancelReason = (reason: string) => {
    setSelectedCancelReason(reason);

    if (reason === "Other") {
      setShowCancelModal(false);
      setShowOtherModal(true);
      return;
    }

    setShowCancelModal(false);
    confirmCancel(reason);
  };

  const handleSubmitOtherReason = () => {
    const trimmed = otherReasonText.trim();

    if (!trimmed) {
      showFeedbackModal({
        title: "Reason required",
        message: "Please enter your reason.",
        variant: "warning",
      });
      return;
    }

    setSelectedCancelReason("Other");
    setShowOtherModal(false);
    confirmCancel(trimmed);
  };

  const handleBackFromOther = () => {
    setShowOtherModal(false);
    setShowCancelModal(true);
  };

  const openReportMenu = () => {
    setReportTarget(null);
    setCustomReportReason("");
    setShowReportMenuModal(true);
  };

  const openReportReasons = (target: "transaction" | "user") => {
    setReportTarget(target);
    setShowReportMenuModal(false);
    setShowReportReasonModal(true);
  };

  const confirmReportSubmit = (finalReason: string) => {
    const label =
      reportTarget === "transaction" ? "this transaction" : "this user";

    showConfirmModal({
      title: "Submit Report",
      message: `Are you sure you want to report ${label}?`,
      confirmText: "Yes, Report",
      cancelText: "Go Back",
      variant: "danger",
      onConfirm: () => submitReport(finalReason),
    });
  };

  const submitReport = async (finalReason: string) => {
    if (!currentUserId || !trade || !otherProfile || !reportTarget) {
      showFeedbackModal({
        title: "Incomplete report",
        message: "Missing report details.",
        variant: "warning",
      });
      return;
    }

    try {
      setSaving(true);

      const reporterSnap = await getDoc(doc(db, "users", currentUserId));
      const reporterData = reporterSnap.exists()
        ? (reporterSnap.data() as any)
        : null;

      const reporterName = reporterData?.username || "Unknown";

      const reportRestrictionState = getReportRestrictionState(reporterData);

      if (reportRestrictionState.isRestricted) {
        showFeedbackModal({
          title: "Reporting restricted",
          message:
            [
              reportRestrictionState.reasonText
                ? `Reason: ${reportRestrictionState.reasonText}`
                : "",
              reportRestrictionState.endsAtText
                ? `Ends at: ${reportRestrictionState.endsAtText}`
                : "",
              reportRestrictionState.countdownText
                ? `Restriction ends in: ${reportRestrictionState.countdownText}`
                : "",
            ]
              .filter(Boolean)
              .join("\n") || "Your reporting access is currently restricted.",
          variant: "warning",
        });
        return;
      }

      const reportedName = otherProfile.username || "Unknown";
      const reportId = `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const reportDocument = {
        id: reportId,
        type: "USER" as const,
        postId: null,
        reporterId: currentUserId,
        reporterUid: currentUserId,
        reportedUserId: otherProfile.id,
        reporterName,
        reportedName,
        category: finalReason,
        details: finalReason,
        status: "pending" as const,
        createdAt: new Date(),
        sourceScreen: "home" as const,
      };
      const transactionReport = {
        ...reportDocument,
        reportType: reportTarget,
        tradeRequestId: trade.id,
      };
      const submittedReportTarget = reportTarget;

      try {
        await submitReportToReportsCollection({
          db,
          report: reportDocument,
        });
      } catch (error: any) {
        if (error?.code === "permission-denied") {
          const freshUserSnap = await getDoc(doc(db, "users", currentUserId));
          const freshRestrictionState = getReportRestrictionState(
            freshUserSnap.data() as any
          );

          if (freshRestrictionState.isRestricted) {
            showFeedbackModal({
              title: "Reporting restricted",
              message:
                [
                  freshRestrictionState.reasonText
                    ? `Reason: ${freshRestrictionState.reasonText}`
                    : "",
                  freshRestrictionState.endsAtText
                    ? `Ends at: ${freshRestrictionState.endsAtText}`
                    : "",
                  freshRestrictionState.countdownText
                    ? `Restriction ends in: ${freshRestrictionState.countdownText}`
                    : "",
                ]
                  .filter(Boolean)
                  .join("\n") || "Your reporting access is currently restricted.",
              variant: "warning",
            });
            return;
          }

          await saveTransactionReportToTrade({
            db,
            tradeId: trade.id,
            report: transactionReport,
          });
        } else {
          throw error;
        }
      }

      if (submittedReportTarget === "transaction") {
        await cancelTransactionAfterReport({
          db,
          tradeId: trade.id,
          report: transactionReport,
          cancelledBy: currentUserId,
          cancelledByName: reporterName,
        });
      }

      showFeedbackModal({
        title: "Report submitted",
        message:
          submittedReportTarget === "transaction"
            ? "Your report has been sent for review and this transaction was moved to cancelled."
            : "Your report has been sent for review.",
        onClose:
          submittedReportTarget === "transaction"
            ? () =>
                router.replace({
                  pathname: "/cancelledTransaction",
                  params: { tradeRequestId: trade.id },
                })
            : null,
      });
      setShowReportMenuModal(false);
      setShowReportReasonModal(false);
      setShowCustomReportModal(false);
      setReportTarget(null);
      setCustomReportReason("");
    } catch (error) {
      console.log("submitReport error:", error);
      showFeedbackModal({
        title: "Unable to submit",
        message: "Failed to submit report.",
        variant: "danger",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSelectReportReason = (reason: string) => {
    if (reason === OTHER_LABEL) {
      setShowReportReasonModal(false);
      setShowCustomReportModal(true);
      return;
    }

    confirmReportSubmit(reason);
  };

  const handleSubmitCustomReport = () => {
    const trimmed = customReportReason.trim();

    if (!trimmed) {
      showFeedbackModal({
        title: "Details required",
        message: "Please enter your report details.",
        variant: "warning",
      });
      return;
    }

    confirmReportSubmit(trimmed);
  };

  const validateMeetupFields = (): boolean => {
    if (!meetPlace.trim()) {
      showFeedbackModal({
        title: "Meet-up place required",
        message: "Please set meet up place.",
        variant: "warning",
      });
      return false;
    }
    if (!meetDate.trim()) {
      showFeedbackModal({
        title: "Date required",
        message: "Please select a date.",
        variant: "warning",
      });
      return false;
    }
    if (!meetTime.trim()) {
      showFeedbackModal({
        title: "Time required",
        message: "Please select a time.",
        variant: "warning",
      });
      return false;
    }
    if (!isValidMeetTimeWindow(meetTime)) {
      showFeedbackModal({
        title: "Invalid time",
        message: "Meet up must be between 8:00 AM and 6:00 PM.",
        variant: "warning",
      });
      return false;
    }
    if (
      (locationMode === "gps" || locationMode === "map") &&
      (meetLat == null || meetLng == null)
    ) {
      showFeedbackModal({
        title: "Location required",
        message: "Please pick a location.",
        variant: "warning",
      });
      return false;
    }
    return true;
  };

  const validateDeliveryFields = (): boolean => {
    if (!myDeliveryProvider) {
      showFeedbackModal({
        title: "Delivery method required",
        message: "Please choose your delivery service.",
        variant: "warning",
      });
      return false;
    }
    if (myDeliveryProvider === "Other" && !myCustomProviderName.trim()) {
      showFeedbackModal({
        title: "Provider name required",
        message: "Please type your delivery provider name.",
        variant: "warning",
      });
      return false;
    }
    if (!myDeliveryLink.trim()) {
      showFeedbackModal({
        title: "Delivery link required",
        message: "Please add your delivery booking or tracking link.",
        variant: "warning",
      });
      return false;
    }
    if (!isHttpsUrl(myDeliveryLink)) {
      showFeedbackModal({
        title: "Invalid delivery link",
        message: "Delivery link must start with https://",
        variant: "warning",
      });
      return false;
    }
    return true;
  };

  const handleSaveMeetDetails = async () => {
    if (!trade || !currentUserId) return;

    if (fulfillmentMethod === "delivery") {
      showFeedbackModal({
        title: "Use delivery details",
        message:
          "For delivery, each user should save their own provider and tracking details in the delivery section below.",
        variant: "warning",
      });
      return;
    }

    if (!canEditArrange) {
      showFeedbackModal({
        title: "Read only",
        message:
          trade.type === "GIVEAWAY"
            ? "For Give Away, only the sender can set the arrangement details."
            : "Only the assigned encoder can edit this arrangement right now.",
        variant: "warning",
      });
      return;
    }

    if (!validateMeetupFields()) return;

    let staleMessage = "";

    setSaving(true);
    try {
      const canProceed = await ensureSingleSelectionBeforeArrange();
      if (!canProceed) return;

      const refTrade = doc(db, "tradeRequests", trade.id);
      const encoderId =
        trade.type === "GIVEAWAY"
          ? trade.ownerId
          : selectedEncoderId || currentUserId;
      let nextTradeDoc: TradeRequestDoc | null = null;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) {
          throw new Error("ARRANGEMENT_NOT_FOUND");
        }

        const latest = buildTradeRequestDoc(snap.id, snap.data());
        const latestMethod = getArrangementMethodValue(latest);

        if ((latest.arrangementVersion || 0) > arrangementVersion) {
          staleMessage =
            latest.arrangementStatus === "pending" &&
            latestMethod !== fulfillmentMethod
              ? "Both users must select the same method"
              : "The arrangement was updated by the other user. Please review the latest proposal and try again.";
          throw new Error("ARRANGEMENT_STALE");
        }

        const hasPendingDeliveryProposal =
          latest.arrangementStatus === "pending" &&
          latestMethod === "delivery" &&
          (hasDeliveryDetails(latest.delivery?.owner) ||
            hasDeliveryDetails(latest.delivery?.requester) ||
            hasDeliveryDetails(latest.delivery?.shared));

        if (hasPendingDeliveryProposal) {
          staleMessage = "Both users must select the same method";
          throw new Error("METHOD_MISMATCH");
        }

        const nextVersion = (latest.arrangementVersion || 0) + 1;
        const nextDelivery: DeliveryState = {
          ...(latest.delivery || {}),
          shared: {
            provider: "",
            customProviderName: "",
            notes: "",
            bookingLink: "",
          },
        };

        const update: any = {
          arrangementVersion: nextVersion,
          arrangementStatus: "pending",
          arrangementMethod: fulfillmentMethod,
          arrangementEncoderId: encoderId,
          ownerArrangementDecision:
            latest.type === "GIVEAWAY" ? "agreed" : "pending",
          requesterArrangementDecision: "pending",
          declinedBy: "",
          declineReason: "",
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          fulfillmentMethod,
          meetUpdatedAt: new Date(),
          status: "Arrange Meet Up",
          delivery: nextDelivery,
          meetUpStatus: "pending",
          ownerConfirmed: latest.type === "GIVEAWAY",
          requesterConfirmed: false,
          receiverConfirmed: false,
          inputBy: getMeetUpInputBy({
            tradeType: latest.type,
            encoderId,
            ownerId: latest.ownerId,
          }),
          method: "meetup",
          location: meetPlace.trim(),
          dateTime: toMeetUpDateTimeString(meetDate.trim(), meetTime.trim()),
          notes: meetNotes.trim(),
          deliveryLink: "",
          acknowledgedByOwner: currentUserId === latest.ownerId,
          acknowledgedByRequester: currentUserId === latest.requesterId,
          lastAcknowledgedAction: "waiting_for_other_user",
          lastAcknowledgedAt: new Date(),
          arrangeConfirmedOwner: false,
          arrangeConfirmedRequester: false,
          arrangeOwnerPhotoUrl: null,
          arrangeRequesterPhotoUrl: null,
          meetPlace: meetPlace.trim(),
          meetDate: meetDate.trim(),
          meetTime: meetTime.trim(),
          meetNotes: meetNotes.trim(),
          meetLocationMode: locationMode,
          meetLat: meetLat,
          meetLng: meetLng,
        };

        transaction.update(refTrade, update);
        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }

      if (otherUserId) {
        await sendStatusNotification({
          toUserId: otherUserId,
          status: "Arrange Meet Up",
          title: "Waiting for other user",
          message:
            trade.type === "GIVEAWAY"
              ? "The sender updated the arrangement proposal. Please review it and accept or reject."
              : "A new meet-up proposal was saved. Please review it and agree or reject.",
          requestId: trade.id,
          postId: trade.requestedPostId,
        });
      }

      await logTradeHistory(trade.id, {
        type: "arrangement_saved",
        title: "Meet-Up Proposal Saved",
        description:
          "A meet-up proposal was saved for this transaction.",
        status: "Arrange Meet Up",
        actorId: currentUserId,
        actorLabel: currentUserId === trade.ownerId ? "Owner" : "Requester",
        meta: {
          encoderLabel:
            encoderId === trade.ownerId ? "Owner" : "Requester",
          inputBy: getMeetUpInputBy({
            tradeType: trade.type,
            encoderId,
            ownerId: trade.ownerId,
          }),
          method: "meetup",
          meetPlace: meetPlace.trim(),
          meetDate: meetDate.trim(),
          meetTime: meetTime.trim(),
          notes: meetNotes.trim(),
        },
      });

      showFeedbackModal({
        title: "Arrangement saved",
        message:
          trade.type === "GIVEAWAY"
            ? "Arrangement proposal saved. Please wait for the other user to review it."
            : "Arrangement proposal saved. Please wait for the other user to review it.",
      });
    } catch (e) {
      console.log("saveMeet error:", e);
      if (e instanceof Error && e.message === "ARRANGEMENT_STALE") {
        showFeedbackModal({
          title: "Unable to save",
          message:
            staleMessage ||
            "The arrangement was updated by the other user. Please review it before saving again.",
          variant: "warning",
        });
      } else if (e instanceof Error && e.message === "METHOD_MISMATCH") {
        showFeedbackModal({
          title: "Method mismatch",
          message: "Both users must select the same method",
          variant: "warning",
        });
      } else if (e instanceof Error && e.message === "ARRANGEMENT_NOT_FOUND") {
        showFeedbackModal({
          title: "Unable to save",
          message: "This transaction no longer exists.",
          variant: "warning",
        });
      } else {
        showFeedbackModal({
          title: "Save failed",
          message: staleMessage || "Could not save details.",
          variant: "danger",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDeliveryDetails = async () => {
    if (!trade || !currentUserId) return;

    if (deliveryAgreementStatus !== "agreed") {
      showFeedbackModal({
        title: "Delivery agreement required",
        message:
          "Both users must agree to use Delivery before entering delivery details.",
        variant: "warning",
      });
      return;
    }

    if (!canEditDeliveryDetails) {
      showFeedbackModal({
        title: "Read only",
        message:
          trade.type === "SWAP"
            ? "Your delivery details are already saved and locked. Please wait for the other user's response."
            : "Delivery details are already saved and locked while waiting for the other user's response.",
        variant: "warning",
      });
      return;
    }

    if (!validateDeliveryFields()) return;

    setSaving(true);
    try {
      const canProceed = await ensureSingleSelectionBeforeArrange();
      if (!canProceed) return;

      const refTrade = doc(db, "tradeRequests", trade.id);
      const resolvedProvider =
        myDeliveryProvider === "Other" ? "Other" : myDeliveryProvider;
      const currentDeliveryDetails: DeliveryInfo = {
        provider: resolvedProvider,
        customProviderName: myCustomProviderName.trim(),
        notes: myDeliveryNotes.trim(),
        bookingLink: myDeliveryLink.trim(),
      };

      let nextTradeDoc: TradeRequestDoc | null = null;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) throw new Error("ARRANGEMENT_NOT_FOUND");

        const latest = buildTradeRequestDoc(snap.id, snap.data());
        if (
          normalizeArrangementStatus(
            latest.deliveryAgreementStatus,
            getLegacyDeliveryAgreementStatus(latest)
          ) !== "agreed"
        ) {
          throw new Error("DELIVERY_AGREEMENT_REQUIRED");
        }

        const latestMethod = getArrangementMethodValue(latest);
        const hasPendingMeetupProposal =
          latest.arrangementStatus === "pending" &&
          latestMethod === "meetup" &&
          (!!latest.meetPlace || !!latest.meetDate || !!latest.meetTime);

        if (hasPendingMeetupProposal) {
          throw new Error("METHOD_MISMATCH");
        }

        const nextDelivery: DeliveryState =
          latest.type === "SWAP"
            ? {
                owner:
                  currentUserId === latest.ownerId
                    ? currentDeliveryDetails
                    : latest.delivery?.owner || {},
                requester:
                  currentUserId === latest.requesterId
                    ? currentDeliveryDetails
                    : latest.delivery?.requester || {},
                shared: {},
              }
            : {
                shared: currentDeliveryDetails,
                owner:
                  currentUserId === latest.ownerId
                    ? currentDeliveryDetails
                    : latest.delivery?.owner || {},
                requester:
                  currentUserId === latest.requesterId
                    ? currentDeliveryDetails
                    : latest.delivery?.requester || {},
              };

        const update: any = {
          arrangementVersion: (latest.arrangementVersion || 0) + 1,
          arrangementStatus: "pending",
          arrangementMethod: "delivery",
          fulfillmentMethod: "delivery",
          deliveryAgreementStatus: "agreed",
          arrangementEncoderId:
            latest.type === "GIVEAWAY"
              ? latest.ownerId
              : currentUserId,
          ownerArrangementDecision:
            latest.type === "GIVEAWAY" && currentUserId === latest.ownerId
              ? "agreed"
              : "pending",
          requesterArrangementDecision: "pending",
          declinedBy: "",
          declineReason: "",
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          meetUpdatedAt: new Date(),
          meetUpStatus: "pending",
          ownerConfirmed: latest.type === "GIVEAWAY" && currentUserId === latest.ownerId,
          requesterConfirmed: false,
          receiverConfirmed: false,
          inputBy: getMeetUpInputBy({
            tradeType: latest.type,
            encoderId:
              latest.type === "GIVEAWAY"
                ? latest.ownerId
                : currentUserId,
            ownerId: latest.ownerId,
          }),
          method: "delivery",
          location: "",
          dateTime: "",
          notes: "",
          deliveryLink:
            latest.type === "SWAP" ? "" : currentDeliveryDetails.bookingLink || "",
          acknowledgedByOwner: currentUserId === latest.ownerId,
          acknowledgedByRequester: currentUserId === latest.requesterId,
          lastAcknowledgedAction: "waiting_for_other_user",
          lastAcknowledgedAt: new Date(),
          delivery: nextDelivery,
          status: "Arrange Meet Up",
          meetPlace: "",
          meetDate: "",
          meetTime: "",
          meetNotes: "",
        };

        transaction.update(refTrade, update);
        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }

      if (otherUserId) {
        await sendStatusNotification({
          toUserId: otherUserId,
          status: "Arrange Meet Up",
          title: "Waiting for other user",
          message:
            trade.type === "GIVEAWAY"
              ? "The sender proposed delivery details. Please review them and choose agree or reject."
              : "The other user saved their delivery details. Save yours, then review and agree or reject.",
          requestId: trade.id,
          postId: trade.requestedPostId,
        });
      }

      await logTradeHistory(trade.id, {
        type: "arrangement_saved",
        title: "Delivery Proposal Saved",
        description:
          "Delivery details were saved for this transaction.",
        status: "Arrange Meet Up",
        actorId: currentUserId,
        actorLabel: currentUserId === trade.ownerId ? "Owner" : "Requester",
        meta: {
          encoderLabel:
            (trade.type === "GIVEAWAY" ? trade.ownerId : currentUserId) ===
            trade.ownerId
              ? "Owner"
              : "Requester",
          inputBy: getMeetUpInputBy({
            tradeType: trade.type,
            encoderId: trade.type === "GIVEAWAY" ? trade.ownerId : currentUserId,
            ownerId: trade.ownerId,
          }),
          method: "delivery",
          provider:
            currentDeliveryDetails.provider === "Other"
              ? currentDeliveryDetails.customProviderName || "Other"
              : currentDeliveryDetails.provider || "Not set",
          bookingLink: currentDeliveryDetails.bookingLink || "",
          notes: currentDeliveryDetails.notes || "",
        },
      });

      const allDeliveryDetailsSaved =
        trade.type === "SWAP"
          ? hasRequiredDeliveryDetails(
              currentUserId === trade.ownerId
                ? currentDeliveryDetails
                : ownerDelivery
            ) &&
            hasRequiredDeliveryDetails(
              currentUserId === trade.requesterId
                ? currentDeliveryDetails
                : requesterDelivery
            )
          : true;

      showFeedbackModal({
        title: "Delivery details saved",
        message:
          trade.type === "SWAP"
            ? allDeliveryDetailsSaved
              ? "Your delivery details are saved and locked. Both users can now review and agree when ready."
              : "Your delivery details are saved and locked. Please wait for the other user to save their own delivery tracking link."
            : "Delivery proposal saved. Please wait for the other user, then upload your proof photo when ready.",
      });
    } catch (error) {
      console.log("handleSaveDeliveryDetails error:", error);
      if (error instanceof Error && error.message === "METHOD_MISMATCH") {
        showFeedbackModal({
          title: "Method mismatch",
          message: "Both users must select the same method",
          variant: "warning",
        });
      } else if (
        error instanceof Error &&
        error.message === "DELIVERY_AGREEMENT_REQUIRED"
      ) {
        showFeedbackModal({
          title: "Delivery agreement required",
          message:
            "Both users must agree to use Delivery before entering delivery details.",
          variant: "warning",
        });
      } else if (error instanceof Error && error.message === "ARRANGEMENT_NOT_FOUND") {
        showFeedbackModal({
          title: "Save failed",
          message: "This transaction no longer exists.",
          variant: "warning",
        });
      } else {
        showFeedbackModal({
          title: "Save failed",
          message: "Could not save delivery details.",
          variant: "danger",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAgreeArrangement = async () => {
    if (!trade || !currentUserId) return;

    if (!hasSavedArrangementDetails) {
      showFeedbackModal({
        title:
          arrangementMethod === "delivery" && trade.type === "SWAP"
            ? "Delivery details incomplete"
            : "Save arrangement first",
        message:
          arrangementMethod === "delivery" && trade.type === "SWAP"
            ? "Both users must save their own delivery provider and tracking link before agreeing."
            : "Please wait for an arrangement proposal before agreeing.",
        variant: "warning",
      });
      return;
    }

    if (!canAgreeProposal) {
      showFeedbackModal({
        title: "Not ready",
        message: "You cannot agree to this proposal right now.",
        variant: "warning",
      });
      return;
    }

    if (isMeetUpArrangement && !yourMeetProofPhoto) {
      showFeedbackModal({
        title: "Upload proof first",
        message:
          "Please upload your proof photo before proceeding to Receive Item.",
        variant: "warning",
      });
      return;
    }

    if (isMeetUpArrangement && otherDecision === "agreed" && !otherMeetProofPhoto) {
      showFeedbackModal({
        title: "Waiting for other user's proof",
        message:
          "The other user still needs to upload a proof photo before this transaction can move to Receive Item.",
        variant: "warning",
      });
      return;
    }

    setSaving(true);
    try {
      const canProceed = await ensureSingleSelectionBeforeArrange();
      if (!canProceed) return;

      const refTrade = doc(db, "tradeRequests", trade.id);
      const requestedPostRef = trade.requestedPostId
        ? doc(db, "posts", trade.requestedPostId)
        : null;
      let nextTradeDoc: TradeRequestDoc | null = null;
      let bothAgreed = false;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) throw new Error("ARRANGEMENT_NOT_FOUND");

        const latest = buildTradeRequestDoc(snap.id, snap.data());
        if (latest.arrangementStatus !== "pending") {
          throw new Error("ARRANGEMENT_NOT_PENDING");
        }

        const ownerDecision =
          currentUserId === latest.ownerId
            ? "agreed"
            : normalizeArrangementDecision(latest.ownerArrangementDecision);
        const requesterDecision =
          currentUserId === latest.requesterId
            ? "agreed"
            : normalizeArrangementDecision(latest.requesterArrangementDecision);

        bothAgreed =
          ownerDecision === "agreed" && requesterDecision === "agreed";

        const isDeliveryArrangement =
          (latest.arrangementMethod || latest.method || "meetup") === "delivery";
        const latestOwnerProof =
          latest.ownerMeetPhotoUrl || latest.arrangeOwnerPhotoUrl || null;
        const latestRequesterProof =
          latest.requesterMeetPhotoUrl || latest.arrangeRequesterPhotoUrl || null;

        if (
          bothAgreed &&
          !isDeliveryArrangement &&
          (!latestOwnerProof || !latestRequesterProof)
        ) {
          throw new Error("MEETUP_PROOF_REQUIRED");
        }

        const update: any = {
          ownerArrangementDecision: ownerDecision,
          requesterArrangementDecision: requesterDecision,
          arrangementStatus: bothAgreed ? "agreed" : "pending",
          meetUpStatus: bothAgreed ? "agreed" : "pending",
          ownerConfirmed: ownerDecision === "agreed",
          requesterConfirmed: requesterDecision === "agreed",
          receiverConfirmed:
            latest.type === "GIVEAWAY" ? requesterDecision === "agreed" : false,
          acknowledgedByOwner: ownerDecision === "agreed",
          acknowledgedByRequester: requesterDecision === "agreed",
          lastAcknowledgedAction: bothAgreed
            ? "meetup_confirmed"
            : "waiting_for_other_user",
          lastAcknowledgedAt: new Date(),
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          meetUpdatedAt: new Date(),
          status: bothAgreed ? "Receive" : "Arrange Meet Up",
        };

        transaction.update(refTrade, update);

        if (bothAgreed && requestedPostRef) {
          transaction.update(requestedPostRef, {
            status: "Unavailable",
            isAvailable: false,
            updatedAt: new Date(),
          });
        }

        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }

      if (otherUserId) {
        await sendStatusNotification({
          toUserId: otherUserId,
          status: bothAgreed ? "Receive" : "Arrange Meet Up",
          title: bothAgreed ? "Meet-up confirmed" : "Other user confirmed",
          message: bothAgreed
            ? "Meet-up confirmed"
            : "Other user confirmed",
          requestId: trade.id,
          postId: trade.requestedPostId,
        });
      }

      await logTradeHistory(trade.id, {
        type: bothAgreed ? "arrangement_agreed" : "proposal_agreed",
        title: bothAgreed ? "Arrangement Agreed" : "Proposal Agreed",
        description: bothAgreed
          ? "Both users agreed on the arrangement details and the transaction moved to Receive."
          : "One user agreed to the current arrangement proposal. Waiting for the other user.",
        status: bothAgreed ? "Receive" : "Arrange Meet Up",
        actorId: currentUserId,
        actorLabel: currentUserId === trade.ownerId ? "Owner" : "Requester",
        meta: {
          decision: bothAgreed ? "Accepted by both users" : "Accepted by one user",
          method:
            getArrangementMethodValue(nextTradeDoc || trade) === "delivery"
              ? "delivery"
              : "meetup",
        },
      });

      if (bothAgreed) {
        hasRedirectedToReceive.current = true;
        showFeedbackModal({
          title: arrangementMethod === "delivery" ? "Delivery confirmed" : "Meet-up confirmed",
          message: "Both users agreed. You are being directed to Receive Item.",
          onClose: () =>
            router.replace({
              pathname: "/receive",
              params: { tradeRequestId: trade.id },
            }),
        });
        return;
      }

      showFeedbackModal({
        title: "Agreement saved",
        message:
          trade.type === "GIVEAWAY"
            ? "You confirmed the proposal. Please wait for the other user."
            : "You confirmed the proposal. Please wait for the other user.",
      });
    } catch (e) {
      console.log("agreeArrangement error:", e);
      if (e instanceof Error && e.message === "ARRANGEMENT_NOT_PENDING") {
        showFeedbackModal({
          title: "Proposal changed",
          message:
            "This arrangement is no longer pending. Please review the latest status.",
          variant: "warning",
        });
      } else if (e instanceof Error && e.message === "MEETUP_PROOF_REQUIRED") {
        showFeedbackModal({
          title: "Proof photo required",
          message:
            "Both users must upload proof photos before this transaction can move to Receive Item.",
          variant: "warning",
        });
      } else if (e instanceof Error && e.message === "ARRANGEMENT_NOT_FOUND") {
        showFeedbackModal({
          title: "Save failed",
          message: "This transaction no longer exists.",
          variant: "warning",
        });
      } else {
        showFeedbackModal({
          title: "Save failed",
          message: "Could not save your agreement.",
          variant: "danger",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmAgreeArrangement = () => {
    showConfirmModal({
      title: "Agree to Proposal",
      message:
        "Are you sure you want to agree to this meet-up or delivery proposal?",
      confirmText: "Agree",
      cancelText: "Not Yet",
      onConfirm: handleAgreeArrangement,
    });
  };

  const handleDeclineArrangement = async () => {
    if (!trade || !currentUserId) return;

    if (!canDeclineProposal) {
      showFeedbackModal({
        title: "Not ready",
        message: "You cannot decline this proposal right now.",
        variant: "warning",
      });
      return;
    }

    setSaving(true);
    try {
      const canProceed = await ensureSingleSelectionBeforeArrange();
      if (!canProceed) return;

      const refTrade = doc(db, "tradeRequests", trade.id);
      let nextTradeDoc: TradeRequestDoc | null = null;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(refTrade);
        if (!snap.exists()) throw new Error("ARRANGEMENT_NOT_FOUND");

        const latest = buildTradeRequestDoc(snap.id, snap.data());
        if (latest.arrangementStatus !== "pending") {
          throw new Error("ARRANGEMENT_NOT_PENDING");
        }

        const update: any = {
          arrangementStatus: "declined",
          ownerArrangementDecision: "pending",
          requesterArrangementDecision: "pending",
          meetUpStatus: "pending",
          ownerConfirmed: false,
          requesterConfirmed: false,
          receiverConfirmed: false,
          inputBy:
            latest.type === "GIVEAWAY"
              ? "owner"
              : getMeetUpInputBy({
                  tradeType: latest.type,
                  encoderId: latest.ownerId,
                  ownerId: latest.ownerId,
                }),
          method: null,
          location: "",
          dateTime: "",
          notes: "",
          deliveryLink: "",
          acknowledgedByOwner: currentUserId === latest.ownerId,
          acknowledgedByRequester: currentUserId === latest.requesterId,
          lastAcknowledgedAction: "meetup_rejected",
          lastAcknowledgedAt: new Date(),
          declinedBy: currentUserId,
          declineReason: "",
          lastActionBy: currentUserId,
          lastActionAt: new Date(),
          meetUpdatedAt: new Date(),
          status: "Arrange Meet Up",
          delivery: {},
          meetPlace: "",
          meetDate: "",
          meetTime: "",
          meetNotes: "",
          meetLat: null,
          meetLng: null,
          meetLocationMode: "manual",
          arrangeConfirmedOwner: false,
          arrangeConfirmedRequester: false,
          arrangeOwnerPhotoUrl: null,
          arrangeRequesterPhotoUrl: null,
          ownerMeetPhotoUrl: null,
          requesterMeetPhotoUrl: null,
        };

        transaction.update(refTrade, update);
        nextTradeDoc = buildTradeRequestDoc(snap.id, {
          ...snap.data(),
          ...update,
        });
      });

      if (nextTradeDoc) {
        setTrade(nextTradeDoc);
      }

      if (otherUserId) {
        await sendStatusNotification({
          toUserId: otherUserId,
          status: "Arrange Meet Up",
          title: "User rejected the meet-up",
          message: "User rejected the meet-up",
          requestId: trade.id,
          postId: trade.requestedPostId,
        });
      }

      await logTradeHistory(trade.id, {
        type: "arrangement_rejected",
        title: "Proposal Rejected",
        description:
          "The current arrangement proposal was rejected and reset.",
        status: "Arrange Meet Up",
        actorId: currentUserId,
        actorLabel: currentUserId === trade.ownerId ? "Owner" : "Requester",
        meta: {
          decision: "Declined",
          cancellationReason: "Meet-up details declined. Please arrange again.",
        },
      });

      showFeedbackModal({
        title: "Meet-up details declined",
        message: "Meet-up details declined. Please arrange again.",
      });
    } catch (e) {
      console.log("declineArrangement error:", e);
      if (e instanceof Error && e.message === "ARRANGEMENT_NOT_PENDING") {
        showFeedbackModal({
          title: "Proposal changed",
          message:
            "This arrangement is no longer pending. Please review the latest status.",
          variant: "warning",
        });
      } else if (e instanceof Error && e.message === "ARRANGEMENT_NOT_FOUND") {
        showFeedbackModal({
          title: "Save failed",
          message: "This transaction no longer exists.",
          variant: "warning",
        });
      } else {
        showFeedbackModal({
          title: "Save failed",
          message: "Could not decline the arrangement.",
          variant: "danger",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmRejectArrangement = () => {
    showConfirmModal({
      title: "Reject Proposal",
      message:
        "Are you sure you want to reject this meet-up proposal? This will clear the current details and create a new proposal step.",
      confirmText: "Reject",
      cancelText: "Keep Proposal",
      variant: "danger",
      onConfirm: handleDeclineArrangement,
    });
  };

  if (loading || !trade) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={Theme.primary} />
      </View>
    );
  }

  if (!isOwner && !isRequester) {
    return (
      <View style={styles.centerWrap}>
        <Text style={styles.emptyText}>You are not part of this transaction.</Text>
      </View>
    );
  }

  if (arrangementLocked) {
    return (
      <View style={styles.centerWrap}>
        <Ionicons name="lock-closed" size={28} color={Theme.red} />
        <Text style={styles.emptyTitle}>This item is no longer available</Text>
        <Text style={styles.emptyText}>
          Another request was already selected for this item.
        </Text>
        <TouchableOpacity
          style={[styles.primaryButton, { width: 220, marginTop: 18 }]}
          onPress={() => router.replace("/notifications")}
        >
          <Text style={styles.primaryButtonText}>Go to Notifications</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const getDecisionColor = (decision: ArrangementDecision) => {
    switch (decision) {
      case "agreed":
        return Theme.green;
      case "declined":
        return Theme.red;
      default:
        return Theme.orange;
    }
  };

  const getDecisionLabel = (decision: ArrangementDecision) => {
    switch (decision) {
      case "agreed":
        return "Agreed";
      case "declined":
        return "Declined";
      default:
        return "Pending";
    }
  };

  const arrangementStatusLabel =
    arrangementStatus === "agreed"
      ? "Agreed"
      : arrangementStatus === "declined"
      ? "Declined"
      : arrangementStatus === "pending"
      ? "Pending"
      : "Not started";

  const arrangementStatusMessage =
    trade.lastAcknowledgedAction === "delivery_option_declined"
      ? "Delivery option was declined. Please choose a method again."
      : trade.lastAcknowledgedAction === "meetup_rejected"
      ? "User rejected the meet-up"
      : isDeliveryMethodSelected && deliveryAgreementStatus === "pending"
      ? yourDeliveryAgreementDecision === "agreed"
        ? "You agreed to Delivery. Waiting for the other user."
        : "Both users must agree to use Delivery before entering delivery details."
      : isDeliveryMethodSelected && deliveryAgreementStatus === "agreed" && !hasSavedArrangementDetails
      ? trade.type === "SWAP"
        ? "Delivery approved. Each user must save their own delivery details."
        : "Delivery approved. The sender can now save the delivery details."
      : arrangementStatus === "agreed" || trade.meetUpStatus === "agreed"
      ? arrangementMethod === "delivery"
        ? "Delivery confirmed"
        : "Meet-up confirmed"
      : arrangementStatus === "declined"
      ? trade.declinedBy && trade.declinedBy !== currentUserId
        ? "The other user declined the arrangement. Please create a new proposal."
        : "This arrangement was declined. A new proposal can now be created."
      : arrangementStatus === "pending"
      ? arrangementMethod === "delivery"
        ? mySavedDeliveryComplete
          ? "Your delivery details are saved. Wait for the other user, then upload your proof photo when ready."
          : "Waiting for delivery details"
        : trade.type === "GIVEAWAY"
        ? isOwner
          ? "Waiting for other user"
          : "Review the sender's proposal, then agree or reject."
        : "Waiting for other user"
      : isDeliveryMethodSelected
      ? "Delivery method selected."
      : trade.type === "GIVEAWAY"
      ? isOwner
        ? "Set the arrangement details, then save the proposal for the receiver to review."
        : "Waiting for the sender to create an arrangement proposal."
      : "Create an arrangement proposal, then wait for both users to agree.";

  const currentUserEncoderLabel = isOwner
    ? ownerProfile?.displayName || "Me"
    : requesterProfile?.displayName || "Me";
  const otherUserEncoderLabel =
    otherProfile?.displayName || (isOwner ? "Requester" : "Owner");
  const currentUserEncoderShortLabel = shortenChipLabel(currentUserEncoderLabel, 9);
  const otherUserEncoderShortLabel = shortenChipLabel(otherUserEncoderLabel, 9);
  const encoderLabel =
    effectiveSelectedEncoderId === trade.ownerId
      ? ownerProfile?.displayName || "Owner"
      : effectiveSelectedEncoderId === trade.requesterId
      ? requesterProfile?.displayName || "Requester"
      : "Not assigned";

  const reportReasons =
    reportTarget === "user" ? REPORT_USER_REASONS : REPORT_TRANSACTION_REASONS;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[styles.pageHeader, { paddingTop: Math.max(insets.top, 16) + 4 }]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.pageBackButton}>
            <Ionicons name="arrow-back" size={24} color={Theme.text} />
          </TouchableOpacity>

          <Text style={styles.pageTitle}>Arrange Meet Up</Text>

          <TouchableOpacity onPress={openReportMenu} style={styles.moreButton}>
            <Ionicons name="ellipsis-vertical" size={22} color={Theme.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.topStatusRow}>
            <View style={styles.swapWrap}>
              <Ionicons
                name={trade.type === "GIVEAWAY" ? "gift-outline" : "swap-horizontal"}
                size={20}
                color={Theme.primary}
              />
              <Text style={styles.swapText}>{transactionType}</Text>
            </View>

            <View
              style={[
                styles.mainStatusPill,
                {
                  backgroundColor: `${getStatusColor(trade.status)}15`,
                  borderColor: `${getStatusColor(trade.status)}55`,
                },
              ]}
            >
              <Text
                style={[
                  styles.mainStatusText,
                  { color: getStatusColor(trade.status) },
                ]}
              >
                {trade.status || "Arrange Meet Up"}
              </Text>
            </View>
          </View>

          <Text style={styles.summaryText}>
            {arrangementStatusMessage}
          </Text>
        </View>

        <View style={styles.stepCard}>
          <View style={styles.stepIconWrap}>
            <Ionicons
              name={canEditArrange ? "create-outline" : "time-outline"}
              size={18}
              color={Theme.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>
              {isDeliveryMethodSelected && deliveryAgreementStatus === "pending"
                ? "Delivery is waiting for agreement"
                : isDeliveryMethodSelected && deliveryAgreementStatus === "agreed"
                ? "Delivery details are in progress"
                : canEditArrange
                ? "You can update the proposal"
                : arrangementStatus === "pending"
                ? "Proposal is waiting for review"
                : "Waiting for a proposal"}
            </Text>
            <Text style={styles.stepText}>
              {isDeliveryMethodSelected && deliveryAgreementStatus === "pending"
                ? "Both users must agree to use Delivery before any courier or tracking details can be entered."
                : isDeliveryMethodSelected && deliveryAgreementStatus === "agreed"
                ? trade.type === "SWAP"
                  ? "For swap delivery, both users must enter their own courier and HTTPS tracking link. After saving, your delivery details become locked while waiting for the other user's response."
                  : "The sender enters the delivery service, HTTPS tracking link, and notes. After saving, the proposal becomes locked while waiting for the other user's response."
                : canEditArrange
                ? trade.type === "GIVEAWAY"
                  ? "As the sender, you can set the arrangement details and re-send a proposal whenever needed."
                  : "Choose the method, fill in the details, assign the encoder, then save the proposal so both users can review it."
                : trade.type === "GIVEAWAY"
                ? "The sender controls this step. You can review the proposal and choose Agree or Reject."
                : "Only the assigned encoder can edit the active proposal. You can still review it and respond."}
            </Text>
          </View>
        </View>

        <ItemSection title="Requested item" item={mainPost} />
        <ItemSection
          title="Offered item"
          item={
            offerPost ||
            (trade?.type === "GIVEAWAY"
              ? {
                  id: "giveaway-placeholder",
                  itemTitle: "Giveaway (no offered item)",
                  description: "No item is required from the receiver.",
                  images: [],
                }
              : null)
          }
        />

        {otherProfile && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Other User Contact</Text>

            <TouchableOpacity
              style={styles.userRow}
              activeOpacity={0.85}
              onPress={openOtherUserProfile}
            >
              <Image
                source={{
                  uri:
                    otherProfile.photoURL ||
                    "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                }}
                style={styles.avatar}
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>
                  {otherProfile.displayName || "User"}
                </Text>

                <Text style={styles.usernameText}>
                  {otherProfile.messengerUsername
                    ? `Messenger: @${otherProfile.messengerUsername}`
                    : "Messenger: Not provided"}
                </Text>
                <Text style={styles.usernameText}>
                  Rating: {Number(otherProfile.finalRating ?? otherProfile.averageRating ?? 0).toFixed(1)} stars
                  {` (${Number(otherProfile.totalRatings || 0)} ratings)`}
                </Text>
              </View>
            </TouchableOpacity>

            {!!otherProfile.messengerUsername && (
              <TouchableOpacity
                style={styles.messengerButton}
                onPress={() =>
                  Linking.openURL(`https://m.me/${otherProfile.messengerUsername}`)
                }
              >
                <Ionicons
                  name="logo-facebook"
                  size={20}
                  color={Theme.messengerBlue}
                />
                <Text style={styles.messengerButtonText}>Chat on Messenger</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {hasSavedArrangementDetails && !canEditArrange ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Current Proposal</Text>

            <View style={styles.arrangementSummaryCard}>
              <Text style={styles.arrangementLabel}>
                Status:{" "}
                <Text style={styles.arrangementValue}>{arrangementStatusLabel}</Text>
              </Text>
              <Text style={styles.arrangementLabel}>
                Version:{" "}
                <Text style={styles.arrangementValue}>#{arrangementVersion}</Text>
              </Text>
              <Text style={styles.arrangementLabel}>
                Encoder:{" "}
                <Text style={styles.arrangementValue}>{encoderLabel}</Text>
              </Text>
              <Text style={styles.arrangementLabel}>
                Input by:{" "}
                <Text style={styles.arrangementValue}>
                  {trade.inputBy === "requester" ? "Requester" : "Owner"}
                </Text>
              </Text>
              <Text style={styles.arrangementLabel}>
                Method:{" "}
                <Text style={styles.arrangementValue}>
                  {arrangementMethod === "delivery" ? "Delivery" : "Meet Up"}
                </Text>
              </Text>

              {arrangementMethod === "meetup" ? (
                <>
                  <Text style={styles.arrangementLabel}>
                    Place:{" "}
                    <Text style={styles.arrangementValue}>
                      {trade.meetPlace || "Not set yet"}
                    </Text>
                  </Text>
                  <Text style={styles.arrangementLabel}>
                    Date:{" "}
                    <Text style={styles.arrangementValue}>
                      {trade.meetDate || "Not set yet"}
                    </Text>
                  </Text>
                  <Text style={styles.arrangementLabel}>
                    Time:{" "}
                    <Text style={styles.arrangementValue}>
                      {trade.meetTime || "Not set yet"}
                    </Text>
                  </Text>
                  {!!(trade.meetNotes || trade.notes)?.trim() && (
                    <Text style={styles.arrangementLabel}>
                      Notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.meetNotes || trade.notes}
                      </Text>
                    </Text>
                  )}
                </>
              ) : (
                <>
                  {isSwapDelivery ? (
                    <>
                      <Text style={styles.arrangementLabel}>
                        Owner service:{" "}
                        <Text style={styles.arrangementValue}>
                          {formatDeliveryProviderLabel(ownerDelivery)}
                        </Text>
                      </Text>
                      <Text style={styles.arrangementLabel}>
                        Owner link:{" "}
                        <Text style={styles.arrangementValue}>
                          {ownerDelivery?.bookingLink || "Not set yet"}
                        </Text>
                      </Text>
                      {!!ownerDelivery?.notes?.trim() && (
                        <Text style={styles.arrangementLabel}>
                          Owner notes:{" "}
                          <Text style={styles.arrangementValue}>
                            {ownerDelivery.notes}
                          </Text>
                        </Text>
                      )}

                      <Text style={[styles.arrangementLabel, { marginTop: 10 }]}>
                        Requester service:{" "}
                        <Text style={styles.arrangementValue}>
                          {formatDeliveryProviderLabel(requesterDelivery)}
                        </Text>
                      </Text>
                      <Text style={styles.arrangementLabel}>
                        Requester link:{" "}
                        <Text style={styles.arrangementValue}>
                          {requesterDelivery?.bookingLink || "Not set yet"}
                        </Text>
                      </Text>
                      {!!requesterDelivery?.notes?.trim() && (
                        <Text style={styles.arrangementLabel}>
                          Requester notes:{" "}
                          <Text style={styles.arrangementValue}>
                            {requesterDelivery.notes}
                          </Text>
                        </Text>
                      )}
                    </>
                  ) : (
                    <>
                      <Text style={styles.arrangementLabel}>
                        Delivery service:{" "}
                        <Text style={styles.arrangementValue}>
                          {formatDeliveryProviderLabel(sharedDelivery)}
                        </Text>
                      </Text>

                      <Text style={styles.arrangementLabel}>
                        Delivery link:{" "}
                        <Text style={styles.arrangementValue}>
                          {sharedDelivery?.bookingLink || "Not set yet"}
                        </Text>
                      </Text>
                      {!!sharedDelivery?.notes?.trim() && (
                        <Text style={styles.arrangementLabel}>
                          Notes:{" "}
                          <Text style={styles.arrangementValue}>
                            {sharedDelivery.notes}
                          </Text>
                        </Text>
                      )}
                    </>
                  )}
                </>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {hasSavedArrangementDetails ? "Update Proposal" : "Set Arrangement"}
            </Text>

            <View style={styles.methodRow}>
              <TouchableOpacity
                style={[
                  styles.methodChip,
                  fulfillmentMethod === "meetup" && styles.methodChipActive,
                  !canEditArrange && styles.disabledAction,
                ]}
                onPress={handleSelectMeetupMethod}
                disabled={!canEditArrange}
              >
                <Ionicons
                  name="people"
                  size={16}
                  color={fulfillmentMethod === "meetup" ? "#fff" : "#555"}
                />
                <Text
                  style={[
                    styles.methodChipText,
                    fulfillmentMethod === "meetup" && styles.methodChipTextActive,
                  ]}
                >
                  Meet Up
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.methodChip,
                  isDeliveryMethodSelected && styles.methodChipActive,
                  !canEditArrange && styles.disabledAction,
                ]}
                onPress={handleSelectDeliveryMethod}
                disabled={!canEditArrange}
              >
                <Ionicons
                  name="car"
                  size={16}
                  color={isDeliveryMethodSelected ? "#fff" : "#555"}
                />
                <Text
                  style={[
                    styles.methodChipText,
                    isDeliveryMethodSelected && styles.methodChipTextActive,
                  ]}
                >
                  Delivery
                </Text>
              </TouchableOpacity>
            </View>

            {fulfillmentMethod === "none" && !isDeliveryMethodSelected && (
              <Text style={styles.metaText}>
                Choose a method first. Meet Up keeps the existing arrangement flow, while Delivery requires both users to agree before any courier details can be entered.
              </Text>
            )}

            {fulfillmentMethod === "meetup" && (
              <Text style={styles.metaText}>
                {trade?.type === "GIVEAWAY"
                  ? isOwner
                    ? "As the sender, you set and update the proposal details."
                    : "The sender controls the proposal. You can respond once it is pending."
                  : canEditArrange
                  ? "Choose the method, fill the details, then save the proposal so both users can review it."
                  : "The other user already created this proposal. You can only agree or reject it right now."}
              </Text>
            )}

            {trade.type !== "GIVEAWAY" && hasSavedArrangementDetails && (
              <Text style={[styles.metaText, { marginTop: 14 }]}>
                Current proposal owner: {encoderLabel}
              </Text>
            )}

            {isDeliveryMethodSelected ? (
              <View style={{ marginTop: 14 }}>
                <View style={styles.arrangementSummaryCard}>
                  <Text style={styles.arrangementLabel}>Delivery Option Agreement</Text>
                  <Text style={[styles.arrangementValue, { marginTop: 6 }]}>
                    Both users must agree to use Delivery before entering delivery tracking details.
                  </Text>
                  <Text style={[styles.arrangementLabel, { marginTop: 12 }]}>
                    Status:{" "}
                    <Text style={styles.arrangementValue}>
                      {deliveryAgreementStatus === "agreed"
                        ? "Agreed"
                        : deliveryAgreementStatus === "pending"
                        ? "Pending"
                        : "Not started"}
                    </Text>
                  </Text>
                  <Text style={styles.arrangementLabel}>
                    Your decision:{" "}
                    <Text style={styles.arrangementValue}>
                      {getDecisionLabel(yourDeliveryAgreementDecision)}
                    </Text>
                  </Text>
                  <Text style={styles.arrangementLabel}>
                    Other user:{" "}
                    <Text style={styles.arrangementValue}>
                      {getDecisionLabel(otherDeliveryAgreementDecision)}
                    </Text>
                  </Text>

                  {deliveryAgreementStatus !== "agreed" && (
                    <View style={styles.deliveryAgreementActions}>
                      <TouchableOpacity
                        style={[
                          styles.secondaryPinkActionButton,
                          styles.deliveryAgreementButton,
                          yourDeliveryAgreementDecision === "agreed" &&
                            styles.disabledButton,
                        ]}
                        onPress={() => handleRespondToDeliveryAgreement("agreed")}
                        disabled={saving || yourDeliveryAgreementDecision === "agreed"}
                      >
                        <Text style={styles.secondaryPinkActionButtonText}>
                          {yourDeliveryAgreementDecision === "agreed"
                            ? "Agreed"
                            : "Agree"}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.secondaryOutlineButton,
                          styles.deliveryAgreementButton,
                          saving && styles.disabledButton,
                        ]}
                        onPress={() => handleRespondToDeliveryAgreement("declined")}
                        disabled={saving}
                      >
                        <Text style={styles.secondaryOutlineButtonText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            ) : fulfillmentMethod === "meetup" ? (
              <View style={{ marginTop: 14 }}>
                {trade.type !== "GIVEAWAY" && (
                  <>
                    <Text style={styles.inputLabel}>Who will input the arrangement details?</Text>
                    <Text style={styles.metaText}>
                      Only the selected user can edit the details. The other user can
                      review, agree, or decline.
                    </Text>

                    <View style={styles.encoderChoiceRow}>
                      <TouchableOpacity
                        style={[
                          styles.locationModeChip,
                          styles.encoderChoiceChip,
                          effectiveSelectedEncoderId === currentUserId &&
                            styles.locationModeChipActive,
                          !canChooseEncoder && styles.disabledAction,
                        ]}
                        onPress={() => canChooseEncoder && setSelectedEncoderId(currentUserId || "")}
                        disabled={!canChooseEncoder}
                      >
                        <Text
                          style={[
                            styles.locationModeText,
                            styles.encoderChoiceText,
                            effectiveSelectedEncoderId === currentUserId &&
                              styles.locationModeTextActive,
                          ]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          Me ({currentUserEncoderShortLabel})
                        </Text>
                      </TouchableOpacity>

                      {!!otherUserId && (
                        <TouchableOpacity
                          style={[
                            styles.locationModeChip,
                            styles.encoderChoiceChip,
                            effectiveSelectedEncoderId === otherUserId &&
                              styles.locationModeChipActive,
                            !canChooseEncoder && styles.disabledAction,
                          ]}
                          onPress={() => canChooseEncoder && setSelectedEncoderId(otherUserId)}
                          disabled={!canChooseEncoder}
                        >
                          <Text
                            style={[
                              styles.locationModeText,
                              styles.encoderChoiceText,
                              effectiveSelectedEncoderId === otherUserId &&
                                styles.locationModeTextActive,
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            Other user ({otherUserEncoderShortLabel})
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                )}

                <Text style={styles.inputLabel}>Location method</Text>

                <View style={styles.locationModeRow}>
                  {(["gps", "manual", "map"] as LocationMode[]).map((mode) => {
                    const label =
                      mode === "gps"
                        ? "Use current"
                        : mode === "manual"
                        ? "Manual"
                        : "Map";
                    const active = locationMode === mode;

                    return (
                      <TouchableOpacity
                        key={mode}
                        style={[
                          styles.locationModeChip,
                          active && styles.locationModeChipActive,
                          !canEditArrange && styles.disabledAction,
                        ]}
                        onPress={() => canEditArrange && setLocationMode(mode)}
                        disabled={!canEditArrange}
                      >
                        <Text
                          style={[
                            styles.locationModeText,
                            active && styles.locationModeTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {locationMode === "gps" && (
                  <View style={{ marginBottom: 10 }}>
                    <Text style={styles.metaText}>
                      Current place: {meetPlace || "Not set yet"}
                    </Text>

                    <TouchableOpacity
                      style={[
                        styles.secondaryPinkActionButton,
                        !canEditArrange && styles.disabledAction,
                        { marginTop: 8 },
                      ]}
                      onPress={useCurrentLocation}
                      disabled={!canEditArrange}
                    >
                      <Text style={styles.secondaryPinkActionButtonText}>
                        Use current
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {locationMode === "manual" && (
                  <View style={{ marginBottom: 10 }}>
                    <Text style={styles.inputLabel}>Place</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. SM North, coffee shop near main entrance"
                      value={meetPlace}
                      onChangeText={setMeetPlace}
                      editable={canEditArrange}
                    />
                  </View>
                )}

                {locationMode === "map" && (
                  <View style={{ marginBottom: 10 }}>
                    <Text style={styles.inputLabel}>Pick location on map</Text>

                    <View style={styles.mapWrapper}>
                      {Platform.OS !== "web" ? (
                        <MapView
                          style={{ flex: 1 }}
                          scrollEnabled
                          zoomEnabled
                          zoomTapEnabled
                          rotateEnabled
                          pitchEnabled
                          toolbarEnabled={false}
                          initialRegion={{
                            latitude: meetLat || 14.5995,
                            longitude: meetLng || 120.9842,
                            latitudeDelta: 0.01,
                            longitudeDelta: 0.01,
                          }}
                        >
                          <Marker
                            draggable={canEditArrange}
                            coordinate={{
                              latitude: meetLat || 14.5995,
                              longitude: meetLng || 120.9842,
                            }}
                            onDragEnd={async (e: any) => {
                              if (!canEditArrange) return;

                              const { latitude, longitude } =
                                e.nativeEvent.coordinate;

                              setMeetLat(latitude);
                              setMeetLng(longitude);

                              try {
                                const places = await Location.reverseGeocodeAsync({
                                  latitude,
                                  longitude,
                                });
                                if (places.length > 0) {
                                  const p = places[0];
                                  const formatted = [
                                    p.name,
                                    p.subregion || p.district,
                                    p.city,
                                    p.region,
                                  ]
                                    .filter(Boolean)
                                    .join(", ");
                                  setMeetPlace(
                                    formatted ||
                                      `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`
                                  );
                                } else {
                                  setMeetPlace(
                                    `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`
                                  );
                                }
                              } catch (err) {
                                console.error("Reverse geocode failed:", err);
                                setMeetPlace(
                                  `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`
                                );
                              }
                            }}
                          />
                        </MapView>
                      ) : (
                        <View style={styles.mapFallback}>
                          <Text style={{ color: "#888" }}>
                            Map not available on web
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.metaText}>
                      Selected: {meetPlace || "Move pin to choose a place"}
                    </Text>
                  </View>
                )}

                <View style={styles.dateTimeRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Date</Text>

                    <TouchableOpacity
                      style={[styles.inputButton, !canEditArrange && styles.disabledAction]}
                      onPress={() => canEditArrange && setShowDatePicker(true)}
                      disabled={!canEditArrange}
                    >
                      <View style={styles.inputButtonInner}>
                        <Ionicons name="calendar-outline" size={18} color="#777" />
                        <Text style={{ color: meetDate ? "#000" : "#aaa", marginLeft: 8 }}>
                          {meetDate || "Select a date"}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {showDatePicker && canEditArrange && (
                      <DateTimePicker
                        value={meetDate ? new Date(meetDate) : new Date()}
                        mode="date"
                        display="calendar"
                        onChange={(event, selected) => {
                          setShowDatePicker(false);
                          if (selected) {
                            const y = selected.getFullYear();
                            const m = String(selected.getMonth() + 1).padStart(2, "0");
                            const d = String(selected.getDate()).padStart(2, "0");
                            setMeetDate(`${y}-${m}-${d}`);
                          }
                        }}
                      />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Time (8:00 AM–6:00 PM)</Text>

                    <TouchableOpacity
                      style={[styles.inputButton, !canEditArrange && styles.disabledAction]}
                      onPress={() => canEditArrange && setShowTimePicker(true)}
                      disabled={!canEditArrange}
                    >
                      <View style={styles.inputButtonInner}>
                        <Ionicons name="time-outline" size={18} color="#777" />
                        <Text style={{ color: meetTime ? "#000" : "#aaa", marginLeft: 8 }}>
                          {meetTime || "Select time"}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {showTimePicker && canEditArrange && (
                      <DateTimePicker
                        value={new Date()}
                        mode="time"
                        display="spinner"
                        onChange={(event, selected) => {
                          setShowTimePicker(false);
                          if (selected) {
                            let hours = selected.getHours();
                            let minutes = selected.getMinutes();

                            if (hours < 8) hours = 8;
                            if (hours > 18) hours = 18;
                            if (hours === 18) minutes = 0;

                            const ampm = hours >= 12 ? "PM" : "AM";
                            const displayHours = hours % 12 || 12;
                            const minStr = String(minutes).padStart(2, "0");

                            setMeetTime(`${displayHours}:${minStr} ${ampm}`);
                          }
                        }}
                      />
                    )}
                  </View>
                </View>

                <Text style={[styles.inputLabel, { marginTop: 10 }]}>Notes</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder="Add landmark, safety reminder, or meetup instructions"
                  value={meetNotes}
                  onChangeText={setMeetNotes}
                  multiline
                  editable={canEditArrange}
                />
              </View>
            ) : null}

            {fulfillmentMethod === "meetup" && (
              <TouchableOpacity
                style={[
                  styles.secondaryPinkActionButton,
                  { marginTop: 14 },
                  !canEditArrange && styles.disabledButton,
                ]}
                onPress={handleSaveMeetDetails}
                disabled={saving || !canEditArrange}
              >
                <Text style={styles.secondaryPinkActionButtonText}>
                  {saving
                    ? "Saving..."
                    : canEditArrange
                    ? hasSavedArrangementDetails
                      ? "Save Proposal Update"
                      : "Save Proposal"
                    : trade.type === "GIVEAWAY"
                    ? "Sender controls this step"
                    : "Assigned encoder controls this step"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {isDeliveryMethodSelected && deliveryAgreementStatus === "agreed" && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Delivery Details</Text>
            <Text style={styles.metaText}>
              {trade.type === "SWAP"
                ? "For swap delivery, both users must save their own courier and HTTPS tracking link because both users will send an item. After saving, your details become non-editable while waiting for the other user's response."
                : "Add the courier and HTTPS delivery link before proceeding."}
            </Text>

            <View style={styles.confirmStatusRow}>
              <View style={styles.confirmBox}>
                <Text style={styles.confirmLabel}>
                  {trade.type === "SWAP" ? "Your delivery" : "Proposal details"}
                </Text>
                <Text
                  style={[
                    styles.confirmValue,
                    {
                      color: (trade.type === "SWAP"
                        ? mySavedDeliveryComplete
                        : hasSavedArrangementDetails)
                        ? Theme.green
                        : Theme.orange,
                    },
                  ]}
                >
                  {(trade.type === "SWAP"
                    ? mySavedDeliveryComplete
                    : hasSavedArrangementDetails)
                    ? "Saved"
                    : "Pending"}
                </Text>
              </View>

              <View style={styles.confirmBox}>
                <Text style={styles.confirmLabel}>
                  {trade.type === "SWAP" ? "Other user" : "Response"}
                </Text>
                <Text
                  style={[
                    styles.confirmValue,
                    {
                      color:
                        trade.type === "SWAP"
                          ? otherSavedDeliveryComplete
                            ? Theme.green
                            : Theme.orange
                          : otherDecision === "agreed"
                          ? Theme.green
                          : Theme.orange,
                    },
                  ]}
                >
                  {trade.type === "SWAP"
                    ? otherSavedDeliveryComplete
                      ? "Saved"
                      : "Pending"
                    : otherDecision === "agreed"
                    ? "Agreed"
                    : "Pending"}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 14 }}>
              <Text style={styles.inputLabel}>Delivery service</Text>

              {DELIVERY_APPS.map((a) => {
                const active = myDeliveryProvider === a.label;
                return (
                  <TouchableOpacity
                    key={`saved-${a.label}`}
                    style={[
                      styles.deliveryBtn,
                      active && styles.deliveryBtnActive,
                      !canEditDeliveryDetails && styles.disabledAction,
                    ]}
                    onPress={() =>
                      canEditDeliveryDetails && selectDeliveryProvider(a.label)
                    }
                    disabled={!canEditDeliveryDetails}
                  >
                    <Text
                      style={[
                        styles.deliveryBtnText,
                        active && styles.deliveryBtnTextActive,
                      ]}
                    >
                      {a.label}
                    </Text>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={active ? "#fff" : "#111"}
                    />
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={[
                  styles.deliveryBtn,
                  myDeliveryProvider === "Other" && styles.deliveryBtnActive,
                  !canEditDeliveryDetails && styles.disabledAction,
                ]}
                onPress={() => {
                  if (!canEditDeliveryDetails) return;
                  setMyDeliveryProvider("Other");
                  setMyDeliveryLink("");
                  setProviderWebsite("");
                }}
                disabled={!canEditDeliveryDetails}
              >
                <Text
                  style={[
                    styles.deliveryBtnText,
                    myDeliveryProvider === "Other" &&
                      styles.deliveryBtnTextActive,
                  ]}
                >
                  Other
                </Text>
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={myDeliveryProvider === "Other" ? "#fff" : "#111"}
                />
              </TouchableOpacity>

              {!!providerWebsite && myDeliveryProvider !== "Other" && (
                <TouchableOpacity
                  style={[styles.secondaryPinkActionButton, { marginBottom: 10 }]}
                  onPress={openProviderWebsite}
                >
                  <Text style={styles.secondaryPinkActionButtonText}>
                    Open {myDeliveryProvider} Website
                  </Text>
                </TouchableOpacity>
              )}

              {myDeliveryProvider === "Other" && (
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  placeholder="Type your delivery provider name"
                  value={myCustomProviderName}
                  onChangeText={setMyCustomProviderName}
                  editable={canEditDeliveryDetails}
                />
              )}

              <Text style={[styles.inputLabel, { marginTop: 10 }]}>
                Delivery Link *
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Paste your HTTPS booking / tracking link"
                value={myDeliveryLink}
                onChangeText={setMyDeliveryLink}
                editable={canEditDeliveryDetails}
                autoCapitalize="none"
              />

              <Text style={[styles.inputLabel, { marginTop: 10 }]}>
                Delivery notes
              </Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                placeholder="e.g. Rider will pick up at 3PM, call before arrival..."
                value={myDeliveryNotes}
                onChangeText={setMyDeliveryNotes}
                multiline
                editable={canEditDeliveryDetails}
              />

              <TouchableOpacity
                style={[
                  styles.secondaryPinkActionButton,
                  { marginTop: 14 },
                  (!canEditDeliveryDetails || saving) && styles.disabledButton,
                ]}
                onPress={handleSaveDeliveryDetails}
                disabled={saving || !canEditDeliveryDetails}
              >
                <Text style={styles.secondaryPinkActionButtonText}>
                  {saving
                    ? "Saving..."
                    : trade.type === "SWAP"
                    ? "Save My Delivery Details"
                    : "Save Delivery Proposal"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Proof Photos</Text>
          <Text style={styles.metaText}>
            Upload a clear photo of your item so both users can review that the
            item is legit before the exchange.
          </Text>

          <View style={[styles.photoRow, { marginTop: 14, alignItems: "flex-start" }]}>
            <View style={styles.proofColumn}>
              <Text style={styles.inputLabel}>Owner proof</Text>
              {trade.ownerMeetPhotoUrl || trade.arrangeOwnerPhotoUrl ? (
                <Image
                  source={{
                    uri: trade.ownerMeetPhotoUrl || trade.arrangeOwnerPhotoUrl || "",
                  }}
                  style={styles.meetPhoto}
                />
              ) : (
                <View style={styles.meetPhotoPlaceholder}>
                  <Ionicons name="image-outline" size={22} color="#999" />
                  <Text style={styles.photoPlaceholderText}>No photo yet</Text>
                </View>
              )}
            </View>

            <View style={styles.proofColumn}>
              <Text style={styles.inputLabel}>Requester proof</Text>
              {trade.requesterMeetPhotoUrl || trade.arrangeRequesterPhotoUrl ? (
                <Image
                  source={{
                    uri:
                      trade.requesterMeetPhotoUrl ||
                      trade.arrangeRequesterPhotoUrl ||
                      "",
                  }}
                  style={styles.meetPhoto}
                />
              ) : (
                <View style={styles.meetPhotoPlaceholder}>
                  <Ionicons name="image-outline" size={22} color="#999" />
                  <Text style={styles.photoPlaceholderText}>No photo yet</Text>
                </View>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.secondaryPinkActionButton,
              { marginTop: 14 },
              (uploadingProof || !canUploadProofPhoto) && styles.disabledButton,
            ]}
            onPress={handleUploadMeetProofPhoto}
            disabled={uploadingProof}
          >
            <Text style={styles.secondaryPinkActionButtonText}>
              {uploadingProof
                ? "Uploading..."
                : canUploadProofPhoto
                ? "Upload My Proof Photo"
                : "Save Details Before Upload"}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Arrangement Status</Text>

          <View style={styles.confirmStatusRow}>
            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>Proposal</Text>
              <Text
                style={[
                  styles.confirmValue,
                  {
                    color:
                      arrangementStatus === "agreed"
                        ? Theme.green
                        : arrangementStatus === "declined"
                        ? Theme.red
                        : Theme.orange,
                  },
                ]}
              >
                {arrangementStatusLabel}
              </Text>
            </View>

            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>Encoder</Text>
              <Text style={[styles.confirmValue, { color: Theme.primary }]}>
                {encoderLabel}
              </Text>
            </View>
          </View>

          <View style={[styles.confirmStatusRow, { marginTop: 12 }]}>
            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>You</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: getDecisionColor(yourDecision) },
                ]}
              >
                {getDecisionLabel(yourDecision)}
              </Text>
            </View>

            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>Other user</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: getDecisionColor(otherDecision) },
                ]}
              >
                {getDecisionLabel(otherDecision)}
              </Text>
            </View>
          </View>

          <Text style={styles.metaText}>{arrangementStatusMessage}</Text>
        </View>

        <View style={styles.actionArea}>
          {canRespondToProposal && (
            <>
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  (!canAgreeProposal || saving) && styles.disabledButton,
                ]}
                onPress={confirmAgreeArrangement}
                disabled={saving || !canAgreeProposal}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? "Saving..." : "Agree"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.secondaryPinkActionButton, saving && styles.disabledButton]}
                onPress={confirmRejectArrangement}
                disabled={saving || !canDeclineProposal}
              >
                <Text style={styles.secondaryPinkActionButtonText}>Reject</Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={[styles.cancelButton, saving && styles.disabledButton]}
            onPress={handleCancelTransaction}
            disabled={saving}
          >
            <Text style={styles.cancelButtonText}>Cancel Transaction</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={confirmModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.feedbackIconWrap,
                confirmModal.variant === "danger"
                  ? styles.feedbackIconWrapDanger
                  : styles.feedbackIconWrapPrimary,
              ]}
            >
              <Ionicons
                name={
                  confirmModal.variant === "danger"
                    ? "alert-circle"
                    : "help-circle"
                }
                size={24}
                color="#fff"
              />
            </View>

            <Text style={styles.feedbackTitle}>{confirmModal.title}</Text>
            <Text style={styles.feedbackMessage}>{confirmModal.message}</Text>

            <View style={styles.confirmModalActions}>
              <TouchableOpacity
                style={styles.confirmModalSecondaryButton}
                onPress={closeConfirmModal}
              >
                <Text style={styles.confirmModalSecondaryButtonText}>
                  {confirmModal.cancelText}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmModalPrimaryButton,
                  confirmModal.variant === "danger" &&
                    styles.confirmModalDangerButton,
                ]}
                onPress={handleConfirmModalAction}
              >
                <Text style={styles.confirmModalPrimaryButtonText}>
                  {confirmModal.confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={feedbackModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeFeedbackModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.feedbackIconWrap,
                feedbackModal.variant === "danger"
                  ? styles.feedbackIconWrapDanger
                  : feedbackModal.variant === "warning"
                  ? styles.feedbackIconWrapWarning
                  : styles.feedbackIconWrapPrimary,
              ]}
            >
              <Ionicons
                name={
                  feedbackModal.variant === "danger"
                    ? "alert-circle"
                    : feedbackModal.variant === "warning"
                    ? "information-circle"
                    : "checkmark-circle"
                }
                size={24}
                color="#fff"
              />
            </View>

            <Text style={styles.feedbackTitle}>{feedbackModal.title}</Text>
            <Text style={styles.feedbackMessage}>{feedbackModal.message}</Text>

            <TouchableOpacity
              style={[
                styles.feedbackActionButton,
                feedbackModal.variant === "danger"
                  ? styles.feedbackActionButtonDanger
                  : feedbackModal.variant === "warning"
                  ? styles.feedbackActionButtonWarning
                  : styles.feedbackActionButtonPrimary,
              ]}
              onPress={closeFeedbackModal}
            >
              <Text style={styles.feedbackActionButtonText}>
                {feedbackModal.buttonText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showProofPhotoSourceModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowProofPhotoSourceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.headerIconButton} />
              <Text style={styles.modalTitleCentered}>Proof Photo</Text>
              <TouchableOpacity
                onPress={() => setShowProofPhotoSourceModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Choose how you want to add your item proof photo.
            </Text>

            <TouchableOpacity
              style={styles.proofSourceOptionCard}
              onPress={handleTakeProofPhoto}
              activeOpacity={0.85}
              disabled={uploadingProof}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="camera-outline" size={22} color={Theme.primary} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Camera</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Take a live proof photo now.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.proofSourceOptionCard}
              onPress={handleChooseProofPhotoFromGallery}
              activeOpacity={0.85}
              disabled={uploadingProof}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="images-outline" size={22} color={Theme.primary} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Gallery</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Choose an existing photo from your gallery.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => setShowProofPhotoSourceModal(false)}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showChooseModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!choosingId) setShowChooseModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Multiple Requests</Text>
            <Text style={styles.modalSubtitle}>
              You have multiple requests for this item. Please choose only one
              transaction to continue.
            </Text>

            <ScrollView
              style={{ maxHeight: 320 }}
              contentContainerStyle={{ paddingBottom: 6 }}
              showsVerticalScrollIndicator={false}
            >
              {competingRequests.map((req) => (
                <TouchableOpacity
                  key={req.id}
                  style={styles.choiceCard}
                  disabled={!!choosingId}
                  onPress={() => chooseSingleTransaction(req)}
                >
                  {req.requesterProfile?.photoURL ? (
                    <Image
                      source={{ uri: req.requesterProfile.photoURL }}
                      style={styles.choiceAvatar}
                    />
                  ) : (
                    <View style={styles.choiceAvatarPlaceholder}>
                      <Ionicons name="person" size={18} color="#777" />
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <Text style={styles.choiceName}>
                      {req.requesterProfile?.displayName || "User"}
                    </Text>
                    <Text style={styles.choiceMeta}>
                      {req.status || "To Confirm"}
                    </Text>

                    <View style={styles.choiceItemBlock}>
                      <Text style={styles.choiceItemLabel}>Requested Item</Text>
                      <View style={styles.choiceItemRow}>
                        {req.requestedItemPreview?.images?.[0] ? (
                          <Image
                            source={{ uri: req.requestedItemPreview.images[0] }}
                            style={styles.choiceItemThumb}
                          />
                        ) : (
                          <View style={styles.choiceItemThumbPlaceholder}>
                            <Ionicons name="image-outline" size={16} color="#999" />
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.choiceItemTitle}>
                            {req.requestedItemPreview?.itemTitle ||
                              req.requestedItemPreview?.clothingType ||
                              "Item"}
                          </Text>
                          <Text style={styles.choiceItemMeta}>
                            Size: {req.requestedItemPreview?.size || "-"} · Condition:{" "}
                            {req.requestedItemPreview?.condition || "-"}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {req.type === "SWAP" && (
                      <View style={styles.choiceItemBlock}>
                        <Text style={styles.choiceItemLabel}>Offered Item</Text>
                        <View style={styles.choiceItemRow}>
                          {req.offeredItemPreview?.images?.[0] ? (
                            <Image
                              source={{ uri: req.offeredItemPreview.images[0] }}
                              style={styles.choiceItemThumb}
                            />
                          ) : (
                            <View style={styles.choiceItemThumbPlaceholder}>
                              <Ionicons name="swap-horizontal" size={16} color="#999" />
                            </View>
                          )}
                          <View style={{ flex: 1 }}>
                            <Text style={styles.choiceItemTitle}>
                              {req.offeredItemPreview?.itemTitle ||
                                req.offeredItemPreview?.clothingType ||
                                "Swap item"}
                            </Text>
                            <Text style={styles.choiceItemMeta}>
                              Size: {req.offeredItemPreview?.size || "-"} · Condition:{" "}
                              {req.offeredItemPreview?.condition || "-"}
                            </Text>
                          </View>
                        </View>
                      </View>
                    )}
                  </View>

                  {choosingId === req.id ? (
                    <ActivityIndicator size="small" color={Theme.primary} />
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color="#999" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => {
                if (!choosingId) setShowChooseModal(false);
              }}
              disabled={!!choosingId}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCancelModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={() => setShowCancelModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={Theme.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Cancel Transaction</Text>

              <TouchableOpacity
                onPress={() => setShowCancelModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Why are you cancelling this transaction?
            </Text>

            <View style={styles.reasonList}>
              {CANCEL_REASONS.map((reason) => {
                const isSelected = selectedCancelReason === reason;

                return (
                  <TouchableOpacity
                    key={reason}
                    style={[
                      styles.reasonButton,
                      isSelected && styles.reasonButtonSelected,
                    ]}
                    onPress={() => handleSelectCancelReason(reason)}
                  >
                    <Text
                      style={[
                        styles.reasonButtonText,
                        isSelected && styles.reasonButtonTextSelected,
                      ]}
                    >
                      {reason}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => setShowCancelModal(false)}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showOtherModal}
        transparent
        animationType="fade"
        onRequestClose={handleBackFromOther}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={handleBackFromOther}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={Theme.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Other Reason</Text>

              <TouchableOpacity
                onPress={() => {
                  setShowOtherModal(false);
                  setOtherReasonText("");
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Please enter your reason for cancelling.
            </Text>

            <TextInput
              placeholder="Type your reason here..."
              value={otherReasonText}
              onChangeText={setOtherReasonText}
              style={styles.input}
              multiline
            />

            <View style={styles.otherModalActions}>
              <TouchableOpacity
                style={styles.secondaryActionButton}
                onPress={handleBackFromOther}
              >
                <Text style={styles.secondaryActionButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={handleSubmitOtherReason}
              >
                <Text style={styles.primaryActionButtonText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.metaText, { marginTop: 12 }]}>
            Once both users confirm the arrangement, the transaction moves to the receive stage.
          </Text>
        </View>
      </Modal>

      <Modal
        visible={showReportMenuModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReportMenuModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.headerIconButton} />
              <Text style={styles.modalTitleCentered}>Report</Text>
              <TouchableOpacity
                onPress={() => setShowReportMenuModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Choose what you want to report. Your report will be sent to the admin for review.
            </Text>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => openReportReasons("transaction")}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="document-text-outline" size={22} color={Theme.primary} />
              </View>

              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report Transaction</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Report issues with this swap or giveaway transaction.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => openReportReasons("user")}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="person-circle-outline" size={22} color={Theme.primary} />
              </View>

              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report User</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Report unsafe behavior, harassment, scams, or suspicious activity.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => setShowReportMenuModal(false)}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showReportReasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowReportReasonModal(false);
          setShowReportMenuModal(true);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowReportReasonModal(false);
                  setShowReportMenuModal(true);
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={Theme.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>
                {reportTarget === "user" ? "Report User" : "Report Transaction"}
              </Text>

              <TouchableOpacity
                onPress={() => {
                  setShowReportReasonModal(false);
                  setReportTarget(null);
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Select the reason that best describes the issue.
            </Text>

            <ScrollView
              style={styles.reportReasonScroll}
              contentContainerStyle={styles.reportReasonScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {reportReasons.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={styles.reportReasonCard}
                  onPress={() => handleSelectReportReason(reason)}
                  activeOpacity={0.85}
                >
                  <View style={styles.reportReasonLeft}>
                    
                    <Text style={styles.reportReasonText}>{reason}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={Theme.muted} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => {
                setShowReportReasonModal(false);
                setShowReportMenuModal(true);
              }}
            >
              <Text style={styles.secondaryModalButtonText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCustomReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowCustomReportModal(false);
          setShowReportReasonModal(true);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowCustomReportModal(false);
                  setShowReportReasonModal(true);
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={Theme.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Custom Reason</Text>

              <TouchableOpacity
                onPress={() => {
                  setShowCustomReportModal(false);
                  setCustomReportReason("");
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={customReportReason}
              onChangeText={setCustomReportReason}
              placeholder="Type your report details..."
              style={[styles.input, styles.multilineInput, styles.reportInput]}
              multiline
            />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.secondaryInlineButton}
                onPress={() => {
                  setShowCustomReportModal(false);
                  setShowReportReasonModal(true);
                }}
              >
                <Text style={styles.secondaryInlineButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.primaryInlineButton}
                onPress={handleSubmitCustomReport}
              >
                <Text style={styles.primaryInlineButtonText}>
                  {saving ? "Submitting..." : "Submit Report"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bg,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 14,
    paddingBottom: 42,
  },
  centerWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Theme.bg,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    marginTop: 10,
    fontWeight: "800",
    color: Theme.text,
    fontSize: 16,
    textAlign: "center",
  },
  emptyText: {
    marginTop: 6,
    color: Theme.subtext,
    textAlign: "center",
    fontSize: 14,
  },

  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
    marginTop: 8,
  },
  pageBackButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Theme.border,
  },
  pageTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
    marginLeft: 10,
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Theme.border,
    marginLeft: 8,
  },

  card: {
    backgroundColor: Theme.card,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },

  topStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  swapWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  swapText: {
    marginLeft: 8,
    fontSize: 17,
    fontWeight: "800",
    color: Theme.primary,
  },
  mainStatusPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  mainStatusText: {
    fontSize: 13,
    fontWeight: "800",
  },
  summaryText: {
    marginTop: 12,
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 14,
  },
  metaText: {
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
  },

  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  itemImage: {
    width: 82,
    height: 82,
    borderRadius: 14,
    backgroundColor: "#EEE",
    marginRight: 14,
  },
  placeholderImage: {
    width: 82,
    height: 82,
    borderRadius: 14,
    backgroundColor: "#EEE",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  itemName: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 6,
  },
  itemMeta: {
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
    marginBottom: 2,
  },
  seeMoreText: {
    marginTop: 6,
    fontSize: 12,
    color: Theme.primary,
    fontWeight: "700",
  },
  extraText: {
    fontSize: 12,
    color: Theme.subtext,
    marginTop: 4,
    lineHeight: 17,
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#EEE",
    marginRight: 14,
  },
  userName: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 4,
  },
  usernameText: {
    fontSize: 12.5,
    color: Theme.subtext,
  },

  messengerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#B9D6FF",
    backgroundColor: "#EAF3FF",
    borderRadius: 14,
    paddingVertical: 14,
  },
  messengerButtonText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "800",
    color: Theme.messengerBlue,
  },

  arrangementSummaryCard: {
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
  },
  arrangementLabel: {
    fontSize: 12.5,
    color: Theme.subtext,
    marginBottom: 6,
    lineHeight: 18,
  },
  arrangementValue: {
    color: Theme.text,
    fontWeight: "700",
  },

  stepCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  stepIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDE7F0",
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 3,
  },
  stepText: {
    fontSize: 12,
    color: Theme.subtext,
    lineHeight: 17,
  },
  disclaimerCard: {
    marginTop: 14,
    marginBottom: 2,
    backgroundColor: "#FFF0F6",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  disclaimerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  disclaimerTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
  },
  disclaimerText: {
    marginTop: 4,
    color: Theme.subtext,
    fontSize: 12.5,
    lineHeight: 18,
  },

  methodRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
    marginBottom: 10,
  },
  methodChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  methodChipActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  methodChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#555",
  },
  methodChipTextActive: {
    color: "#fff",
  },

  deliveryBtn: {
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  deliveryBtnActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  deliveryBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.text,
  },
  deliveryBtnTextActive: {
    color: "#fff",
  },

  inputLabel: {
    fontSize: 12,
    color: Theme.text,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    backgroundColor: "#fff",
    color: Theme.text,
  },
  multilineInput: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  inputButton: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: "#fff",
  },
  inputButtonInner: {
    flexDirection: "row",
    alignItems: "center",
  },

  locationModeRow: {
    flexDirection: "row",
    columnGap: 6,
    marginBottom: 10,
  },
  encoderChoiceRow: {
    flexDirection: "row",
    columnGap: 6,
    marginBottom: 10,
  },
  locationModeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
  },
  encoderChoiceChip: {
    flex: 1,
    minWidth: 0,
  },
  locationModeChipActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  locationModeText: {
    fontSize: 12,
    color: "#555",
  },
  encoderChoiceText: {
    flexShrink: 1,
    textAlign: "center",
  },
  locationModeTextActive: {
    color: "#fff",
    fontWeight: "700",
  },

  mapWrapper: {
    height: 220,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Theme.border,
    marginBottom: 8,
  },
  mapFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f4f6",
  },

  dateTimeRow: {
    flexDirection: "row",
    marginTop: 8,
    columnGap: 8,
  },

  confirmStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  confirmBox: {
    flex: 1,
    backgroundColor: "#FFF2F7",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  confirmLabel: {
    fontSize: 12,
    color: Theme.text,
    marginBottom: 6,
  },
  confirmValue: {
    fontSize: 16,
    fontWeight: "800",
  },

  photoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  proofColumn: {
    flex: 1,
  },
  meetPhoto: {
    width: "100%",
    height: 130,
    borderRadius: 14,
  },
  meetPhotoPlaceholder: {
    width: "100%",
    height: 130,
    borderRadius: 14,
    backgroundColor: "#eee",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
  },
  photoPlaceholderText: {
    fontSize: 10,
    color: "#777",
    marginTop: 4,
    textAlign: "center",
  },

  actionArea: {
    gap: 10,
  },
  primaryButton: {
    backgroundColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "800",
  },

  secondaryPinkActionButton: {
    backgroundColor: "#FFF2F7",
    borderWidth: 1.5,
    borderColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  secondaryPinkActionButtonText: {
    color: Theme.primary,
    fontSize: 15,
    fontWeight: "800",
  },
  secondaryOutlineButton: {
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  secondaryOutlineButtonText: {
    color: Theme.primary,
    fontSize: 15,
    fontWeight: "800",
  },
  deliveryAgreementActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  deliveryAgreementButton: {
    flex: 1,
  },

  cancelButton: {
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: Theme.red,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  cancelButtonText: {
    color: Theme.red,
    fontSize: 15,
    fontWeight: "800",
  },

  disabledButton: {
    opacity: 0.6,
  },
  disabledAction: {
    opacity: 0.5,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 13,
    color: Theme.subtext,
    lineHeight: 19,
    marginBottom: 14,
  },
  feedbackIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  feedbackIconWrapPrimary: {
    backgroundColor: Theme.primary,
  },
  feedbackIconWrapWarning: {
    backgroundColor: Theme.orange,
  },
  feedbackIconWrapDanger: {
    backgroundColor: Theme.red,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
    textAlign: "center",
  },
  feedbackMessage: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: Theme.subtext,
    textAlign: "center",
  },
  feedbackActionButton: {
    marginTop: 18,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  feedbackActionButtonPrimary: {
    backgroundColor: Theme.primary,
  },
  feedbackActionButtonWarning: {
    backgroundColor: Theme.orange,
  },
  feedbackActionButtonDanger: {
    backgroundColor: Theme.red,
  },
  feedbackActionButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
  },

  choiceCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  choiceAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
    backgroundColor: "#eee",
  },
  choiceAvatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
    backgroundColor: "#eee",
    alignItems: "center",
    justifyContent: "center",
  },
  choiceName: {
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 2,
  },
  choiceMeta: {
    fontSize: 12,
    color: Theme.subtext,
  },
  choiceItemBlock: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  choiceItemLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: Theme.primary,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  choiceItemRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  choiceItemThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 10,
    backgroundColor: "#EEE",
  },
  choiceItemThumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 10,
    backgroundColor: "#F4F4F4",
    alignItems: "center",
    justifyContent: "center",
  },
  choiceItemTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: Theme.text,
  },
  choiceItemMeta: {
    fontSize: 11,
    color: Theme.subtext,
    marginTop: 2,
  },

  secondaryModalButton: {
    borderWidth: 1.5,
    borderColor: "#eee",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  secondaryModalButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },

  reportIntroText: {
    fontSize: 13,
    color: Theme.subtext,
    lineHeight: 19,
    marginBottom: 14,
  },
  proofSourceOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  reportOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  reportOptionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDE7F0",
    marginRight: 12,
  },
  reportOptionTextWrap: {
    flex: 1,
  },
  reportOptionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
  },
  reportOptionSubtitle: {
    fontSize: 12,
    color: Theme.subtext,
    lineHeight: 17,
    marginTop: 3,
  },
  reportReasonScroll: {
    maxHeight: 320,
    marginBottom: 14,
  },
  reportReasonScrollContent: {
    paddingBottom: 4,
  },
  reportReasonLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  reportReasonCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: Theme.border,
    marginBottom: 10,
  },
  reportReasonDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDE7F0",
    marginRight: 10,
  },
  reportReasonText: {
    flex: 1,
    fontSize: 14,
    color: Theme.text,
    fontWeight: "700",
  },
  reportInput: {
    backgroundColor: "#FFF8FB",
    minHeight: 130,
  },

  reasonList: {
    gap: 10,
    marginBottom: 14,
  },
  reasonButton: {
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#FFF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  reasonButtonSelected: {
    borderColor: Theme.primary,
    backgroundColor: "#FFF2F7",
  },
  reasonButtonText: {
    fontSize: 14,
    color: Theme.text,
    fontWeight: "600",
  },
  reasonButtonTextSelected: {
    color: Theme.primary,
    fontWeight: "800",
  },

  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },
  secondaryInlineButton: {
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    backgroundColor: "#FFF",
  },
  secondaryInlineButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },
  primaryInlineButton: {
    backgroundColor: Theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  primaryInlineButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "700",
  },
  confirmModalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  confirmModalSecondaryButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  confirmModalSecondaryButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },
  confirmModalPrimaryButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: Theme.primary,
  },
  confirmModalDangerButton: {
    backgroundColor: Theme.red,
  },
  confirmModalPrimaryButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "800",
  },

  otherModalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },
  secondaryActionButton: {
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    backgroundColor: "#FFF",
  },
  secondaryActionButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },
  primaryActionButton: {
    backgroundColor: Theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  primaryActionButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
