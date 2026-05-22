// app/completedTransaction.tsx

import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { addDoc, collection, doc, getDoc, runTransaction } from "firebase/firestore";
import React, { useEffect, useMemo, useState } from "react";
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
import {
  TransactionHistoryEntry,
  addTradeHistoryEntry,
  buildFallbackTradeHistory,
  formatTransactionHistoryDate,
  getTransactionHistoryMetaLines,
  loadTradeHistory,
} from "../src/utils/transactionHistory";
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

type FulfillmentMethod = "meetup" | "delivery";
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
  fulfillmentMethod?: FulfillmentMethod;
  arrangementMethod?: FulfillmentMethod;
  method?: string;
  delivery?: {
    owner?: DeliveryInfo;
    requester?: DeliveryInfo;
    shared?: DeliveryInfo;
  };

  ownerMeetPhotoUrl?: string | null;
  requesterMeetPhotoUrl?: string | null;

  ownerReceivePhotoUrl?: string | null;
  requesterReceivePhotoUrl?: string | null;
  meetNotes?: string;
  location?: string;
  dateTime?: string;
  notes?: string;
  deliveryLink?: string;
  ownerRating?: number | null;
  requesterRating?: number | null;
  ownerReview?: string;
  requesterReview?: string;
  ratedByOwner?: boolean;
  ratedByRequester?: boolean;
  createdAt?: any;
  updatedAt?: any;
  lastAcknowledgedAt?: any;
  arrangeOwnerPhotoUrl?: string | null;
  arrangeRequesterPhotoUrl?: string | null;
};

