// app/receive.tsx

import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  updateDoc,
  where,
} from "firebase/firestore";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import { addTradeHistoryEntry } from "../src/utils/transactionHistory";
import { cancelTransactionAfterReport } from "../src/utils/transactionReports";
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

type UserProfile = {
  id: string;
  displayName?: string;
  username?: string;
  messengerUsername?: string;
  photoURL?: string;
  messengerLink?: string;
  averageRating?: number;
  totalRatings?: number;
  finalRating?: number;
};

type PostPreview = {
  id: string;
  images?: string[];
  clothingType?: string;
  size?: string;
  condition?: string;
  itemTitle?: string;
  description?: string;
  itemDescription?: string;
  genderFit?: string;
  sizeDescription?: string;
  defectNotes?: string;
  extraDetails?: string;
};

type TradeDoc = {
  id: string;
  ownerId: string;
  requesterId: string;
  requestedPostId: string;
  offeredPostId?: string;
  type?: string;
  status?: string;

  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;
  meetNotes?: string;

  fulfillmentMethod?: FulfillmentMethod;
  method?: FulfillmentMethod;
  location?: string;
  dateTime?: string;
  notes?: string;
  delivery?: {
    owner?: DeliveryInfo;
    requester?: DeliveryInfo;
    shared?: DeliveryInfo;
  };
  deliveryLink?: string;

  ownerReceivePhotoUrl?: string | null;
  requesterReceivePhotoUrl?: string | null;
  ownerReceiveProofType?: "item";
  requesterReceiveProofType?: "item";
  ownerConfirmedReceived?: boolean;
  requesterConfirmedReceived?: boolean;
  lastAcknowledgedAction?: string;
  lastAcknowledgedAt?: any;

  ownerProfile?: UserProfile;
  requesterProfile?: UserProfile;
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

const getBestItemTitle = (item: PostPreview | null) => {
  if (!item) return "Item";
  return item.itemTitle || item.description || item.clothingType || "Item";
};

const getBestDescription = (item: PostPreview | null) => {
  if (!item) return "";
  return item.description || item.itemDescription || "";
};

const ItemSection = ({
  title,
  item,
}: {
  title: string;
  item: PostPreview | null;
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

export default function ReceiveScreen() {
  const { tradeRequestId } = useLocalSearchParams<{ tradeRequestId?: string }>();
  const router = useRouter();
  const auth = getAuth();
  const currentUserId = auth.currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [trade, setTrade] = useState<TradeDoc | null>(null);
  const [requestedPost, setRequestedPost] = useState<PostPreview | null>(null);
  const [offeredPost, setOfferedPost] = useState<PostPreview | null>(null);

  const [localPhotoUri, setLocalPhotoUri] = useState<string | null>(null);
  const [answerYes, setAnswerYes] = useState<boolean | null>(null);
  const [showPhotoSourceModal, setShowPhotoSourceModal] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    buttonText: string;
    variant: "primary" | "warning" | "danger";
    onClose: (() => void) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    buttonText: "OK",
    variant: "primary",
    onClose: null,
  });

  const showFeedbackModal = ({
    title,
    message,
    buttonText = "OK",
    variant = "primary",
    onClose = null,
  }: {
    title: string;
    message: string;
    buttonText?: string;
    variant?: "primary" | "warning" | "danger";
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

  const logTradeHistory = async (
    tradeId: string,
    entry: Parameters<typeof addTradeHistoryEntry>[0]["entry"]
  ) => {
    try {
      await addTradeHistoryEntry({
        db,
        tradeId,
        entry,
      });
    } catch (error) {
      console.log("trade history log error:", error);
    }
  };

  useEffect(() => {
    const load = async () => {
      if (!tradeRequestId) return;

      try {
        setLoading(true);

        const snap = await getDoc(doc(db, "tradeRequests", tradeRequestId));
        if (!snap.exists()) {
          showFeedbackModal({
            title: "Transaction not found",
            message: "This transaction no longer exists.",
            variant: "warning",
            onClose: () => router.replace("/notifications"),
          });
          return;
        }

        const data = snap.data() as any;

        const [ownerProfile, requesterProfile] = await Promise.all([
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

        const t: TradeDoc = {
          id: snap.id,
          ...data,
          ownerProfile: ownerProfile || undefined,
          requesterProfile: requesterProfile || undefined,
        };

        setTrade(t);

        if (data.requestedPostId) {
          const p = await getDoc(doc(db, "posts", data.requestedPostId));
          if (p.exists()) setRequestedPost({ id: p.id, ...(p.data() as any) });
        }

        if (data.offeredPostId) {
          const p = await getDoc(doc(db, "posts", data.offeredPostId));
          if (p.exists()) setOfferedPost({ id: p.id, ...(p.data() as any) });
        }
      } catch {
        showFeedbackModal({
          title: "Unable to load",
          message: "Failed to load the receive screen.",
          variant: "danger",
        });
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router, tradeRequestId]);

  const derived = useMemo(() => {
    if (!trade || !currentUserId)
      return {
        isOwner: false,
        isRequester: false,
        yourReceivePhoto: null as string | null,
        otherReceivePhoto: null as string | null,
        youConfirmed: false,
        otherConfirmed: false,
        otherProfile: null as UserProfile | null,
        isDelivery: false,
        sharedDelivery: null as DeliveryInfo | null,
        myDelivery: null as DeliveryInfo | null,
        otherDelivery: null as DeliveryInfo | null,
      };

    const isOwner = trade.ownerId === currentUserId;
    const isRequester = trade.requesterId === currentUserId;

    const yourReceivePhoto = isOwner
      ? trade.ownerReceivePhotoUrl || null
      : trade.requesterReceivePhotoUrl || null;

    const otherReceivePhoto = isOwner
      ? trade.requesterReceivePhotoUrl || null
      : trade.ownerReceivePhotoUrl || null;

    const youConfirmed = isOwner
      ? !!trade.ownerConfirmedReceived
      : !!trade.requesterConfirmedReceived;

    const otherConfirmed = isOwner
      ? !!trade.requesterConfirmedReceived
      : !!trade.ownerConfirmedReceived;

    const otherProfile = isOwner
      ? trade.requesterProfile || null
      : trade.ownerProfile || null;

    const isDelivery = trade.fulfillmentMethod === "delivery" || trade.method === "delivery";

    const sharedDelivery = trade.delivery?.shared || null;

    const myDelivery = isOwner
      ? trade.delivery?.owner || null
      : trade.delivery?.requester || null;

    const otherDelivery = isOwner
      ? trade.delivery?.requester || null
      : trade.delivery?.owner || null;
    return {
      isOwner,
      isRequester,
      yourReceivePhoto,
      otherReceivePhoto,
      youConfirmed,
      otherConfirmed,
      otherProfile,
      isDelivery,
      sharedDelivery,
      myDelivery,
      otherDelivery,
    };
  }, [trade, currentUserId]);

  const {
    isRequester,
    isOwner,
    yourReceivePhoto,
    otherReceivePhoto,
    youConfirmed,
    otherConfirmed,
    otherProfile,
    isDelivery,
    sharedDelivery,
    myDelivery,
    otherDelivery,
  } = derived;

  const transactionType = formatTransactionLabel(trade?.type);

  const proofRuleText = isDelivery
    ? "Delivery: Upload a clear actual item or parcel photo only."
    : "Meet Up: Upload a clear actual item photo only after handoff.";

  const formatProvider = (d?: DeliveryInfo | null) => {
    if (!d) return "Not set";
    if (d.provider === "Other") return d.customProviderName?.trim() || "Other";
    return d.provider || "Not set";
  };

  const openDeliveryLink = async (url?: string) => {
    const link = String(url || "").trim();

    if (!link) {
      showFeedbackModal({
        title: "No delivery link",
        message: "No delivery tracking link is available yet.",
        variant: "warning",
      });
      return;
    }

    try {
      const supported = await Linking.canOpenURL(link);
      if (!supported) {
        showFeedbackModal({
          title: "Cannot open link",
          message: "This delivery link cannot be opened right now.",
          variant: "warning",
        });
        return;
      }

      await Linking.openURL(link);
    } catch {
      showFeedbackModal({
        title: "Unable to open",
        message: "Could not open the delivery link.",
        variant: "danger",
      });
    }
  };

  const choosePhoto = () => {
    setShowPhotoSourceModal(true);
  };

  const openOtherUserProfile = () => {
    if (!otherProfile?.id || !trade?.id) return;

    router.push({
      pathname: "/otherUserProfile",
      params: {
        userId: otherProfile.id,
        returnTo: "receive",
        tradeRequestId: trade.id,
      },
    } as any);
  };

  const pickProofPhotoFromCamera = async () => {
    setShowPhotoSourceModal(false);
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (cam.status !== "granted") {
      showFeedbackModal({
        title: "Permission required",
        message: "Camera permission is needed to take a proof photo.",
        variant: "warning",
      });
      return;
    }

    const res = await ImagePicker.launchCameraAsync({
      quality: 0.85,
      cameraType: ImagePicker.CameraType.back,
    });

    if (!res.canceled) setLocalPhotoUri(res.assets[0].uri);
  };

  const pickItemPhotoFromGallery = async () => {
    setShowPhotoSourceModal(false);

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

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.85,
    });

    if (!result.canceled) {
      setLocalPhotoUri(result.assets[0].uri);
    }
  };

  const uploadPhoto = async () => {
    if (!localPhotoUri) return yourReceivePhoto || null;
    if (!trade || !currentUserId) return null;

    try {
      setUploading(true);

      const form = new FormData();
      form.append(
        "file",
        {
          uri: localPhotoUri,
          type: "image/jpeg",
          name: `receive_${trade.id}_${currentUserId}.jpg`,
        } as any
      );
      form.append("upload_preset", "unsigned_present");
      form.append("cloud_name", "ds63bguzo");

      const res = await fetch(
        "https://api.cloudinary.com/v1_1/ds63bguzo/image/upload",
        { method: "POST", body: form }
      );

      const data = await res.json();
      return data.secure_url || null;
    } catch {
      showFeedbackModal({
        title: "Upload failed",
        message: "Failed to upload the proof photo.",
        variant: "danger",
      });
      return null;
    } finally {
      setUploading(false);
    }
  };

  const sendNotification = async (
    userId: string,
    status: string,
    title: string,
    message: string
  ) => {
    try {
      await addDoc(collection(db, "notifications"), {
        userId,
        type: "ITEM_UPDATE",
        transactionType: trade?.type === "GIVEAWAY" ? "Give Away" : "Swap",
        status,
        postId: trade?.requestedPostId,
        tradeRequestId: trade?.id,
        title,
        message,
        isRead: false,
        createdAt: new Date(),
      });
    } catch {
      // ignore
    }
  };

  const reconcileCompletedConflicts = async (completedTrade: TradeDoc) => {
    const sameRequestedQuery = query(
      collection(db, "tradeRequests"),
      where("requestedPostId", "==", completedTrade.requestedPostId),
      where("ownerId", "==", completedTrade.ownerId)
    );

    const sameRequestedSnap = await getDocs(sameRequestedQuery);
    const sameOfferedSnap =
      completedTrade.type === "GIVEAWAY" || !completedTrade.offeredPostId
        ? null
        : await getDocs(
            query(
              collection(db, "tradeRequests"),
              where("offeredPostId", "==", completedTrade.offeredPostId),
              where("requesterId", "==", completedTrade.requesterId)
            )
          );

    const merged = new Map<string, any>();
    sameRequestedSnap.docs.forEach((snap) => {
      merged.set(snap.id, { id: snap.id, ...(snap.data() as any) });
    });
    sameOfferedSnap?.docs.forEach((snap) => {
      merged.set(snap.id, { id: snap.id, ...(snap.data() as any) });
    });

    const conflicts = Array.from(merged.values()).filter(
      (req: any) =>
        req.id !== completedTrade.id &&
        req.status !== "Cancelled" &&
        req.status !== "Completed"
    );

    await Promise.all(
      conflicts.map(async (req: any) => {
        const sameOfferedItemConflict =
          completedTrade.type !== "GIVEAWAY" &&
          !!completedTrade.offeredPostId &&
          req.offeredPostId === completedTrade.offeredPostId &&
          req.requesterId === completedTrade.requesterId;

        const reason = sameOfferedItemConflict
          ? "This request was cancelled because the offered item was already used in a completed transaction."
          : "This request was cancelled because the item is already part of a completed transaction.";

        await updateDoc(doc(db, "tradeRequests", req.id), {
          status: "Cancelled",
          updatedAt: new Date(),
          cancellationReason: reason,
          cancelledBy: completedTrade.ownerId,
          cancelledByName: "System",
          cancelSource: "Completed",
        });

        await sendNotification(
          req.requesterId,
          "Cancelled",
          "Request cancelled",
          reason
        );
      })
    );
  };

  const confirmReceive = async () => {
  if (!trade || !currentUserId) {
    showFeedbackModal({
      title: "Transaction not found",
      message: "This transaction no longer exists.",
      variant: "warning",
    });
    return;
  }

  if (answerYes === null) {
    showFeedbackModal({
      title: "Answer required",
      message: "Please select YES or NO before continuing.",
      variant: "warning",
    });
    return;
  }

  if (answerYes === true && !localPhotoUri && !yourReceivePhoto) {
    showFeedbackModal({
      title: "Proof photo required",
      message: "Please upload a proof photo before confirming this step.",
      variant: "warning",
    });
    return;
  }

  try {
    setSaving(true);

    let uploadedUrl: string | null = null;

    if (answerYes === true) {
      uploadedUrl = await uploadPhoto();
      if (!uploadedUrl) return;
    }

    const tradeRef = doc(db, "tradeRequests", tradeRequestId!);

    const result = await runTransaction(db, async (transaction) => {
      const latestSnap = await transaction.get(tradeRef);

      if (!latestSnap.exists()) {
        throw new Error("Transaction not found.");
      }

      const latestTrade = {
        id: latestSnap.id,
        ...(latestSnap.data() as any),
      } as TradeDoc;

      const update: Partial<TradeDoc> & Record<string, any> = {};

      if (answerYes === false) {
        return {
          both: false,
          update,
          updatedTrade: latestTrade,
        };
      }

      if (isOwner) {
        update.ownerReceivePhotoUrl =
          uploadedUrl ?? latestTrade.ownerReceivePhotoUrl ?? null;
        update.ownerReceiveProofType = "item";
        update.ownerConfirmedReceived = true;
      } else {
        update.requesterReceivePhotoUrl =
          uploadedUrl ?? latestTrade.requesterReceivePhotoUrl ?? null;
        update.requesterReceiveProofType = "item";
        update.requesterConfirmedReceived = true;
      }

      const finalOwnerPhoto =
        update.ownerReceivePhotoUrl ?? latestTrade.ownerReceivePhotoUrl ?? null;
      const finalRequesterPhoto =
        update.requesterReceivePhotoUrl ??
        latestTrade.requesterReceivePhotoUrl ??
        null;

      const both = !!finalOwnerPhoto && !!finalRequesterPhoto;

      if (both) {
        update.ownerConfirmedReceived = true;
        update.requesterConfirmedReceived = true;
        update.status = "Completed";
        update.lastAcknowledgedAction = "transaction_completed";
        update.lastAcknowledgedAt = new Date();
      } else {
        update.status = latestTrade.status === "Completed" ? "Completed" : "Receive";
      }

      transaction.update(tradeRef, update);

      return {
        both,
        update,
        updatedTrade: {
          ...latestTrade,
          ...update,
        } as TradeDoc,
      };
    });

    setTrade(result.updatedTrade);

    const otherId = isOwner ? result.updatedTrade.requesterId : result.updatedTrade.ownerId;

    if (answerYes === false) {
      const reporterProfile = isOwner
        ? result.updatedTrade.ownerProfile
        : result.updatedTrade.requesterProfile;
      const reporterName =
        reporterProfile?.username ||
        reporterProfile?.displayName ||
        (isOwner ? "Owner" : "Requester");
      const reportId = `receive-report-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const transactionReport = {
        id: reportId,
        type: "USER" as const,
        reportType: "transaction" as const,
        postId: null,
        reporterId: currentUserId,
        reporterUid: currentUserId,
        reportedUserId: otherId,
        reporterName,
        reportedName: otherProfile?.username || otherProfile?.displayName || "Unknown",
        category: "Receive issue reported",
        details: "The user selected NO during the receive step.",
        status: "pending" as const,
        createdAt: new Date(),
        tradeRequestId: result.updatedTrade.id,
      };

      await cancelTransactionAfterReport({
        db,
        tradeId: result.updatedTrade.id,
        report: transactionReport,
        cancelledBy: currentUserId,
        cancelledByName: reporterName,
      });

      await sendNotification(
        otherId,
        "Cancelled",
        "Transaction Cancelled",
        "The other user reported an issue during the receive step, so the transaction was cancelled."
      );

      showFeedbackModal({
        title: "Transaction cancelled",
        message:
          "You marked NO and reported an issue. This transaction was moved to cancelled.",
        variant: "warning",
        onClose: () =>
          router.replace({
            pathname: "/cancelledTransaction",
            params: { tradeRequestId: result.updatedTrade.id },
          }),
      });
      return;
    }

    await logTradeHistory(result.updatedTrade.id, {
      type: "receive_confirmed",
      title: isOwner
        ? "Owner Receive Step Submitted"
        : "Requester Receive Step Submitted",
      description: isOwner
        ? "The owner confirmed the receive step and submitted proof."
        : "The requester confirmed the receive step and submitted proof.",
      status: result.both ? "Completed" : "Receive",
      actorId: currentUserId,
      actorLabel: isOwner ? "Owner" : "Requester",
      meta: {
        proofSide: isOwner ? "owner" : "requester",
        photoUrl: uploadedUrl ?? undefined,
      },
    });

    if (result.both) {
      await logTradeHistory(result.updatedTrade.id, {
        type: "transaction_completed",
        title: "Transaction Completed",
        description:
          "Both users finished the transaction successfully.",
        status: "Completed",
      });

      await reconcileCompletedConflicts(result.updatedTrade);

      await sendNotification(
        otherId,
        "Completed",
        "Transaction Completed",
        "Transaction completed"
      );

      await sendNotification(
        currentUserId,
        "Completed",
        "Transaction Completed",
        "Transaction completed"
      );

      setLocalPhotoUri(null);

      showFeedbackModal({
        title: "Transaction completed",
        message:
          "Both users have uploaded proof photos. This transaction is now completed, and you are being directed to the completed transaction screen.",
        onClose: () =>
          router.replace({
            pathname: "/completedTransaction",
            params: { tradeRequestId: result.updatedTrade.id },
          }),
      });
    } else {
      await sendNotification(
        otherId,
        "Receive",
        "Receive Proof of Item",
        isDelivery
          ? "Proof uploaded (Delivery): parcel/item photo."
          : "Proof uploaded (Meet Up): actual item photo."
      );

      setLocalPhotoUri(null);
      showFeedbackModal({
        title: "Proof uploaded",
        message: "Your proof photo has been submitted successfully.",
      });
    }
  } catch (error: any) {
    showFeedbackModal({
      title: "Confirmation failed",
      message: error?.message || "The receive step could not be confirmed.",
      variant: "danger",
    });
  } finally {
    setSaving(false);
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

          <Text style={styles.pageTitle}>Receive Item</Text>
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
                {trade.status || "Receive"}
              </Text>
            </View>
          </View>

          <Text style={styles.summaryText}>
            {isRequester
              ? "Check if you already received the item, then confirm with proof."
              : "Check if you already handed over the item, then confirm with proof."}
          </Text>
        </View>

        <ItemSection title="Requested item" item={requestedPost} />
        <ItemSection
          title="Offered item"
          item={
            offeredPost ||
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

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {isDelivery ? "Delivery Details" : "Meet Up Details"}
          </Text>

          <View style={styles.arrangementSummaryCard}>
            {isDelivery ? (
              <>
                <Text style={styles.arrangementLabel}>
                  Method:{" "}
                  <Text style={styles.arrangementValue}>Delivery</Text>
                </Text>

                {trade.type === "SWAP" ? (
                  <>
                    <Text style={[styles.arrangementLabel, { marginTop: 8 }]}>
                      Your delivery service:{" "}
                      <Text style={styles.arrangementValue}>
                        {formatProvider(myDelivery)}
                      </Text>
                    </Text>

                    <Text style={styles.arrangementLabel}>
                      Your tracking link:{" "}
                      {myDelivery?.bookingLink ? (
                        <Text
                          style={[styles.arrangementValue, styles.linkText]}
                          onPress={() => openDeliveryLink(myDelivery.bookingLink)}
                        >
                          {myDelivery.bookingLink}
                        </Text>
                      ) : (
                        <Text style={styles.arrangementValue}>Not set</Text>
                      )}
                    </Text>

                    {!!myDelivery?.notes?.trim() && (
                      <Text style={styles.arrangementLabel}>
                        Your notes:{" "}
                        <Text style={styles.arrangementValue}>
                          {myDelivery.notes}
                        </Text>
                      </Text>
                    )}

                    <Text style={[styles.arrangementLabel, { marginTop: 10 }]}>
                      Other user delivery service:{" "}
                      <Text style={styles.arrangementValue}>
                        {formatProvider(otherDelivery)}
                      </Text>
                    </Text>

                    <Text style={styles.arrangementLabel}>
                      Other user tracking link:{" "}
                      {otherDelivery?.bookingLink ? (
                        <Text
                          style={[styles.arrangementValue, styles.linkText]}
                          onPress={() => openDeliveryLink(otherDelivery.bookingLink)}
                        >
                          {otherDelivery.bookingLink}
                        </Text>
                      ) : (
                        <Text style={styles.arrangementValue}>Not set</Text>
                      )}
                    </Text>

                    {!!otherDelivery?.notes?.trim() && (
                      <Text style={styles.arrangementLabel}>
                        Other user notes:{" "}
                        <Text style={styles.arrangementValue}>
                          {otherDelivery.notes}
                        </Text>
                      </Text>
                    )}
                  </>
                ) : (
                  <>
                    <Text style={[styles.arrangementLabel, { marginTop: 8 }]}>
                      Delivery service:{" "}
                      <Text style={styles.arrangementValue}>
                        {formatProvider(sharedDelivery || myDelivery)}
                      </Text>
                    </Text>

                    <Text style={styles.arrangementLabel}>
                      Delivery tracking link:{" "}
                      {(sharedDelivery || myDelivery)?.bookingLink ? (
                        <Text
                          style={[styles.arrangementValue, styles.linkText]}
                          onPress={() =>
                            openDeliveryLink((sharedDelivery || myDelivery)?.bookingLink)
                          }
                        >
                          {(sharedDelivery || myDelivery)?.bookingLink}
                        </Text>
                      ) : (
                        <Text style={styles.arrangementValue}>Not set</Text>
                      )}
                    </Text>

                    {!!(sharedDelivery || myDelivery)?.notes?.trim() && (
                      <Text style={styles.arrangementLabel}>
                        Notes:{" "}
                        <Text style={styles.arrangementValue}>
                          {(sharedDelivery || myDelivery)?.notes}
                        </Text>
                      </Text>
                    )}
                  </>
                )}
              </>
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
          <Text style={styles.sectionTitle}>Receive Status</Text>

          <View style={styles.confirmStatusRow}>
            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>You</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: youConfirmed ? Theme.green : Theme.red },
                ]}
              >
                {youConfirmed ? "Confirmed" : "Pending"}
              </Text>
            </View>

            <View style={styles.confirmBox}>
              <Text style={styles.confirmLabel}>Other user</Text>
              <Text
                style={[
                  styles.confirmValue,
                  { color: otherConfirmed ? Theme.green : Theme.red },
                ]}
              >
                {otherConfirmed ? "Confirmed" : "Pending"}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.stepCard}>
          <View style={styles.stepIconWrap}>
            <Ionicons name="camera-outline" size={18} color={Theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>What happens here</Text>
            <Text style={styles.stepText}>
              {isRequester
                ? "Confirm that the item reached you and upload a clear proof photo. The transaction will only complete after both users submit proof."
                : "Confirm that you already handed over the item and upload a clear proof photo. The transaction will only complete after both users submit proof."}
            </Text>
          </View>
        </View>

        {youConfirmed ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Waiting for other user</Text>
            <Text style={styles.metaText}>
              You already submitted proof. Please wait for the other user to confirm.
            </Text>

            {!!yourReceivePhoto && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.inputLabel}>Your submitted proof</Text>
                <Image source={{ uri: yourReceivePhoto }} style={styles.meetPhotoSmall} />
              </View>
            )}

            {!!otherReceivePhoto && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.inputLabel}>Other user proof</Text>
                <Image source={{ uri: otherReceivePhoto }} style={styles.meetPhotoSmall} />
              </View>
            )}
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                {isRequester ? "Did you receive the item?" : "Did you hand over the item?"}
              </Text>

              <View style={styles.yesNoRow}>
                <TouchableOpacity
                  style={[styles.answerButton, answerYes === true && styles.answerButtonActive]}
                  onPress={() => setAnswerYes(true)}
                >
                  <Text
                    style={[
                      styles.answerButtonText,
                      answerYes === true && styles.answerButtonTextActive,
                    ]}
                  >
                    YES
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.answerButton, answerYes === false && styles.answerButtonActive]}
                  onPress={() => setAnswerYes(false)}
                >
                  <Text
                    style={[
                      styles.answerButtonText,
                      answerYes === false && styles.answerButtonTextActive,
                    ]}
                  >
                    NO
                  </Text>
                </TouchableOpacity>
              </View>

              {answerYes === false && (
                <Text style={styles.metaText}>
                  If there is an issue, please coordinate with the other user through chat.
                </Text>
              )}

              {answerYes === true && (
                <View style={styles.inlineHintBox}>
                  <Ionicons name="information-circle-outline" size={16} color={Theme.primary} />
                  <Text style={styles.inlineHintText}>
                    Upload actual item photo only after the handoff or delivery is done.
                  </Text>
                </View>
              )}
            </View>

            {answerYes === true && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Upload Proof Photo</Text>
                <Text style={styles.metaText}>{proofRuleText}</Text>

                <View style={styles.photoRow}>
                  {localPhotoUri || yourReceivePhoto ? (
                    <Image
                      source={{ uri: localPhotoUri || yourReceivePhoto! }}
                      style={styles.meetPhoto}
                    />
                  ) : (
                    <View style={styles.meetPhotoPlaceholder}>
                      <Ionicons name="camera-outline" size={26} color="#aaa" />
                      <Text style={styles.photoPlaceholderText}>No photo yet</Text>
                    </View>
                  )}

                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <TouchableOpacity
                      style={styles.secondaryPinkActionButton}
                      onPress={choosePhoto}
                      disabled={saving || uploading}
                    >
                      <Text style={styles.secondaryPinkActionButtonText}>
                        {uploading ? "Uploading..." : "Add Proof Photo"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    (!localPhotoUri && !yourReceivePhoto) && styles.disabledButton,
                  ]}
                  onPress={confirmReceive}
                  disabled={uploading || saving}
                >
                  <Text style={styles.primaryButtonText}>
                    {saving ? "Saving..." : "Confirm Receive"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={showPhotoSourceModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoSourceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.headerIconButton} />
              <Text style={styles.modalTitleCentered}>Upload Proof Photo</Text>
              <TouchableOpacity
                onPress={() => setShowPhotoSourceModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={Theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalIntroText}>
              {isDelivery
                ? "Add a clear item or parcel photo for this delivery transaction."
                : "Add a clear actual item photo for this meetup transaction."}
            </Text>

            <TouchableOpacity
              style={styles.photoSourceOptionCard}
              onPress={pickProofPhotoFromCamera}
              activeOpacity={0.85}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="camera-outline" size={22} color={Theme.primary} />
              </View>
              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Camera</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Take a new proof photo now.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.photoSourceOptionCard}
              onPress={pickItemPhotoFromGallery}
              activeOpacity={0.85}
            >
              <View style={styles.photoSourceIconWrap}>
                <Ionicons name="images-outline" size={22} color={Theme.primary} />
              </View>
              <View style={styles.photoSourceTextWrap}>
                <Text style={styles.photoSourceTitle}>Gallery</Text>
                <Text style={styles.photoSourceSubtitle}>
                  Choose an existing photo from your library.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Theme.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => setShowPhotoSourceModal(false)}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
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
          <View style={[styles.modalCard, styles.feedbackModalCard]}>
            <View
              style={[
                styles.feedbackIconWrap,
                feedbackModal.variant === "danger"
                  ? styles.feedbackIconDanger
                  : feedbackModal.variant === "warning"
                  ? styles.feedbackIconWarning
                  : styles.feedbackIconPrimary,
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
                  ? styles.feedbackActionDanger
                  : feedbackModal.variant === "warning"
                  ? styles.feedbackActionWarning
                  : styles.feedbackActionPrimary,
              ]}
              onPress={closeFeedbackModal}
            >
              <Text style={styles.feedbackActionText}>
                {feedbackModal.buttonText}
              </Text>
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
  linkText: {
    color: Theme.primary,
    textDecorationLine: "underline",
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
  inlineHintBox: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    marginTop: 12,
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    padding: 10,
  },
  inlineHintText: {
    flex: 1,
    fontSize: 12,
    color: Theme.subtext,
    lineHeight: 17,
  },

  disclaimerBox: {
    marginBottom: 14,
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#F59E0B",
    padding: 12,
    borderRadius: 14,
  },
  disclaimerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#92400E",
    marginBottom: 2,
  },
  disclaimerText: {
    fontSize: 12,
    color: "#92400E",
    lineHeight: 16,
  },
  feedbackIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  feedbackIconPrimary: {
    backgroundColor: Theme.primary,
  },
  feedbackIconWarning: {
    backgroundColor: Theme.orange,
  },
  feedbackIconDanger: {
    backgroundColor: Theme.red,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: Theme.text,
    textAlign: "center",
    marginBottom: 8,
  },
  feedbackMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: Theme.subtext,
    textAlign: "center",
    marginBottom: 16,
  },
  feedbackActionButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  feedbackActionPrimary: {
    backgroundColor: Theme.primary,
  },
  feedbackActionWarning: {
    backgroundColor: Theme.orange,
  },
  feedbackActionDanger: {
    backgroundColor: Theme.red,
  },
  feedbackActionText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "rgba(0, 0, 0, 0.42)",
  },
  modalCard: {
    backgroundColor: Theme.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  feedbackModalCard: {
    alignItems: "center",
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "800",
    color: Theme.text,
  },
  modalIntroText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19,
    color: Theme.subtext,
  },
  photoSourceOptionCard: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 18,
    padding: 14,
    backgroundColor: "#FFF7FB",
  },
  photoSourceIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDE7F0",
  },
  photoSourceTextWrap: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
  },
  photoSourceTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
  },
  photoSourceSubtitle: {
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
    color: Theme.subtext,
  },
  secondaryModalButton: {
    marginTop: 16,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryModalButtonText: {
    color: Theme.text,
    fontSize: 14,
    fontWeight: "700",
  },

  yesNoRow: {
    flexDirection: "row",
    gap: 10,
  },
  proofTypeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    marginBottom: 12,
  },
  answerButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  answerButtonActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  answerButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: Theme.text,
  },
  answerButtonTextActive: {
    color: "#fff",
  },

  photoRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  meetPhoto: {
    width: 90,
    height: 90,
    borderRadius: 14,
  },
  meetPhotoSmall: {
    width: 90,
    height: 90,
    borderRadius: 14,
    marginTop: 6,
  },
  meetPhotoPlaceholder: {
    width: 90,
    height: 90,
    borderRadius: 14,
    backgroundColor: "#eee",
    justifyContent: "center",
    alignItems: "center",
  },
  photoPlaceholderText: {
    fontSize: 10,
    color: "#777",
    marginTop: 4,
  },

  inputLabel: {
    fontSize: 12,
    color: Theme.text,
    marginBottom: 6,
  },

  primaryButton: {
    backgroundColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 14,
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

  disabledButton: {
    opacity: 0.6,
  },
});
