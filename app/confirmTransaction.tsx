// app/confirmTransaction.tsx

import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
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
import {
  getReportRestrictionState,
  isTradeBlockedByItemState,
  syncItemAvailability,
} from "../src/utils/transactionRules";
import { addTradeHistoryEntry } from "../src/utils/transactionHistory";
import {
  cancelTransactionAfterReport,
  saveTransactionReportToTrade,
} from "../src/utils/transactionReports";
import { loadUserProfileWithRating } from "../src/utils/userProfile";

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

type TradeRequestDoc = {
  id: string;
  ownerId: string;
  requesterId: string;
  type: string;
  status: string;
  requestedPostId: string;
  offeredPostId?: string;
  meetConfirmedOwner?: boolean;
  meetConfirmedRequester?: boolean;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancelSource?: string;
  createdAt?: any;
  updatedAt?: any;
};

type PostDoc = {
  id: string;
  itemDescription?: string;
  itemTitle?: string;
  clothingType?: string;
  otherClothingType?: string;
  size?: string;
  customSize?: string;
  genderFit?: string;
  sizeDescription?: string;
  condition?: string;
  customCondition?: string;
  defectNotes?: string;
  extraDetails?: string;
  description?: string;
  images?: string[];
  status?: string;
  isLocked?: boolean;
  lockedTradeRequestId?: string | null;
};