type PostDoc = {
  id: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  description?: string;
  itemDescription?: string;
  itemTitle?: string;
  genderFit?: string;
  sizeDescription?: string;
  defectNotes?: string;
  extraDetails?: string;
  images?: string[];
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

const formatTransactionLabel = (type?: string) => {
  return type === "GIVEAWAY" ? "Give Away" : "Swap";
};

const getStatusColor = (status?: string) => {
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

const getBestItemTitle = (item: PostDoc | null) => {
  if (!item) return "Item";
  return item.itemTitle || item.description || item.clothingType || "Item";
};

const getBestDescription = (item: PostDoc | null) => {
  if (!item) return "";
  return item.description || item.itemDescription || "";
};

const formatProvider = (d?: DeliveryInfo | null) => {
  if (!d) return "Not set";
  if (d.provider === "Other") return d.customProviderName?.trim() || "Other";
  return d.provider || "Not set";
};

const hasDeliveryDetails = (d?: DeliveryInfo | null) =>
  !!(d?.provider || d?.bookingLink || d?.notes || d?.customProviderName);

const resolveFulfillmentMethod = (
  trade?: Pick<TradeRequestDoc, "fulfillmentMethod" | "arrangementMethod" | "method"> | null
): FulfillmentMethod => {
  if (
    trade?.fulfillmentMethod === "delivery" ||
    trade?.arrangementMethod === "delivery" ||
    trade?.method === "delivery"
  ) {
    return "delivery";
  }

  return "meetup";
};

const getProfileName = (profile: UserProfile | null | undefined, fallback: string) =>
  profile?.username?.trim() || profile?.displayName?.trim() || fallback;

const getHistoryIconName = (type?: string) => {
  switch (type) {
    case "transaction_confirmed":
      return "checkmark-circle-outline";
    case "arrangement_saved":
      return "create-outline";
    case "proof_uploaded":
      return "camera-outline";
    case "proposal_agreed":
    case "arrangement_agreed":
      return "git-compare-outline";
    case "arrangement_rejected":
      return "refresh-outline";
    case "receive_confirmed":
      return "download-outline";
    case "transaction_completed":
      return "trophy-outline";
    case "transaction_cancelled":
      return "close-circle-outline";
    case "rating_submitted":
      return "star-outline";
    default:
      return "time-outline";
  }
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

export default function CompletedTransactionScreen() {
  const { tradeRequestId } = useLocalSearchParams<{ tradeRequestId?: string }>();
  const router = useRouter();
  const currentUserId = getAuth().currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);

  const [trade, setTrade] = useState<TradeRequestDoc | null>(null);
  const [mainPost, setMainPost] = useState<PostDoc | null>(null);
  const [offerPost, setOfferPost] = useState<PostDoc | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<UserProfile | null>(null);
  const [requesterProfile, setRequesterProfile] = useState<UserProfile | null>(
    null
  );
  const [selectedRating, setSelectedRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<TransactionHistoryEntry[]>([]);
  const [feedbackModal, setFeedbackModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    buttonText: string;
    onClose: (() => void) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    buttonText: "OK",
    onClose: null,
  });

  const showFeedbackModal = ({
    title,
    message,
    buttonText = "OK",
    onClose = null,
  }: {
    title: string;
    message: string;
    buttonText?: string;
    onClose?: (() => void) | null;
  }) => {
    setFeedbackModal({
      visible: true,
      title,
      message,
      buttonText,
      onClose,
    });
  };

  const closeFeedbackModal = () => {
    const nextAction = feedbackModal.onClose;
    setFeedbackModal((prev) => ({
      ...prev,
      visible: false,
      onClose: null,
    }));

    if (nextAction) {
      nextAction();
    }
  };

  useEffect(() => {
    const loadAll = async () => {
      if (!tradeRequestId) return;

      try {
        setLoading(true);

        const ref = doc(db, "tradeRequests", tradeRequestId);
        const snap = await getDoc(ref);

        if (!snap.exists()) {
          showFeedbackModal({
            title: "Not found",
            message: "This transaction no longer exists.",
            onClose: () => router.back(),
          });
          setLoading(false);
          return;
        }

        const data = snap.data() as any;

        if (data.status !== "Completed") {
          showFeedbackModal({
            title: "Not Completed",
            message: "This transaction is not completed yet.",
            onClose: () => router.back(),
          });
          return;
        }

        const loadedTrade = {
          id: snap.id,
          ...data,
        } as TradeRequestDoc;

        setTrade(loadedTrade);
        setHistoryLoading(true);
        try {
          const loadedHistory = await loadTradeHistory({
            db,
            tradeId: snap.id,
          });
          setHistoryEntries(
            loadedHistory.length > 0
              ? loadedHistory
              : buildFallbackTradeHistory(loadedTrade)
          );
        } catch (historyError) {
          console.log("Completed history load error", historyError);
          setHistoryEntries(buildFallbackTradeHistory(loadedTrade));
        } finally {
          setHistoryLoading(false);
        }

        if (data.requestedPostId) {
          const postSnap = await getDoc(doc(db, "posts", data.requestedPostId));
          if (postSnap.exists()) {
            setMainPost({ id: postSnap.id, ...(postSnap.data() as any) });
          }
        }

        if (data.offeredPostId) {
          const offerSnap = await getDoc(doc(db, "posts", data.offeredPostId));
          if (offerSnap.exists()) {
            setOfferPost({ id: offerSnap.id, ...(offerSnap.data() as any) });
          }
        }

        const [loadedOwnerProfile, loadedRequesterProfile] = await Promise.all([
          loadUserProfileWithRating({
            db,
            userId: data.ownerId,
            fallbackName: "Owner",
          }),
          loadUserProfileWithRating({
            db,
            userId: data.requesterId,
            fallbackName: "Requester",
          }),
        ]);

        setOwnerProfile(loadedOwnerProfile);
        setRequesterProfile(loadedRequesterProfile);
      } catch (err) {
        console.log("Completed load error", err);
        showFeedbackModal({
          title: "Error",
          message: "Failed to load completed transaction.",
        });
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, [tradeRequestId]);

  const isOwner = !!trade && currentUserId === trade.ownerId;
  const isRequester = !!trade && currentUserId === trade.requesterId;

  const otherProfile = useMemo(() => {
    if (!trade) return null;
    return isOwner ? requesterProfile : isRequester ? ownerProfile : requesterProfile;
  }, [trade, isOwner, isRequester, ownerProfile, requesterProfile]);
  const raterProfile = useMemo(() => {
    if (!trade) return null;
    return isOwner ? ownerProfile : isRequester ? requesterProfile : null;
  }, [trade, isOwner, isRequester, ownerProfile, requesterProfile]);

  const transactionType = formatTransactionLabel(trade?.type);
  const fulfillmentMethod = resolveFulfillmentMethod(trade);

  const ownerProofUrl =
    trade?.ownerReceivePhotoUrl || trade?.ownerMeetPhotoUrl || null;

  const requesterProofUrl =
    trade?.requesterReceivePhotoUrl || trade?.requesterMeetPhotoUrl || null;
  const youAlreadyRated = isOwner ? !!trade?.ratedByOwner : !!trade?.ratedByRequester;
  const yourRating = isOwner ? trade?.ownerRating || 0 : trade?.requesterRating || 0;
  const yourReview = isOwner ? trade?.ownerReview || "" : trade?.requesterReview || "";
  const otherUsersRating = isOwner ? trade?.requesterRating || 0 : trade?.ownerRating || 0;
  const otherUsersReview = isOwner ? trade?.requesterReview || "" : trade?.ownerReview || "";
  const ownerName = getProfileName(ownerProfile, "Owner");
  const requesterName = getProfileName(requesterProfile, "Requester");

  const openOtherUserProfile = () => {
    if (!otherProfile?.id || !trade?.id) return;

    router.push({
      pathname: "/otherUserProfile",
      params: {
        userId: otherProfile.id,
        returnTo: "completedTransaction",
        tradeRequestId: trade.id,
      },
    } as any);
  };

  const openReportTransaction = () => {
    if (!trade?.id) return;

    router.push({
      pathname: "/reportTransaction",
      params: { tradeRequestId: trade.id },
    } as any);
  };

  const getHistoryPhotoUrls = (entry: TransactionHistoryEntry) => {
    if (!trade) return [];

    const entryPhotoUrl = typeof entry.meta?.photoUrl === "string" ? entry.meta.photoUrl : "";
    if (entryPhotoUrl) return [entryPhotoUrl];

    if (entry.type === "proof_uploaded") {
      if (entry.meta?.proofSide === "owner") {
        return [trade.ownerMeetPhotoUrl || trade.arrangeOwnerPhotoUrl || ""].filter(Boolean);
      }

      return [trade.requesterMeetPhotoUrl || trade.arrangeRequesterPhotoUrl || ""].filter(
        Boolean
      );
    }

    if (entry.type === "receive_confirmed") {
      if (entry.meta?.proofSide === "owner") {
        return [trade.ownerReceivePhotoUrl || ""].filter(Boolean);
      }

      return [trade.requesterReceivePhotoUrl || ""].filter(Boolean);
    }

    return [];
  };

  const enrichedHistoryEntries = useMemo(() => {
    if (!trade) return historyEntries;

    return historyEntries.map((entry) => {
      if (entry.type !== "arrangement_saved" || (entry.meta && Object.keys(entry.meta).length > 0)) {
        return entry;
      }

      return {
        ...entry,
        meta:
          fulfillmentMethod === "delivery"
            ? {
                method: "delivery",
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
                meetPlace: trade.location || trade.meetPlace || "",
                meetDate: trade.meetDate || trade.dateTime || "",
                meetTime: trade.meetTime || "",
                notes: trade.notes || trade.meetNotes || "",
              },
      };
    });
  }, [fulfillmentMethod, historyEntries, trade]);

  const getHistoryActorDisplay = (entry: TransactionHistoryEntry) => {
    if (!trade) return entry.actorLabel || "";

    if (entry.actorId === trade.ownerId) {
      return `Owner${entry.actorId === currentUserId ? " (Me)" : ""}: ${ownerName}`;
    }

    if (entry.actorId === trade.requesterId) {
      return `Requester${entry.actorId === currentUserId ? " (Me)" : ""}: ${requesterName}`;
    }

    if (entry.actorLabel === "Owner") {
      return `Owner${trade.ownerId === currentUserId ? " (Me)" : ""}: ${ownerName}`;
    }

    if (entry.actorLabel === "Requester") {
      return `Requester${trade.requesterId === currentUserId ? " (Me)" : ""}: ${requesterName}`;
    }

    return entry.actorLabel || "";
  };

  const submitRating = async () => {
    if (!trade || !currentUserId || !otherProfile) {
      showFeedbackModal({
        title: "Error",
        message: "Transaction data is missing.",
      });
      return;
    }

    if (selectedRating < 1 || selectedRating > 5) {
      showFeedbackModal({
        title: "Rating required",
        message: "Please choose a rating from 1 to 5 stars.",
      });
      return;
    }

    if (!reviewText.trim()) {
      showFeedbackModal({
        title: "Review required",
        message: "Please write your review before submitting your rating.",
      });
      return;
    }

    const submittedAt = new Date();
    const trimmedReview = reviewText.trim();

    try {
      setSubmittingRating(true);

      const tradeRef = doc(db, "tradeRequests", trade.id);

      // Save the rating first. This is the main required action.
      await runTransaction(db, async (transaction) => {
        const tradeSnap = await transaction.get(tradeRef);

        if (!tradeSnap.exists()) {
          throw new Error("Transaction not found.");
        }

        const latestTrade = tradeSnap.data() as any;

        if (isOwner && latestTrade.ratedByOwner) {
          throw new Error("You already submitted a rating.");
        }

        if (!isOwner && latestTrade.ratedByRequester) {
          throw new Error("You already submitted a rating.");
        }

        transaction.update(
          tradeRef,
          isOwner
            ? {
                ownerRating: selectedRating,
                ownerReview: trimmedReview,
                ratedByOwner: true,
                lastAcknowledgedAction: "rating_submitted",
                lastAcknowledgedAt: submittedAt,
                updatedAt: submittedAt,
              }
            : {
                requesterRating: selectedRating,
                requesterReview: trimmedReview,
                ratedByRequester: true,
                lastAcknowledgedAction: "rating_submitted",
                lastAcknowledgedAt: submittedAt,
                updatedAt: submittedAt,
              }
        );
      });

      // Update UI immediately after the rating was saved.
      setTrade((prev) =>
        prev
          ? isOwner
            ? {
                ...prev,
                ownerRating: selectedRating,
                ownerReview: trimmedReview,
                ratedByOwner: true,
              }
            : {
                ...prev,
                requesterRating: selectedRating,
                requesterReview: trimmedReview,
                ratedByRequester: true,
              }
          : prev
      );

      const localHistoryEntry: TransactionHistoryEntry = {
        type: "rating_submitted",
        title: isOwner ? "Owner Rating Submitted" : "Requester Rating Submitted",
        description: "A rating was submitted for this completed transaction.",
        status: "Completed",
        actorId: currentUserId,
        actorLabel: isOwner ? "Owner" : "Requester",
        createdAt: submittedAt,
        meta: {
          rating: selectedRating,
          review: trimmedReview,
        },
      };

      setHistoryEntries((prev) => [...prev, localHistoryEntry]);

      // Notifications are helpful, but they should not block successful rating submission.
      try {
        const raterName =
          raterProfile?.displayName?.trim() ||
          (isOwner ? "The owner" : "The requester");
        const ratingMessage = `${raterName} rated your transaction ${selectedRating} star${
          selectedRating === 1 ? "" : "s"
        }.`;
        const ratingDetails = trimmedReview
          ? `Review: ${trimmedReview}`
          : "Open the completed transaction if you want to review the full details.";

        await Promise.all([
          addDoc(collection(db, "notifications"), {
            userId: currentUserId,
            type: "ITEM_UPDATE",
            transactionType: formatTransactionLabel(trade.type),
            status: "Completed",
            postId: trade.requestedPostId,
            tradeRequestId: trade.id,
            title: "Rating Submitted",
            message: "Rating submitted",
            isRead: false,
            createdAt: submittedAt,
          }),
          addDoc(collection(db, "notifications"), {
            userId: otherProfile.id,
            type: "SOCIAL",
            title: "New rating received",
            message: ratingMessage,
            details: ratingDetails,
            actorUserId: currentUserId,
            raterId: currentUserId,
            rating: selectedRating,
            review: trimmedReview,
            tradeRequestId: trade.id,
            postId: trade.requestedPostId,
            status: "Completed",
            transactionType: formatTransactionLabel(trade.type),
            isRead: false,
            createdAt: submittedAt,
          }),
        ]);
      } catch (notificationError) {
        console.log("Rating notification failed but rating was saved:", notificationError);
      }

      // Reuse the shared helper so permission-denied history writes can fall back cleanly.
      try {
        await addTradeHistoryEntry({
          db,
          tradeId: trade.id,
          entry: localHistoryEntry,
        });
      } catch (historyError) {
        console.log("Rating history failed but rating was saved:", historyError);
      }

      try {
        const refreshedOtherProfile = await loadUserProfileWithRating({
          db,
          userId: otherProfile.id,
          fallbackName: "User",
        });

        if (refreshedOtherProfile) {
          if (isOwner) {
            setRequesterProfile(refreshedOtherProfile);
          } else {
            setOwnerProfile(refreshedOtherProfile);
          }
        }
      } catch (profileRefreshError) {
        console.log("Profile refresh failed but rating was saved:", profileRefreshError);
      }

      setReviewText("");
      setSelectedRating(0);
      showFeedbackModal({
        title: "Review saved",
        message: "Your rating has been submitted successfully.",
      });
    } catch (error: any) {
      showFeedbackModal({
        title: "Unable to submit review",
        message: error?.message || "Failed to submit rating.",
      });
    } finally {
      setSubmittingRating(false);
    }
  };

  if (loading || !trade) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={Theme.primary} />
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

          <Text style={styles.pageTitle}>Completed Transaction</Text>

          <TouchableOpacity
            onPress={openReportTransaction}
            style={styles.pageIconButton}
            activeOpacity={0.85}
          >
            <Ionicons name="flag-outline" size={18} color={Theme.red} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setHistoryVisible(true)}
            style={styles.pageHistoryButton}
            activeOpacity={0.85}
          >
            <Ionicons name="time-outline" size={18} color={Theme.primary} />
            <Text style={styles.pageHistoryButtonText}>History</Text>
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
                  backgroundColor: `${getStatusColor("Completed")}15`,
                  borderColor: `${getStatusColor("Completed")}55`,
                },
              ]}
            >
              <Text
                style={[
                  styles.mainStatusText,
                  { color: getStatusColor("Completed") },
                ]}
              >
                Completed
              </Text>
            </View>
          </View>

          <Text style={styles.summaryText}>
            This transaction has already been completed successfully.
          </Text>
        </View>

        <View style={styles.stepCard}>
          <View style={styles.stepIconWrap}>
            <Ionicons name="checkmark-circle-outline" size={18} color={Theme.green} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>Transaction finished</Text>
            <Text style={styles.stepText}>
              Both users already completed this transaction. You can review the final
              arrangement details and the proof photos below for reference.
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

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {fulfillmentMethod === "delivery"
              ? "Delivery Details"
              : "Meet Up Details"}
          </Text>

          <View style={styles.arrangementSummaryCard}>
            {fulfillmentMethod === "delivery" ? (
              hasDeliveryDetails(trade.delivery?.shared) ? (
                <>
                  <Text style={styles.arrangementLabel}>
                    Provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery?.shared)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.shared?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.shared?.notes}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.shared?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.shared?.bookingLink}
                      </Text>
                    </Text>
                  )}
                  {!trade.delivery?.shared?.bookingLink && !!trade.deliveryLink && (
                    <Text style={styles.arrangementLabel}>
                      Link: <Text style={styles.arrangementValue}>{trade.deliveryLink}</Text>
                    </Text>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.arrangementLabel}>
                    Owner provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery?.owner)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.owner?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Owner notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.owner?.notes}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.owner?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Owner link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.owner?.bookingLink}
                      </Text>
                    </Text>
                  )}

                  <Text style={[styles.arrangementLabel, { marginTop: 8 }]}>
                    Requester provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery?.requester)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.requester?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Requester notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.requester?.notes}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.requester?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Requester link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.requester?.bookingLink}
                      </Text>
                    </Text>
                  )}
                  {!trade.delivery?.owner?.bookingLink &&
                    !trade.delivery?.requester?.bookingLink &&
                    !!trade.deliveryLink && (
                      <Text style={styles.arrangementLabel}>
                        Delivery link:{" "}
                        <Text style={styles.arrangementValue}>{trade.deliveryLink}</Text>
                      </Text>
                    )}
                </>
              )
            ) : (
              <>
                <Text style={styles.arrangementLabel}>
                  Place:{" "}
                  <Text style={styles.arrangementValue}>
                    {trade.location || trade.meetPlace || "Not set"}
                  </Text>
                </Text>
                <Text style={styles.arrangementLabel}>
                  Date & time:{" "}
                  <Text style={styles.arrangementValue}>
                    {trade.dateTime || trade.meetDate || "Not set"}
                  </Text>
                </Text>
                {!!(trade.notes || trade.meetNotes)?.trim() && (
                  <Text style={styles.arrangementLabel}>
                    Notes:{" "}
                    <Text style={styles.arrangementValue}>
                      {trade.notes || trade.meetNotes}
                    </Text>
                  </Text>
                )}
              </>
            )}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Proof Photos</Text>

          <View style={styles.proofRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Owner</Text>
              {ownerProofUrl ? (
                <Image source={{ uri: ownerProofUrl }} style={styles.proofPhoto} />
              ) : (
                <View style={styles.noPhotoBox}>
                  <Ionicons name="image-outline" size={26} color="#aaa" />
                  <Text style={styles.noPhotoText}>No photo</Text>
                </View>
              )}
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Requester</Text>
              {requesterProofUrl ? (
                <Image
                  source={{ uri: requesterProofUrl }}
                  style={styles.proofPhoto}
                />
              ) : (
                <View style={styles.noPhotoBox}>
                  <Ionicons name="image-outline" size={26} color="#aaa" />
                  <Text style={styles.noPhotoText}>No photo</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {otherProfile && (
          <View style={styles.card}>
          <Text style={styles.sectionTitle}>Rate Other User</Text>
          <Text style={styles.metaText}>
              {youAlreadyRated
                ? "You already rated this user. Your rating is now locked for this transaction."
                : "Choose your stars and write your review before submitting. You can submit one rating only."}
            </Text>

            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (youAlreadyRated ? yourRating : selectedRating) >= star;
                return (
                  <TouchableOpacity
                    key={`star-${star}`}
                    onPress={() => !youAlreadyRated && setSelectedRating(star)}
                    disabled={youAlreadyRated || submittingRating}
                    style={styles.starButton}
                  >
                    <Ionicons
                      name={active ? "star" : "star-outline"}
                      size={26}
                      color={active ? "#F59E0B" : "#BDBDBD"}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={[styles.input, styles.reviewInput, youAlreadyRated && styles.disabledInput]}
              placeholder="Write your review"
              value={youAlreadyRated ? yourReview : reviewText}
              onChangeText={setReviewText}
              multiline
              editable={!youAlreadyRated}
            />

            {!youAlreadyRated && (
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  (submittingRating || selectedRating < 1 || !reviewText.trim()) &&
                    styles.disabledButton,
                ]}
                onPress={submitRating}
                disabled={submittingRating || selectedRating < 1 || !reviewText.trim()}
              >
                <Text style={styles.primaryButtonText}>
                  {submittingRating ? "Submitting..." : "Submit Rating"}
                </Text>
              </TouchableOpacity>
            )}

            {!!otherUsersRating && (
              <View style={styles.otherReviewCard}>
                <Text style={styles.inputLabel}>Other user&apos;s rating for you</Text>
                <Text style={styles.arrangementValue}>{`${otherUsersRating}/5 stars`}</Text>
                {!!otherUsersReview.trim() && (
                  <Text style={styles.metaText}>{otherUsersReview}</Text>
                )}
              </View>
            )}
          </View>
        )}

        <View style={styles.referenceCard}>
          <Ionicons name="information-circle-outline" size={18} color={Theme.primary} />
          <Text style={styles.referenceText}>
            Transaction details are now read-only. You can still submit your one-time rating below if you have not rated yet.
          </Text>
        </View>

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
      </ScrollView>

      <Modal
        visible={historyVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryVisible(false)}
      >
        <View style={styles.historyOverlay}>
          <View style={styles.historySheet}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Transaction History</Text>
              <TouchableOpacity
                style={styles.historyCloseButton}
                onPress={() => setHistoryVisible(false)}
              >
                <Ionicons name="close" size={20} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.historySubtitle}>
              Review the full step-by-step progress of this transaction.
            </Text>

            <ScrollView
              style={styles.historyScroll}
              contentContainerStyle={styles.historyScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {historyLoading ? (
                <View style={styles.historyEmptyState}>
                  <ActivityIndicator size="small" color={Theme.primary} />
                  <Text style={styles.historyEmptyText}>Loading history...</Text>
                </View>
              ) : historyEntries.length === 0 ? (
                <View style={styles.historyEmptyState}>
                  <Text style={styles.historyEmptyText}>
                    No transaction history available yet.
                  </Text>
                </View>
              ) : (
                enrichedHistoryEntries.map((entry, index) => {
                  const metaLines = getTransactionHistoryMetaLines(entry).filter(
                    (line) => !line.startsWith("By: ")
                  );
                  const historyPhotoUrls = getHistoryPhotoUrls(entry);
                  const actorDisplay = getHistoryActorDisplay(entry);

                  return (
                    <View key={entry.id || `${entry.type}-${index}`} style={styles.historyRow}>
                      <View style={styles.historyRail}>
                        <View style={styles.historyDot}>
                          <Ionicons
                            name={getHistoryIconName(entry.type) as any}
                            size={16}
                            color={Theme.primary}
                          />
                        </View>
                        {index !== historyEntries.length - 1 && (
                          <View style={styles.historyLine} />
                        )}
                      </View>

                      <View style={styles.historyCard}>
                        <View style={styles.historyCardTopRow}>
                          <Text style={styles.historyCardTitle}>{entry.title}</Text>
                          {!!entry.status && (
                            <View style={styles.historyStatusPill}>
                              <Text style={styles.historyStatusText}>{entry.status}</Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.historyDate}>
                          {formatTransactionHistoryDate(entry.createdAt)}
                        </Text>
                        <Text style={styles.historyDescription}>{entry.description}</Text>

                        {!!actorDisplay && (
                          <Text style={styles.historyActor}>
                            By: {actorDisplay}
                          </Text>
                        )}

                        {metaLines.map((line) => (
                          <Text key={`${entry.id || entry.type}-${line}`} style={styles.historyMetaLine}>
                            {line}
                          </Text>
                        ))}

                        {historyPhotoUrls.length > 0 && (
                          <View style={styles.historyPhotoRow}>
                            {historyPhotoUrls.map((uri, photoIndex) => (
                              <Image
                                key={`${entry.id || entry.type}-photo-${photoIndex}`}
                                source={{ uri }}
                                style={styles.historyPhoto}
                              />
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={feedbackModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeFeedbackModal}
      >
        <View style={styles.feedbackOverlay}>
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackIconWrap}>
              <Ionicons name="heart-outline" size={22} color="#fff" />
            </View>
            <Text style={styles.feedbackTitle}>{feedbackModal.title}</Text>
            <Text style={styles.feedbackMessage}>{feedbackModal.message}</Text>
            <TouchableOpacity
              style={styles.feedbackButton}
              onPress={closeFeedbackModal}
            >
              <Text style={styles.feedbackButtonText}>{feedbackModal.buttonText}</Text>
            </TouchableOpacity>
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
  pageHistoryButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pageHistoryButtonText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: Theme.primary,
  },
  pageIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  historyOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  historySheet: {
    backgroundColor: Theme.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
    maxHeight: "82%",
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
  },
  historyCloseButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  historySubtitle: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: Theme.subtext,
  },
  historyScroll: {
    marginTop: 16,
  },
  historyScrollContent: {
    paddingBottom: 8,
  },
  historyEmptyState: {
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  historyEmptyText: {
    marginTop: 10,
    fontSize: 13,
    color: Theme.subtext,
    textAlign: "center",
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "stretch",
    marginBottom: 14,
  },
  historyRail: {
    width: 34,
    alignItems: "center",
  },
  historyDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  historyLine: {
    flex: 1,
    width: 2,
    marginTop: 6,
    marginBottom: -14,
    backgroundColor: Theme.border,
  },
  historyCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 16,
    padding: 14,
  },
  historyCardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  historyCardTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
  },
  historyStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#FFF2F7",
    borderWidth: 1,
    borderColor: Theme.border,
  },
  historyStatusText: {
    fontSize: 11,
    fontWeight: "800",
    color: Theme.primary,
  },
  historyDate: {
    marginTop: 6,
    fontSize: 11.5,
    color: Theme.subtext,
  },
  historyDescription: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 18,
    color: Theme.text,
  },
  historyActor: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "700",
    color: Theme.primary,
  },
  historyMetaLine: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 17,
    color: Theme.subtext,
  },
  historyPhotoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  historyPhoto: {
    width: 88,
    height: 88,
    borderRadius: 12,
    backgroundColor: "#EEE",
  },
  feedbackOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  feedbackCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#fff",
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: "center",
  },
  feedbackIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Theme.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: Theme.text,
    textAlign: "center",
  },
  feedbackMessage: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: Theme.subtext,
    textAlign: "center",
  },
  feedbackButton: {
    marginTop: 18,
    minWidth: 150,
    borderRadius: 14,
    backgroundColor: Theme.primary,
    paddingHorizontal: 18,
    paddingVertical: 13,
    alignItems: "center",
  },
  feedbackButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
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

  stepCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#F2FCF5",
    borderWidth: 1,
    borderColor: "#B7E4C1",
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
    backgroundColor: "#E8F8EC",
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

  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 14,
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

  proofRow: {
    flexDirection: "row",
    gap: 12,
  },
  proofPhoto: {
    width: "100%",
    height: 140,
    borderRadius: 14,
    backgroundColor: "#EEE",
  },
  noPhotoBox: {
    width: "100%",
    height: 140,
    borderRadius: 14,
    backgroundColor: "#F8EAF1",
    borderWidth: 1,
    borderColor: Theme.border,
    justifyContent: "center",
    alignItems: "center",
  },
  noPhotoText: {
    marginTop: 6,
    fontSize: 11,
    color: "#777",
  },

  referenceCard: {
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
  referenceText: {
    flex: 1,
    fontSize: 12,
    color: Theme.subtext,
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

  inputLabel: {
    fontSize: 12,
    color: Theme.text,
    marginBottom: 6,
  },
  ratingRow: {
    flexDirection: "row",
    marginTop: 10,
    marginBottom: 12,
  },
  starButton: {
    marginRight: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#FFF7FB",
    color: Theme.text,
  },
  reviewInput: {
    minHeight: 108,
    textAlignVertical: "top",
  },
  disabledInput: {
    opacity: 0.7,
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.6,
  },
  metaText: {
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
  },
  otherReviewCard: {
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
  },
});