type UserProfile = {
  id: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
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
  type: string;
  status: string;
  requestedPostId: string;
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

const getStatusColor = (status: string) => {
  switch (status) {
    case "To Confirm":
      return Theme.blue;
    case "Arrange Meet Up":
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

const getBestItemTitle = (item: PostDoc | null) => {
  if (!item) return "Item";
  return (
    item.itemTitle ||
    item.description ||
    item.clothingType ||
    item.otherClothingType ||
    "Item"
  );
};

const getBestDescription = (item: PostDoc | null) => {
  if (!item) return "";
  return item.description || item.itemDescription || "";
};

const getBestSize = (item: PostDoc | null) => {
  if (!item) return "-";
  return item.size || item.customSize || "-";
};

const getBestCondition = (item: PostDoc | null) => {
  if (!item) return "-";
  if (item.condition === "Other") return item.customCondition || "Other";
  return item.condition || item.customCondition || "-";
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
  const itemSize = getBestSize(item);
  const itemCondition = getBestCondition(item);

  const hasMoreDetails =
    !!item?.clothingType ||
    !!item?.genderFit ||
    !!item?.sizeDescription ||
    !!item?.defectNotes ||
    !!item?.extraDetails ||
    (!!itemCondition && itemCondition !== "-");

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
          <Text style={styles.itemMeta}>Size: {itemSize}</Text>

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
                  {!!itemCondition && itemCondition !== "-" && (
                    <Text style={styles.extraText}>Condition: {itemCondition}</Text>
                  )}
                  {!!item?.genderFit && (
                    <Text style={styles.extraText}>Fit: {item.genderFit}</Text>
                  )}
                  {!!item?.sizeDescription &&
                    item.sizeDescription.trim() !== "" && (
                      <Text style={styles.extraText}>
                        Measurements: {item.sizeDescription}
                      </Text>
                    )}
                  {!!item?.defectNotes &&
                    item.defectNotes.trim() !== "" &&
                    item.defectNotes !== "N/A" && (
                      <Text style={styles.extraText}>
                        Defects: {item.defectNotes}
                      </Text>
                    )}
                  {!!item?.extraDetails && item.extraDetails.trim() !== "" && (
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

export default function ConfirmTransactionScreen() {
  const { tradeRequestId } = useLocalSearchParams<{ tradeRequestId?: string }>();
  const router = useRouter();
  const currentUserId = getAuth().currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [trade, setTrade] = useState<TradeRequestDoc | null>(null);
  const [mainPost, setMainPost] = useState<PostDoc | null>(null);
  const [offerPost, setOfferPost] = useState<PostDoc | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<UserProfile | null>(null);
  const [requesterProfile, setRequesterProfile] = useState<UserProfile | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showChooseModal, setShowChooseModal] = useState(false);
  const [competingRequests, setCompetingRequests] = useState<CompetingRequest[]>([]);
  const [choosingId, setChoosingId] = useState<string | null>(null);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showOtherModal, setShowOtherModal] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState("");
  const [otherReasonText, setOtherReasonText] = useState("");

  const [showReportMenuModal, setShowReportMenuModal] = useState(false);
  const [showReportReasonModal, setShowReportReasonModal] = useState(false);
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<"transaction" | "user" | null>(null);
  const [customReportReason, setCustomReportReason] = useState("");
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

  const isOwner = !!trade && currentUserId === trade.ownerId;
  const isRequester = !!trade && currentUserId === trade.requesterId;

  const otherProfile: UserProfile | null = isOwner
    ? requesterProfile
    : isRequester
    ? ownerProfile
    : null;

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

  useEffect(() => {
    const load = async () => {
      if (!tradeRequestId) {
        setLoading(false);
        return;
      }

      try {
        const tradeRef = doc(db, "tradeRequests", tradeRequestId);
        const tradeSnap = await getDoc(tradeRef);

        if (!tradeSnap.exists()) {
          showFeedbackModal({
            title: "Transaction not found",
            message: "This transaction no longer exists.",
            variant: "warning",
            onClose: () => router.replace("/notifications"),
          });
          setLoading(false);
          return;
        }

        const data = tradeSnap.data() as any;
        const loadedTrade: TradeRequestDoc = {
          id: tradeSnap.id,
          ownerId: data.ownerId,
          requesterId: data.requesterId,
          type: data.type || "",
          status: data.status || "To Confirm",
          requestedPostId: data.requestedPostId,
          offeredPostId: data.offeredPostId || "",
          meetConfirmedOwner:
            typeof data.meetConfirmedOwner === "boolean"
              ? data.meetConfirmedOwner
              : false,
          meetConfirmedRequester:
            typeof data.meetConfirmedRequester === "boolean"
              ? data.meetConfirmedRequester
              : true,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };

        setTrade(loadedTrade);

        if (loadedTrade.requestedPostId) {
          const requestedSnap = await getDoc(
            doc(db, "posts", loadedTrade.requestedPostId)
          );
          if (requestedSnap.exists()) {
            const requestedState = await syncItemAvailability(
              loadedTrade.requestedPostId
            );
            const requestedData = {
              id: requestedSnap.id,
              ...(requestedSnap.data() as any),
              status: requestedState.postStatus,
              isLocked: requestedState.postIsLocked,
              lockedTradeRequestId: requestedState.postLockedTradeRequestId,
            } as PostDoc;

            if (
              isTradeBlockedByItemState({
                tradeId: loadedTrade.id,
                rawStatus: loadedTrade.status,
                requestedPost: requestedData,
              })
            ) {
              await autoCancelConflictingTransaction({
                request: loadedTrade,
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

        if (loadedTrade.offeredPostId) {
          const offeredSnap = await getDoc(
            doc(db, "posts", loadedTrade.offeredPostId)
          );
          if (offeredSnap.exists()) {
            const offeredState = await syncItemAvailability(
              loadedTrade.offeredPostId
            );
            const offeredData = {
              id: offeredSnap.id,
              ...(offeredSnap.data() as any),
              status: offeredState.postStatus,
              isLocked: offeredState.postIsLocked,
              lockedTradeRequestId: offeredState.postLockedTradeRequestId,
            } as PostDoc;

            if (
              isTradeBlockedByItemState({
                tradeId: loadedTrade.id,
                rawStatus: loadedTrade.status,
                offeredPost: offeredData,
              })
            ) {
              await autoCancelConflictingTransaction({
                request: loadedTrade,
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

        const [loadedOwnerProfile, loadedRequesterProfile] = await Promise.all([
          loadUserProfileWithRating({
            db,
            userId: loadedTrade.ownerId,
            fallbackName: "Owner",
          }),
          loadUserProfileWithRating({
            db,
            userId: loadedTrade.requesterId,
            fallbackName: "Requester",
          }),
        ]);

        setOwnerProfile(loadedOwnerProfile);
        setRequesterProfile(loadedRequesterProfile);
      } catch (error) {
        console.log("confirmTransaction load error:", error);
        showFeedbackModal({
          title: "Unable to load",
          message: "Failed to load transaction.",
          variant: "danger",
        });
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router, showFeedbackModal, tradeRequestId]);

  const itemYouWant = useMemo(() => {
    if (!trade) return null;
    if (trade.type === "SWAP") return isOwner ? offerPost : mainPost;
    return mainPost;
  }, [trade, isOwner, mainPost, offerPost]);

  const itemYouOffer = useMemo(() => {
    if (!trade) return null;
    if (trade.type === "SWAP") return isOwner ? mainPost : offerPost;
    return offerPost;
  }, [trade, isOwner, mainPost, offerPost]);

  const ownerAccepted = trade?.meetConfirmedOwner === true;
  const requesterAccepted = trade?.meetConfirmedRequester === true;

  const youAccepted = isOwner ? ownerAccepted : requesterAccepted;
  const otherAccepted = isOwner ? requesterAccepted : ownerAccepted;

  const handleOpenMessenger = async () => {
    const link = otherProfile?.messengerLink?.trim();

    if (!link) {
      showFeedbackModal({
        title: "Messenger unavailable",
        message: "This user has no messenger link yet.",
        variant: "warning",
      });
      return;
    }

    const supported = await Linking.canOpenURL(link);
    if (!supported) {
      showFeedbackModal({
        title: "Cannot open link",
        message: "This messenger link cannot be opened.",
        variant: "warning",
      });
      return;
    }

    await Linking.openURL(link);
  };

  const openOtherUserProfile = () => {
    if (!otherProfile?.id || !trade?.id) return;

    router.push({
      pathname: "/otherUserProfile",
      params: {
        userId: otherProfile.id,
        returnTo: "confirmTransaction",
        tradeRequestId: trade.id,
      },
    } as any);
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
    postId: string;
  }) => {
    await addDoc(collection(db, "notifications"), {
      userId: toUserId,
      type: "ITEM_UPDATE",
      transactionType: formatTransactionLabel(trade?.type),
      status,
      postId,
      tradeRequestId: requestId,
      title,
      message,
      isRead: false,
      createdAt: new Date(),
    });
  }, [trade?.type]);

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
                displayName:
                  u.displayName ||
                  `${u.firstName || ""} ${u.lastName || ""}`.trim() ||
                  u.name ||
                  u.username ||
                  "User",
                firstName: u.firstName || "",
                lastName: u.lastName || "",
                username: u.username || "",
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
    const ownerSideRequests = await getActiveRequestsForSameItem(
      selectedRequest.requestedPostId,
      selectedRequest.ownerId
    );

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
    if (!trade) return;

    setChoosingId(selectedRequest.id);
    setSaving(true);

    try {
      const activeRequests = await getConflictingRequestsForSelection(
        selectedRequest
      );

      const selectedRequestedPostRef = doc(
        db,
        "posts",
        selectedRequest.requestedPostId
      );
      const selectedRequestedPostSnap = await getDoc(selectedRequestedPostRef);

      if (!selectedRequestedPostSnap.exists()) {
        showFeedbackModal({
          title: "Item not found",
          message: "The requested item no longer exists.",
          variant: "warning",
        });
        return;
      }

      const selectedRequestedPostData = {
        id: selectedRequestedPostSnap.id,
        ...(selectedRequestedPostSnap.data() as any),
      } as PostDoc;

      if (
        isTradeBlockedByItemState({
          tradeId: selectedRequest.id,
          rawStatus: selectedRequest.status,
          requestedPost: selectedRequestedPostData,
        })
      ) {
        showFeedbackModal({
          title: "Transaction no longer available",
          message: "This item is already committed to another transaction.",
          variant: "warning",
        });
        return;
      }

      let selectedOfferedPostExists = false;

      if (selectedRequest.type === "SWAP" && selectedRequest.offeredPostId) {
        const selectedOfferedPostRef = doc(db, "posts", selectedRequest.offeredPostId);
        const selectedOfferedPostSnap = await getDoc(selectedOfferedPostRef);

        if (!selectedOfferedPostSnap.exists()) {
          showFeedbackModal({
            title: "Offered item not found",
            message: "The offered item no longer exists.",
            variant: "warning",
          });
          return;
        }

        const selectedOfferedPostData = {
          id: selectedOfferedPostSnap.id,
          ...(selectedOfferedPostSnap.data() as any),
        } as PostDoc;

        if (
          isTradeBlockedByItemState({
            tradeId: selectedRequest.id,
            rawStatus: selectedRequest.status,
            offeredPost: selectedOfferedPostData,
          })
        ) {
          showFeedbackModal({
            title: "Transaction no longer available",
            message: "The offered item is already committed to another transaction.",
            variant: "warning",
          });
          return;
        }

        selectedOfferedPostExists = true;
      }

      const batch = writeBatch(db);
      const selectedRequestIds = new Set(activeRequests.map((req) => req.id));
      selectedRequestIds.add(selectedRequest.id);

      Array.from(selectedRequestIds).forEach((requestId) => {
        const req =
          activeRequests.find((item) => item.id === requestId) || selectedRequest;
        const ref = doc(db, "tradeRequests", requestId);

        if (requestId === selectedRequest.id) {
          batch.update(ref, {
            meetConfirmedOwner: true,
            meetConfirmedRequester: true,
            meetUpStatus: "pending",
            ownerConfirmed: false,
            requesterConfirmed: false,
            acknowledgedByOwner: true,
            acknowledgedByRequester: false,
            lastAcknowledgedAction: "transaction_agreed",
            lastAcknowledgedAt: new Date(),
            status: "Arrange Meet Up",
            updatedAt: new Date(),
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
            cancelledByName:
              ownerProfile?.username || ownerProfile?.displayName || "Owner",
            cancelSource: "To Confirm",
          });
        }
      });

      batch.update(selectedRequestedPostRef, {
        status: "Unavailable",
        isLocked: true,
        lockedTradeRequestId: selectedRequest.id,
        updatedAt: new Date(),
      });

      if (selectedRequest.offeredPostId && selectedOfferedPostExists) {
        batch.update(doc(db, "posts", selectedRequest.offeredPostId), {
          status: "Locked",
          isLocked: true,
          lockedTradeRequestId: selectedRequest.id,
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

      if (!activeRequests.some((req) => req.id === selectedRequest.id)) {
        await sendStatusNotification({
          toUserId: selectedRequest.requesterId,
          status: "Arrange Meet Up",
          title: "Request accepted",
          message:
            "Your request was selected. You can now proceed to Arrange Meet Up.",
          requestId: selectedRequest.id,
          postId: selectedRequest.requestedPostId,
        });
      }

      await logTradeHistory(selectedRequest.id, {
        type: "transaction_confirmed",
        title: "Transaction Confirmed",
        description:
          "The owner confirmed this request and moved the transaction to Arrange Meet Up.",
        status: "Arrange Meet Up",
        actorId: selectedRequest.ownerId,
        actorLabel:
          ownerProfile?.displayName || ownerProfile?.username || "Owner",
      });

      for (const req of activeRequests) {
        if (req.id === selectedRequest.id) continue;

        const cancelledBecauseOfferedItemWasUsed =
          !!selectedRequest.offeredPostId &&
          req.offeredPostId === selectedRequest.offeredPostId &&
          req.requesterId === selectedRequest.requesterId;

        await logTradeHistory(req.id, {
          type: "transaction_cancelled",
          title: "Transaction Cancelled",
          description: cancelledBecauseOfferedItemWasUsed
            ? "This request was cancelled because the offered item was already committed to another transaction."
            : "This request was cancelled because another request was selected for the same item.",
          status: "Cancelled",
          actorId: selectedRequest.ownerId,
          actorLabel:
            ownerProfile?.displayName || ownerProfile?.username || "Owner",
          meta: {
            cancellationReason: cancelledBecauseOfferedItemWasUsed
              ? "Offered item already committed to another transaction."
              : "Another request was selected for this item.",
          },
        });
      }

      setShowChooseModal(false);

      showFeedbackModal({
        title: "Transaction confirmed",
        message: "Request accepted successfully. You are being directed to Arrange Meet Up.",
        onClose: () =>
          router.replace({
            pathname: "/arrangeMeetup",
            params: { tradeRequestId: selectedRequest.id },
          }),
      });
    } catch (error: any) {
      console.log("chooseSingleTransaction error:", error);
      showFeedbackModal({
        title: "Unable to continue",
        message:
          error?.code === "permission-denied"
            ? "Permission denied. Please check your Firestore rules for tradeRequests, posts, and notifications updates."
            : "Failed to update requests. Please try again.",
        variant: "danger",
      });
    } finally {
      setChoosingId(null);
      setSaving(false);
    }
  };

  const confirmChooseSingleTransaction = (selectedRequest: CompetingRequest) => {
    showConfirmModal({
      title: "Confirm Transaction",
      message:
        "Proceed with this selected request?\n\nThis transaction will move to Arrange Meet Up.",
      confirmText: "Confirm and Continue",
      cancelText: "Not Yet",
      onConfirm: () => chooseSingleTransaction(selectedRequest),
    });
  };

  const handleConfirmTransaction = async () => {
    if (!trade || !isOwner) return;

    setSaving(true);

    try {
      const competing = await getActiveRequestsForSameItem(
        trade.requestedPostId,
        trade.ownerId
      );

      const currentSelection: CompetingRequest = {
        id: trade.id,
        ownerId: trade.ownerId,
        requesterId: trade.requesterId,
        type: trade.type,
        status: trade.status,
        requestedPostId: trade.requestedPostId,
        offeredPostId: trade.offeredPostId,
        requesterProfile,
        requestedItemPreview: mainPost,
        offeredItemPreview: offerPost,
      };

      if (competing.length > 1) {
        setCompetingRequests(competing);
        setShowChooseModal(true);
        return;
      }

      confirmChooseSingleTransaction(currentSelection);
    } catch (error) {
      console.log("handleConfirmTransaction error:", error);
      showFeedbackModal({
        title: "Unable to continue",
        message: "Failed to continue transaction.",
        variant: "danger",
      });
    } finally {
      setSaving(false);
    }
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

      const currentUserSnap = await getDoc(doc(db, "users", currentUserId));
const currentUserData = currentUserSnap.exists()
  ? (currentUserSnap.data() as any)
  : null;

const cancelledByName =
  currentUserData?.username ||
  currentUserData?.displayName ||
  `${currentUserData?.firstName || ""} ${currentUserData?.lastName || ""}`.trim() ||
  currentUserData?.name ||
  "Unknown User";

await updateDoc(doc(db, "tradeRequests", trade.id), {
  status: "Cancelled",
  cancellationReason: reason,
  cancelledBy: currentUserId,
  cancelledByName,
  cancelSource: "To Confirm",
  updatedAt: new Date(),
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

      const otherId =
        currentUserId === trade.ownerId ? trade.requesterId : trade.ownerId;

      await addDoc(collection(db, "notifications"), {
        userId: otherId,
        type: "ITEM_UPDATE",
        transactionType: formatTransactionLabel(trade.type),
        status: "Cancelled",
        title: "Transaction Cancelled",
        message: `The other user cancelled the transaction.\nReason: ${reason}`,
        tradeRequestId: trade.id,
        postId: trade.requestedPostId,
        isRead: false,
        createdAt: new Date(),
      });

      showFeedbackModal({
        title: "Transaction cancelled",
        message: "This transaction has been cancelled.",
        onClose: () => router.replace("/notifications"),
      });
    } catch (error) {
      console.log("cancel error:", error);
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

  const handleCancelRequest = () => {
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

  const reportReasons =
    reportTarget === "user" ? REPORT_USER_REASONS : REPORT_TRANSACTION_REASONS;

  if (loading) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={Theme.primary} />
      </View>
    );
  }

  if (!trade) {
    return (
      <View style={styles.centerWrap}>
        <Text style={styles.emptyText}>Transaction not found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[styles.pageHeader, { paddingTop: Math.max(insets.top, 16) + 4 }]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.pageBackButton}>
            <Ionicons name="arrow-back" size={24} color={Theme.text} />
          </TouchableOpacity>

          <Text style={styles.pageTitle}>Confirm Transaction</Text>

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
              <Text style={styles.swapText}>{formatTransactionLabel(trade.type)}</Text>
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
                style={[styles.mainStatusText, { color: getStatusColor(trade.status) }]}
              >
                {trade.status}
              </Text>
            </View>
          </View>

          <Text style={styles.summaryText}>
            {isOwner
              ? "Review the request details below. Once you confirm, the next step is arranging the meet up or delivery details."
              : "Please review the details below while waiting for the owner to continue the transaction."}
          </Text>
        </View>

        <ItemSection title="Item You Want" item={itemYouWant} />
        {trade.type === "SWAP" && (
          <ItemSection title="Item You Offer" item={itemYouOffer} />
        )}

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
                  otherProfile?.photoURL ||
                  "https://cdn-icons-png.flaticon.com/512/149/149071.png",
              }}
              style={styles.avatar}
            />

            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{otherProfile?.displayName || "User"}</Text>
              <Text style={styles.usernameText}>
                {otherProfile?.messengerUsername
                  ? `Messenger: @${otherProfile.messengerUsername}`
                  : "Messenger: Not provided"}
              </Text>
              <Text style={styles.usernameText}>
                Rating: {Number(otherProfile?.finalRating ?? otherProfile?.averageRating ?? 0).toFixed(1)} stars
                {` (${Number(otherProfile?.totalRatings || 0)} ratings)`}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.messengerButton} onPress={handleOpenMessenger}>
            <Ionicons name="logo-facebook" size={20} color={Theme.messengerBlue} />
            <Text style={styles.messengerButtonText}>Chat on Messenger</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Confirm this transaction</Text>

          <View style={styles.confirmStatusRow}>
            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>You</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: youAccepted ? Theme.green : Theme.red },
                ]}
              >
                {youAccepted ? "Accepted" : "Pending"}
              </Text>
            </View>

            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>Other user</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: otherAccepted ? Theme.green : Theme.red },
                ]}
              >
                {otherAccepted ? "Accepted" : "Pending"}
              </Text>
            </View>
          </View>

          <Text style={styles.confirmHelpText}>
            {isOwner
              ? "The requester has already confirmed. You need to confirm this transaction before proceeding."
              : "You have already confirmed this transaction. Waiting for the owner to confirm."}
          </Text>
        </View>

        <View style={styles.stepCard}>
          <View style={styles.stepIconWrap}>
            <Ionicons
              name={isOwner ? "checkmark-done-outline" : "time-outline"}
              size={18}
              color={Theme.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>
              {isOwner ? "Next step after confirmation" : "Current transaction progress"}
            </Text>
            <Text style={styles.stepText}>
              {isOwner
                ? "When you confirm this request, the transaction moves to the arrangement stage and the users can set meet up or delivery details."
                : "The owner still needs to confirm this request. After that, both users will proceed to the arrangement stage."}
            </Text>
          </View>
        </View>

        <View style={styles.actionArea}>
          {isOwner && (
            <TouchableOpacity
              style={[styles.primaryButton, saving && styles.disabledButton]}
              onPress={handleConfirmTransaction}
              disabled={saving}
            >
              <Text style={styles.primaryButtonText}>
                {saving ? "Processing..." : "Confirm and Continue"}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.cancelButton, saving && styles.disabledButton]}
            onPress={handleCancelRequest}
            disabled={saving}
          >
            <Text style={styles.cancelButtonText}>Cancel Request</Text>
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
        visible={showChooseModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!choosingId) {
            setShowChooseModal(false);
            setSaving(false);
          }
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
              style={{ maxHeight: 360 }}
              contentContainerStyle={{ paddingBottom: 6 }}
              showsVerticalScrollIndicator={false}
            >
              {competingRequests.map((req) => (
                <TouchableOpacity
                  key={req.id}
                  style={styles.choiceCard}
                  disabled={!!choosingId}
                  onPress={() => confirmChooseSingleTransaction(req)}
                >
                  <Image
                    source={{
                      uri:
                        req.requesterProfile?.photoURL ||
                        "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                    }}
                    style={styles.choiceAvatar}
                  />

                  <View style={{ flex: 1 }}>
                    <Text style={styles.choiceName}>
                      {req.requesterProfile?.displayName || "User"}
                    </Text>
                    <Text style={styles.choiceMeta}>
                      {req.requesterProfile?.messengerUsername
                        ? `@${req.requesterProfile.messengerUsername}`
                        : req.requesterId}
                    </Text>
                    <Text style={styles.choiceMeta}>Status: {req.status}</Text>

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
              style={styles.closeModalButton}
              onPress={() => {
                if (!choosingId) {
                  setShowChooseModal(false);
                  setSaving(false);
                }
              }}
              disabled={!!choosingId}
            >
              <Text style={styles.closeModalButtonText}>Close</Text>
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
            <View style={styles.cancelHeaderRow}>
              <TouchableOpacity
                onPress={() => setShowCancelModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={Theme.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Cancel Request</Text>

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
            <View style={styles.cancelHeaderRow}>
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
            <View style={styles.cancelHeaderRow}>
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
            <View style={styles.cancelHeaderRow}>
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
            <View style={styles.cancelHeaderRow}>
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

            <Text style={styles.reportIntroText}>
              Please describe the issue clearly so the admin can review it properly.
            </Text>

            <TextInput
              value={customReportReason}
              onChangeText={setCustomReportReason}
              placeholder="Type your report details..."
              placeholderTextColor="#999"
              style={[styles.input, styles.reportInput]}
              multiline
            />

            <View style={styles.otherModalActions}>
              <TouchableOpacity
                style={styles.secondaryActionButton}
                onPress={() => {
                  setShowCustomReportModal(false);
                  setShowReportReasonModal(true);
                }}
              >
                <Text style={styles.secondaryActionButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={handleSubmitCustomReport}
              >
                <Text style={styles.primaryActionButtonText}>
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
  safeArea: {
    flex: 1,
    backgroundColor: Theme.bg,
  },

  contentWithTopSpace: {
    paddingTop: 12,
    paddingBottom: 40,
  },

  container: { flex: 1, backgroundColor: Theme.bg },
  scrollContent: { padding: 16, paddingTop: 14, paddingBottom: 42 },
  centerWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Theme.bg,
  },
  emptyText: { fontSize: 15, color: Theme.text },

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
  swapWrap: { flexDirection: "row", alignItems: "center" },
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
  mainStatusText: { fontSize: 13, fontWeight: "800" },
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

  itemRow: { flexDirection: "row", alignItems: "flex-start" },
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
  confirmLabel: { fontSize: 12, color: Theme.text, marginBottom: 6 },
  confirmValue: { fontSize: 16, fontWeight: "800" },
  confirmHelpText: {
    marginTop: 12,
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
  },

  stepCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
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

  noticeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  noticeText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    color: "#555",
    lineHeight: 18,
  },

  disclaimerCard: {
    backgroundColor: Theme.card,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  disclaimerTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 6,
  },
  disclaimerText: {
    fontSize: 11.5,
    color: Theme.subtext,
    lineHeight: 18,
  },

  actionArea: { gap: 10 },
  primaryButton: {
    backgroundColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFF", fontSize: 15, fontWeight: "800" },

  cancelButton: {
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: Theme.red,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  cancelButtonText: { color: Theme.red, fontSize: 15, fontWeight: "800" },
  disabledButton: { opacity: 0.65 },


  reportIntroText: {
    fontSize: 13,
    color: Theme.subtext,
    lineHeight: 19,
    marginBottom: 14,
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

  reportModalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: Theme.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
  },

  reportReasonScroll: {
    maxHeight: 320,
  },

  reportReasonScrollContent: {
    paddingBottom: 4,
  },

  reportReasonOption: {
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: Theme.border,
    marginBottom: 10,
  },

  reportReasonOptionText: {
    fontSize: 14,
    color: Theme.text,
    fontWeight: "500",
  },

  reportCancelButton: {
    marginTop: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#F6F6F6",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E7E7E7",
  },

  reportCancelButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.text,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: Theme.card,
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
  modalTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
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
    fontSize: 14,
    lineHeight: 21,
    color: Theme.subtext,
    textAlign: "center",
    marginTop: 8,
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

  cancelHeaderRow: {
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

  reasonList: { gap: 10, marginBottom: 14 },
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

  secondaryModalButton: {
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  secondaryModalButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },

  choiceCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#FFF",
  },
  choiceAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#EEE",
    marginRight: 12,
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
    marginBottom: 1,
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
  closeModalButton: {
    alignSelf: "flex-end",
    paddingVertical: 8,
    paddingHorizontal: 6,
    marginTop: 4,
  },
  closeModalButtonText: {
    fontSize: 14,
    color: Theme.primary,
    fontWeight: "800",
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

  input: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    textAlignVertical: "top",
    fontSize: 14,
    marginTop: 4,
    color: Theme.text,
    backgroundColor: "#FFF",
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
    fontWeight: "800",
  },
});
