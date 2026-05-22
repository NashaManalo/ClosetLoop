import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import ImageViewer from "react-native-image-zoom-viewer";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";
import {
  formatRestrictionCountdown,
  getTradeRestrictionState,
  isActiveTransactionStatus,
  syncItemAvailability,
  TradeRestrictionUserData,
  TO_CONFIRM_TRANSACTION_STATUSES,
} from "../src/utils/transactionRules";

const THEME = {
  pink: "#D95C74",
  mint: "#E6F4EA",
  lightPink: "#F9DDE2",
  pinkLavender: "#E9E9E9",
  green: "#4caf50",
  textDark: "#2C2C2C",
  textLight: "#fff",
  background: "#FFF7F8",
  cardBackground: "#FFFFFF",
  cardBorder: "#E9E9E9",
  textMuted: "#6F6F6F",
  textLightMuted: "#9E9E9E",
  heartActive: "#E25563",
  inactiveIcon: "#BDBDBD",
};

const OTHER_LABEL = "Other (open text box)";

const REPORT_POST_REASONS = [
  "Nudity or Sexual Content",
  "Violent or Graphic Content",
  "Scam or Fraud",
  "Dangerous Item / Illegal Activity",
  "Hate Speech or Harassment",
  "Harmful or Misleading Information",
  "Spam or Irrelevant Content",
  "Selling prohibited items",
  "Copyright Infringement",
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

function isUnavailablePost(data: any) {
  const rawStatus = String(data?.status || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");

  return (
    data?.isAvailable === false ||
    data?.isLocked === true ||
    rawStatus === "unavailable" ||
    rawStatus === "unavaiable" ||
    rawStatus === "unavailable status" ||
    rawStatus === "not available" ||
    rawStatus === "locked"
  );
}


type PostDoc = {
  id: string;
  userId?: string;
  description?: string;
  images?: string[];
  location?: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  category?: string;
  measurements?: string;
  defect?: string;
  genderFit?: string;
  extraDetails?: string;
  status?: string;
  itemTitle?: string;
  itemDescription?: string;
  otherClothingType?: string;
  customSize?: string;
  customCondition?: string;
  audience?: string;
  fit?: string;
  sizeDescription?: string;
  defectNotes?: string;
};

type UserDoc = {
  username?: string;
  displayName?: string;
  photoURL?: string;
};

function useDoubleTap(callback: () => void) {
  const lastTap = useRef(0);

  return () => {
    const now = Date.now();
    if (now - lastTap.current < 300) callback();
    lastTap.current = now;
  };
}

async function toggleLikeDoc(postId: string) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) return false;

  const q = query(
    collection(db, "likes"),
    where("userId", "==", uid),
    where("postId", "==", postId)
  );

  const snap = await getDocs(q);

  if (!snap.empty) {
    await deleteDoc(doc(db, "likes", snap.docs[0].id));
    return false;
  }

  await addDoc(collection(db, "likes"), {
    userId: uid,
    postId,
    createdAt: new Date(),
  });

  return true;
}

async function toggleSaveDoc(postId: string) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) return false;

  const q = query(
    collection(db, "saves"),
    where("userId", "==", uid),
    where("postId", "==", postId)
  );

  const snap = await getDocs(q);

  if (!snap.empty) {
    await deleteDoc(doc(db, "saves", snap.docs[0].id));
    return false;
  }

  await addDoc(collection(db, "saves"), {
    userId: uid,
    postId,
    createdAt: new Date(),
  });

  return true;
}

async function checkGiveawayLimit(uid: string) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const snap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const count = snap.docs.filter((d) => {
    const trade = d.data() as any;
    const createdAt = trade?.createdAt?.toDate?.() ?? trade?.createdAt ?? null;
    const isGiveaway =
      trade?.type === "GIVEAWAY" || trade?.transactionType === "Give Away";
    const isQualifiedStatus =
      trade?.status === "Arrange Meet-Up" ||
      trade?.status === "Arrange Meet Up";

    return (
      isGiveaway &&
      isQualifiedStatus &&
      createdAt instanceof Date &&
      createdAt >= sevenDaysAgo
    );
  }).length;

  return count >= 2;
}

async function evaluateRequestedItemState(postId: string) {
  const state = await syncItemAvailability(postId);

  return {
    hasToConfirm: state.hasToConfirm,
    hasLockedTransaction: state.hasLockedTransaction,
  };
}

async function evaluateOfferedItemState(postId: string) {
  const state = await syncItemAvailability(postId);
  let warningMessage = "";
  let transactionStatus = "";
  let transactionType = "";
  let createdText = "";

  const firstPendingTrade = state.trades.find((trade) =>
    TO_CONFIRM_TRANSACTION_STATUSES.has(String(trade.status || ""))
  );

  if (firstPendingTrade) {
    transactionStatus = String(firstPendingTrade.status || "To Confirm");
    transactionType = "Transaction";
    warningMessage = `This item already has an earlier transaction in ${transactionStatus} status. Are you sure you want to continue?`;
  }

  return {
    hasToConfirm: state.hasToConfirm,
    hasLockedTransaction: state.hasLockedTransaction,
    warningMessage,
    transactionStatus,
    transactionType,
    createdText,
  };
}

async function createGiveawayRequest(
  postId: string,
  ownerId: string
): Promise<boolean> {
  const uid = getAuth().currentUser?.uid;

  if (!uid) {
    Alert.alert("Error", "Please login.");
    return false;
  }

  if (uid === ownerId) {
    Alert.alert("Not allowed", "You cannot request your own item.");
    return false;
  }

  const limit = await checkGiveawayLimit(uid);

  if (limit) {
    Alert.alert(
      "Limit reached",
      "You can only receive up to 2 giveaway items per week."
    );
    return false;
  }

  const existingRequesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const alreadyRequested = existingRequesterSnap.docs.some((d) => {
    const t = d.data() as any;

    return t.requestedPostId === postId && isActiveTransactionStatus(t.status);
  });

  if (alreadyRequested) {
    Alert.alert(
      "You already sent a giveaway request for this item.",
      "Check your notifications for updates."
    );
    return false;
  }

  const targetState = await syncItemAvailability(postId);

  if (targetState.isBlockedForNewRequests) {
    Alert.alert(
      "Item unavailable",
      "This item already has a confirmed transaction and is no longer available."
    );
    return false;
  }

  const now = new Date();

  const tradeRef = await addDoc(collection(db, "tradeRequests"), {
    requesterId: uid,
    ownerId,
    requestedPostId: postId,
    offeredPostId: null,
    type: "GIVEAWAY",
    transactionType: "Give Away",
    status: "To Confirm",
    createdAt: now,
    updatedAt: now,
  });

  await addDoc(collection(db, "notifications"), {
    userId: ownerId,
    type: "ITEM_UPDATE",
    transactionType: "Give Away",
    status: "To Confirm",
    postId,
    interestedId: uid,
    tradeRequestId: tradeRef.id,
    title: "New giveaway request",
    message:
  "Someone wants to swap with your item. Please check Notifications for updates.",
    isRead: false,
    createdAt: now,
  });

  return true;
}

async function createSwapRequest(
  postId: string,
  ownerId: string,
  offeredPostId: string
): Promise<boolean> {
  const uid = getAuth().currentUser?.uid;

  if (!uid) {
    Alert.alert("Error", "Please login.");
    return false;
  }

  if (uid === ownerId) {
    Alert.alert("Not allowed", "You cannot request your own item.");
    return false;
  }

  if (postId === offeredPostId) {
    Alert.alert("Invalid swap", "You cannot swap the same item with itself.");
    return false;
  }

  const existingRequesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const hasDuplicate = existingRequesterSnap.docs.some((d) => {
    const t = d.data() as any;

    if (!isActiveTransactionStatus(t.status)) return false;
    if (t.requestedPostId === postId && t.offeredPostId === offeredPostId)
      return true;
    if (t.requestedPostId === postId) return true;

    return false;
  });

  if (hasDuplicate) {
    Alert.alert(
      "Request already exists",
      "You already have an active request for this item."
    );
    return false;
  }

  const offeredState = await syncItemAvailability(offeredPostId);

  if (offeredState.isBlockedForNewRequests) {
    Alert.alert(
      "Swap item unavailable",
      "Your selected swap item is already in Arrange Meet-Up or a later transaction stage, so it is now locked and cannot be used in another transaction."
    );
    return false;
  }

  const targetState = await syncItemAvailability(postId);

  if (targetState.isBlockedForNewRequests) {
    Alert.alert("Item unavailable", "This item is no longer available for swap.");
    return false;
  }

  const now = new Date();

  const tradeRef = await addDoc(collection(db, "tradeRequests"), {
    requesterId: uid,
    ownerId,
    requestedPostId: postId,
    offeredPostId,
    type: "SWAP",
    status: "To Confirm",
    createdAt: now,
    updatedAt: now,
  });

  await addDoc(collection(db, "notifications"), {
    userId: ownerId,
    type: "ITEM_UPDATE",
    transactionType: "Swap",
    status: "To Confirm",
    postId,
    interestedId: uid,
    tradeRequestId: tradeRef.id,
    title: "New swap request",
    message: "Someone wants to swap with your item. Please check Notifications for updates.",
    isRead: false,
    createdAt: now,
  });

  return true;
}

export default function SearchPostDetail() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const uid = getAuth().currentUser?.uid || null;
  const imageSize = width;

  const [post, setPost] = useState<PostDoc | null>(null);
  const [owner, setOwner] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const [imageIndex, setImageIndex] = useState(0);
  const [showZoom, setShowZoom] = useState(false);

  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [saveCount, setSaveCount] = useState(0);

  const [showFullDesc, setShowFullDesc] = useState(false);

  const [showInterestModal, setShowInterestModal] = useState(false);
  const [showSwapSelectModal, setShowSwapSelectModal] = useState(false);
  const [mySwapPosts, setMySwapPosts] = useState<PostDoc[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [selectedOfferedPostId, setSelectedOfferedPostId] =
    useState<string | null>(null);

  const [showReportOptions, setShowReportOptions] = useState(false);
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<"post" | "user" | null>(null);
  const [showCustomReasonModal, setShowCustomReasonModal] = useState(false);
  const [customReason, setCustomReason] = useState("");

  const [confirmConfig, setConfirmConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    confirmVariant?: "primary" | "danger";
    detailCard?: {
      imageUri?: string;
      title?: string;
      subtitle?: string;
      metaLines?: string[];
    } | null;
    onConfirm?: (() => void | Promise<void>) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmVariant: "primary",
    detailCard: null,
    onConfirm: null,
  });
  const [showRestrictionModal, setShowRestrictionModal] = useState(false);
  const [restrictionMessage, setRestrictionMessage] = useState("");
  const [restrictionDetails, setRestrictionDetails] = useState("");
  const [restrictionEndsAt, setRestrictionEndsAt] = useState<number | null>(null);

  const closeRestrictionModal = () => {
    setShowRestrictionModal(false);
    setRestrictionMessage("");
    setRestrictionDetails("");
    setRestrictionEndsAt(null);
  };

  const showTradeRestrictionNotice = (
    tradeRestrictionState: ReturnType<typeof getTradeRestrictionState>
  ) => {
    setShowInterestModal(false);
    setShowSwapSelectModal(false);
    setRestrictionMessage(
      "You are temporarily restricted from starting transactions."
    );
    setRestrictionDetails(
      [
        tradeRestrictionState.reasonText
          ? `Reason: ${tradeRestrictionState.reasonText}`
          : "",
        tradeRestrictionState.endsAtText
          ? `Ends at: ${tradeRestrictionState.endsAtText}`
          : "",
        tradeRestrictionState.countdownText
          ? `Restriction ends in: ${tradeRestrictionState.countdownText}`
          : "",
      ]
        .filter(Boolean)
        .join("\n") || "Your transaction access is currently restricted."
    );
    setRestrictionEndsAt(tradeRestrictionState.endsAtMs);
    setShowRestrictionModal(true);
  };

  const ensureTransactionsAllowed = async () => {
    if (!uid) {
      Alert.alert("Login required", "Please log in first.");
      return false;
    }

    try {
      const userSnap = await getDoc(doc(db, "users", uid));
      const tradeRestrictionState = getTradeRestrictionState(
        userSnap.data() as TradeRestrictionUserData | undefined
      );

      if (tradeRestrictionState.isRestricted) {
        showTradeRestrictionNotice(tradeRestrictionState);
        return false;
      }

      return true;
    } catch (error) {
      console.log("Transaction restriction check error:", error);
      Alert.alert("Error", "Unable to check restriction. Please try again.");
      return false;
    }
  };

  useEffect(() => {
    if (!showRestrictionModal || !restrictionEndsAt) return;

    const syncRestrictionCountdown = () => {
      const remainingMs = Math.max(restrictionEndsAt - Date.now(), 0);

      if (remainingMs <= 0) {
        closeRestrictionModal();
        return;
      }

      setRestrictionDetails(
        `Restriction ends in: ${formatRestrictionCountdown(restrictionEndsAt)}`
      );
    };

    syncRestrictionCountdown();
    const intervalId = setInterval(syncRestrictionCountdown, 1000);

    return () => clearInterval(intervalId);
  }, [showRestrictionModal, restrictionEndsAt]);

  useEffect(() => {
    loadPost();
  }, [postId]);

  async function loadPost() {
    try {
      setLoading(true);

      if (!postId) {
        setPost(null);
        return;
      }

      const snap = await getDoc(doc(db, "posts", postId));

      if (!snap.exists()) {
        setPost(null);
        return;
      }

      const p = {
        id: snap.id,
        ...(snap.data() as any),
      };

      setPost(p);

      if (p.userId) {
        const ownerSnap = await getDoc(doc(db, "users", p.userId));
        setOwner(ownerSnap.exists() ? (ownerSnap.data() as UserDoc) : null);
      }

      const [allLikeSnap, allSaveSnap] = await Promise.all([
        getDocs(query(collection(db, "likes"), where("postId", "==", p.id))),
        getDocs(query(collection(db, "saves"), where("postId", "==", p.id))),
      ]);

      setLikeCount(allLikeSnap.size);
      setSaveCount(allSaveSnap.size);

      if (uid) {
        const [myLikeSnap, mySaveSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, "likes"),
              where("userId", "==", uid),
              where("postId", "==", p.id)
            )
          ),
          getDocs(
            query(
              collection(db, "saves"),
              where("userId", "==", uid),
              where("postId", "==", p.id)
            )
          ),
        ]);

        setLiked(!myLikeSnap.empty);
        setSaved(!mySaveSnap.empty);
      }
    } catch (e) {
      console.log("searchPostDetail loadPost error:", e);
      Alert.alert("Error", "Failed to load post.");
    } finally {
      setLoading(false);
    }
  }

  const doubleTap = useDoubleTap(async () => {
    if (!post || liked) return;

    await toggleLikeDoc(post.id);
    setLiked(true);
    setLikeCount((prev) => prev + 1);
  });

  const loadMySwapItems = async () => {
    if (!uid) return;

    try {
      setMyPostsLoading(true);

      const snap = await getDocs(
        query(collection(db, "posts"), where("userId", "==", uid))
      );

      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }));

      const mySwapOnly = items.filter((p) =>
        (p.category || "").toLowerCase().includes("swap")
      );

      const ids = mySwapOnly.map((i) => i.id);

      if (ids.length === 0) {
        setMySwapPosts([]);
        return;
      }

      const BUSY_STATUSES = new Set([
        "Arrange Meet-Up",
        "Arrange Meet Up",
        "Receive",
        "Completed",
      ]);

      const chunk = <T,>(arr: T[], size: number) => {
        const out: T[][] = [];
        for (let i = 0; i < arr.length; i += size) {
          out.push(arr.slice(i, i + size));
        }
        return out;
      };

      const idChunks = chunk(ids, 10);

      const tradeSnaps = await Promise.all(
        idChunks.flatMap((c) => [
          getDocs(
            query(collection(db, "tradeRequests"), where("offeredPostId", "in", c))
          ),
          getDocs(
            query(
              collection(db, "tradeRequests"),
              where("requestedPostId", "in", c)
            )
          ),
        ])
      );

      const busyIds = new Set<string>();

      tradeSnaps.forEach((ts) => {
        ts.docs.forEach((docu) => {
          const t = docu.data() as any;
          if (!BUSY_STATUSES.has(t.status)) return;

          if (t.offeredPostId) busyIds.add(t.offeredPostId);
          if (t.requestedPostId) busyIds.add(t.requestedPostId);
        });
      });

      setMySwapPosts(mySwapOnly.filter((p) => !busyIds.has(p.id)));
    } catch (e) {
      console.log("searchPostDetail loadMySwapItems error:", e);
      Alert.alert("Error", "Failed to load swap items.");
    } finally {
      setMyPostsLoading(false);
    }
  };

  const continueSwapRequest = async () => {
    if (!post || !selectedOfferedPostId || !post.userId) return;
    if (!(await ensureTransactionsAllowed())) return;

    const success = await createSwapRequest(
      post.id,
      post.userId,
      selectedOfferedPostId
    );

    if (success) {
      setShowSwapSelectModal(false);
      setSelectedOfferedPostId(null);

      openConfirmModal({
        title: "Swap Request Sent",
        message: "Your swap request has been sent successfully.",
        confirmText: "OK",
        confirmVariant: "primary",
        onConfirm: async () => {},
      });
    }
  };

  const continueGiveawayRequest = async () => {
    if (!post || !post.userId) return;
    if (!(await ensureTransactionsAllowed())) return;

    const success = await createGiveawayRequest(post.id, post.userId);

    if (success) {
      openConfirmModal({
        title: "Giveaway Request Sent",
        message: "Your giveaway request has been sent successfully.",
        confirmText: "OK",
        confirmVariant: "primary",
        onConfirm: async () => {},
      });
    }
  };

  const runRequestedItemGuard = async (proceed: () => Promise<void>) => {
    if (!post) return;

    const latestPostSnap = await getDoc(doc(db, "posts", post.id));

    if (latestPostSnap.exists()) {
      const latestPost = latestPostSnap.data() as any;

      if (isUnavailablePost(latestPost)) {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                status: latestPost.status || "Unavailable",
                isAvailable: latestPost.isAvailable,
                isLocked: latestPost.isLocked,
              }
            : prev
        );

        openConfirmModal({
          title: "Item Unavailable",
          message: "This item is no longer available for swap or giveaway.",
          confirmText: "OK",
          confirmVariant: "danger",
          onConfirm: async () => {},
        });
        return;
      }
    }

    const state = await evaluateRequestedItemState(post.id);

    if (state.hasLockedTransaction) {
      openConfirmModal({
        title: "Item Unavailable",
        message:
          "This item already has a confirmed arranged transaction and is no longer available for another request.",
        confirmText: "OK",
        confirmVariant: "danger",
        onConfirm: async () => {},
      });
      return;
    }

    if (state.hasToConfirm) {
      return openConfirmModal({
        title: "Warning",
        message:
          "This item already has a pending to-confirm transaction. You can still send another request, but the owner may choose another request first. Do you want to continue?",
        confirmText: "Yes, Continue",
        confirmVariant: "danger",
        onConfirm: proceed,
      });
    }

    return proceed();
  };

  const runSwapOfferedItemGuard = async (proceed: () => Promise<void>) => {
    if (!selectedOfferedPostId) {
      return Alert.alert("Select one", "Choose a swap item.");
    }

    const offeredState = await evaluateOfferedItemState(selectedOfferedPostId);

    if (offeredState.hasLockedTransaction) {
      return Alert.alert(
        "Swap item locked",
        "This swap item is already in Arrange Meet-Up or a later transaction stage, so it is locked and cannot be used again."
      );
    }

    if (offeredState.hasToConfirm) {
      const selectedOfferedPost = mySwapPosts.find(
        (item) => item.id === selectedOfferedPostId
      );

      return openConfirmModal({
        title: "Warning",
        message:
          offeredState.warningMessage ||
          "This item already has an earlier To Confirm transaction. Are you sure you want to continue?",
        confirmText: "Yes, Continue",
        confirmVariant: "danger",
        detailCard: {
          imageUri: selectedOfferedPost?.images?.[0] || "",
          title: selectedOfferedPost?.clothingType || "Your swap item",
          subtitle: [
            selectedOfferedPost?.size ? `Size: ${selectedOfferedPost.size}` : null,
            selectedOfferedPost?.condition
              ? `Condition: ${selectedOfferedPost.condition}`
              : null,
          ]
            .filter(Boolean)
            .join(" • "),
          metaLines: [
            offeredState.transactionType
              ? `Earlier transaction: ${offeredState.transactionType}`
              : null,
            offeredState.transactionStatus
              ? `Status: ${offeredState.transactionStatus}`
              : null,
            offeredState.createdText ? `Created: ${offeredState.createdText}` : null,
            selectedOfferedPost?.category
              ? `Category: ${selectedOfferedPost.category}`
              : null,
            selectedOfferedPost?.description
              ? `Details: ${selectedOfferedPost.description}`
              : null,
          ].filter(Boolean) as string[],
        },
        onConfirm: proceed,
      });
    }

    return proceed();
  };

  const handleChooseSwap = async () => {
    setShowInterestModal(false);
    if (!(await ensureTransactionsAllowed())) return;
    await loadMySwapItems();
    setShowSwapSelectModal(true);
  };

  const handleChooseGive = async () => {
    setShowInterestModal(false);
    if (!(await ensureTransactionsAllowed())) return;
    await runRequestedItemGuard(continueGiveawayRequest);
  };

  const handleConfirmSwap = async () => {
    await runSwapOfferedItemGuard(continueSwapRequest);
  };

  async function submitReport(finalReason: string) {
    if (!uid) return Alert.alert("Error", "Please login first.");
    if (!post?.userId) return Alert.alert("Error", "Reported user not found.");

    const now = new Date();

    const reporterSnap = await getDoc(doc(db, "users", uid));
    const reporterName = reporterSnap.exists()
      ? (reporterSnap.data() as any).username || "Unknown"
      : "Unknown";

    const reportedSnap = await getDoc(doc(db, "users", post.userId));
    const reportedName = reportedSnap.exists()
      ? (reportedSnap.data() as any).username || "Unknown"
      : "Unknown";

    const reportPayload = {
      id: `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: reportTarget === "post" ? ("POST" as const) : ("USER" as const),
      postId: reportTarget === "post" ? post.id : null,
      reporterId: uid,
      reporterUid: uid,
      reportedUserId: post.userId,
      reporterName,
      reportedName,
      category: finalReason,
      details: finalReason,
      status: "pending" as const,
      createdAt: now,
      sourceScreen: "home" as const,
    };

    try {
      await submitReportToReportsCollection({
        db,
        report: reportPayload,
      });
    } catch (error: any) {
      if (error?.code !== "permission-denied") {
        throw error;
      }

      console.log("submitReport fallback: saving to submittedReports", error);
      await saveSubmittedReportToUser({
        db,
        userId: uid,
        report: reportPayload,
      });
    }

    setShowReasonModal(false);
    setShowCustomReasonModal(false);
    setShowReportOptions(false);
    setCustomReason("");
    setReportTarget(null);

    Alert.alert(
      "Report submitted",
      reportTarget === "user"
        ? "This user has been reported."
        : "This post has been reported."
    );
  }

  function handleSelectReason(reason: string) {
    if (reason === OTHER_LABEL) {
      setShowReasonModal(false);
      setShowCustomReasonModal(true);
      return;
    }

    setShowReasonModal(false);

    openConfirmModal({
      title: reportTarget === "user" ? "Report User" : "Report Post",
      message:
        reportTarget === "user"
          ? "Are you sure you want to report this user?"
          : "Are you sure you want to report this post?",
      confirmText: "Report",
      confirmVariant: "danger",
      onConfirm: () => submitReport(reason),
    });
  }

  function submitCustomReason() {
    const finalReason = customReason.trim();

    if (!finalReason) {
      Alert.alert("Missing reason", "Please enter a report reason.");
      return;
    }

    setShowCustomReasonModal(false);

    openConfirmModal({
      title: reportTarget === "user" ? "Report User" : "Report Post",
      message:
        reportTarget === "user"
          ? "Are you sure you want to report this user?"
          : "Are you sure you want to report this post?",
      confirmText: "Report",
      confirmVariant: "danger",
      onConfirm: () => submitReport(finalReason),
    });
  }

  function closeConfirmModal() {
    setConfirmConfig((prev) => ({
      ...prev,
      visible: false,
      detailCard: null,
      onConfirm: null,
    }));
  }

  function openConfirmModal(config: {
    title: string;
    message: string;
    confirmText: string;
    confirmVariant?: "primary" | "danger";
    detailCard?: {
      imageUri?: string;
      title?: string;
      subtitle?: string;
      metaLines?: string[];
    } | null;
    onConfirm: () => void | Promise<void>;
  }) {
    setConfirmConfig({
      visible: true,
      title: config.title,
      message: config.message,
      confirmText: config.confirmText,
      confirmVariant: config.confirmVariant || "primary",
      detailCard: config.detailCard || null,
      onConfirm: config.onConfirm,
    });
  }

  async function handleModalConfirm() {
    const action = confirmConfig.onConfirm;
    closeConfirmModal();

    if (action) {
      await action();
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.pink} />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={styles.center}>
        <Text style={{ color: THEME.textDark }}>Post not found.</Text>
      </View>
    );
  }

  const images = post.images || [];
  const category = post.category?.toLowerCase() || "";
  const isSwapPost = category.includes("swap");
  const isGiveawayPost = category.includes("give");

  const displayClothingType =
    post.clothingType === "Other"
      ? post.otherClothingType || "Other"
      : post.clothingType || "N/A";

  const itemTitle = post.itemTitle || displayClothingType || "Clothing item";
  const desc = post.description || post.itemDescription || "";
  const shortDesc =
    desc.length > 120 ? desc.slice(0, 120).trim() + "..." : desc;

  const itemSize = post.size || post.customSize || "N/A";

  const itemCondition =
    post.condition === "Other"
      ? post.customCondition || "Other"
      : post.condition || post.customCondition || "N/A";

  const itemAudience = post.audience || post.genderFit || "";
  const itemMeasurements = post.sizeDescription || post.measurements || "";
  const itemDefects = post.defectNotes || post.defect || "";

  const hasDescriptionSeeMore = desc.length > 120;

  const hasMoreDetails =
    !!itemTitle ||
    !!post.category ||
    !!displayClothingType ||
    !!itemSize ||
    !!itemCondition ||
    !!itemAudience ||
    !!post.fit ||
    !!itemMeasurements ||
    !!itemDefects ||
    !!post.extraDetails ||
    !!post.location;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={26} color={THEME.textDark} />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Post</Text>

        <View style={styles.backBtn} />
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        <View style={styles.feedItem}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={() =>
                post.userId &&
                router.push({
                  pathname: "/homeUserProfile",
                  params: { userId: post.userId },
                })
              }
              style={styles.userRow}
            >
              {owner?.photoURL ? (
                <Image source={{ uri: owner.photoURL }} style={styles.profileImage} />
              ) : (
                <View style={styles.profileFallback}>
                  <Ionicons name="person" size={18} color={THEME.pink} />
                </View>
              )}

              <View style={{ flexShrink: 1 }}>
                <Text style={styles.username}>
                  {owner?.username || owner?.displayName || "User"}
                </Text>

                <Text style={styles.locationText}>
                  {post.location || "Unknown"}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={styles.headerRight}>
              {!!post.category && (
                <View
                  style={[
                    styles.categoryBadge,
                    {
                      backgroundColor: isGiveawayPost ? THEME.pink : THEME.green,
                    },
                  ]}
                >
                  <Text style={styles.categoryText}>{post.category}</Text>
                </View>
              )}

              <TouchableOpacity onPress={() => setShowReportOptions(true)}>
                <Ionicons
                  name="ellipsis-vertical"
                  size={20}
                  color={THEME.textMuted}
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={{ position: "relative" }}>
            <Pressable onPressOut={doubleTap} onLongPress={() => setShowZoom(true)}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={(e) =>
                  setImageIndex(
                    Math.round(e.nativeEvent.contentOffset.x / imageSize)
                  )
                }
                scrollEventThrottle={16}
              >
                {images.length > 0 ? (
                  images.map((img, i) => (
                    <Image
                      key={`${img}-${i}`}
                      source={{ uri: img }}
                      style={{
                        width: imageSize,
                        height: imageSize,
                        backgroundColor: THEME.inactiveIcon,
                      }}
                    />
                  ))
                ) : (
                  <View
                    style={[
                      styles.noImageBox,
                      {
                        width: imageSize,
                        height: imageSize,
                      },
                    ]}
                  >
                    <Ionicons
                      name="image-outline"
                      size={42}
                      color={THEME.textLightMuted}
                    />
                    <Text style={styles.noImageText}>No image</Text>
                  </View>
                )}
              </ScrollView>
            </Pressable>

            {images.length > 0 && (
              <View style={styles.counterBox}>
                <Text style={styles.counterText}>
                  {imageIndex + 1}/{images.length}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.detailsBox}>
            <Text style={styles.itemTitleText}>{itemTitle}</Text>

            {!!desc && (
              <Text style={styles.description}>
                {showFullDesc ? desc : shortDesc}
              </Text>
            )}

            <Text style={styles.metaText}>
              👕 {displayClothingType} · 📏 {itemSize} · 🧵 {itemCondition}
            </Text>

            {(hasDescriptionSeeMore || hasMoreDetails) && (
              <>
                <TouchableOpacity
                  onPress={() => setShowFullDesc((prev) => !prev)}
                >
                  <Text style={styles.seeMoreText}>
                    {showFullDesc ? "See less" : "See more"}
                  </Text>
                </TouchableOpacity>

                {showFullDesc && hasMoreDetails && (
                  <View style={styles.moreDetailsBox}>
                    {!!itemTitle && (
                      <Text style={styles.extraText}>Title: {itemTitle}</Text>
                    )}

                    {!!post.category && (
                      <Text style={styles.extraText}>
                        Category: {post.category}
                      </Text>
                    )}

                    {!!displayClothingType && displayClothingType !== "N/A" && (
                      <Text style={styles.extraText}>
                        Type: {displayClothingType}
                      </Text>
                    )}

                    {!!itemSize && itemSize !== "N/A" && (
                      <Text style={styles.extraText}>Size: {itemSize}</Text>
                    )}

                    {!!itemCondition && itemCondition !== "N/A" && (
                      <Text style={styles.extraText}>
                        Condition: {itemCondition}
                      </Text>
                    )}

                    {!!itemAudience && (
                      <Text style={styles.extraText}>
                        Audience: {itemAudience}
                      </Text>
                    )}

                    {!!post.fit && (
                      <Text style={styles.extraText}>
                        Fit / Style: {post.fit}
                      </Text>
                    )}

                    {!!itemMeasurements && (
                      <Text style={styles.extraText}>
                        Measurements: {itemMeasurements}
                      </Text>
                    )}

                    {!!itemDefects &&
                      itemDefects.trim() !== "" &&
                      itemDefects !== "N/A" && (
                        <Text style={styles.extraText}>
                          Defects: {itemDefects}
                        </Text>
                      )}

                    {!!post.extraDetails && (
                      <Text style={styles.extraText}>
                        Extra Details: {post.extraDetails}
                      </Text>
                    )}

                    {!!post.location && (
                      <Text style={styles.extraText}>
                        Location: {post.location}
                      </Text>
                    )}
                  </View>
                )}
              </>
            )}

            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={async () => {
                  if (!uid) {
                    Alert.alert("Login required", "Please log in first.");
                    return;
                  }

                  const nextLiked = !liked;
                  await toggleLikeDoc(post.id);
                  setLiked(nextLiked);
                  setLikeCount((prev) =>
                    Math.max(0, prev + (nextLiked ? 1 : -1))
                  );
                }}
                style={styles.actionButton}
              >
                <Ionicons
                  name={liked ? "heart" : "heart-outline"}
                  size={24}
                  color={liked ? THEME.heartActive : THEME.inactiveIcon}
                />

                <Text style={styles.actionCountText}>{likeCount}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  if (!uid) {
                    Alert.alert("Login required", "Please log in first.");
                    return;
                  }

                  const nextSaved = !saved;
                  await toggleSaveDoc(post.id);
                  setSaved(nextSaved);
                  setSaveCount((prev) =>
                    Math.max(0, prev + (nextSaved ? 1 : -1))
                  );
                }}
                style={styles.actionButton}
              >
                <Ionicons
                  name={saved ? "bookmark" : "bookmark-outline"}
                  size={24}
                  color={saved ? THEME.pink : THEME.inactiveIcon}
                />

                <Text style={styles.actionCountText}>{saveCount}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tradeBtn,
                  isUnavailablePost(post) && styles.tradeBtnDisabled,
                ]}
                onPress={async () => {
                  if (!(await ensureTransactionsAllowed())) return;

                  await runRequestedItemGuard(async () => {
                    setShowInterestModal(true);
                  });
                }}
              >
                <Ionicons name="swap-horizontal" size={20} color="#fff" />
                <Text style={styles.tradeText}>
  {isUnavailablePost(post) ? "Unavailable" : "I'm Interested"}
</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={showZoom}
        transparent
        animationType="fade"
        onRequestClose={() => setShowZoom(false)}
      >
        <ImageViewer
          imageUrls={images.map((img) => ({ url: img }))}
          index={imageIndex}
          enableSwipeDown
          onSwipeDown={() => setShowZoom(false)}
          saveToLocalByLongPress={false}
        />

        <TouchableOpacity
          onPress={() => setShowZoom(false)}
          style={styles.zoomCloseBtn}
        >
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={showRestrictionModal}
        transparent
        animationType="fade"
        onRequestClose={closeRestrictionModal}
      >
        <View style={styles.restrictionModalOverlay}>
          <View style={styles.restrictionModalCard}>
            <View style={styles.restrictionIconWrap}>
              <Ionicons name="lock-closed-outline" size={26} color={THEME.pink} />
            </View>

            <Text style={styles.restrictionKicker}>Restriction Notice</Text>
            <Text style={styles.restrictionTitle}>Restriction Notice</Text>
            <Text style={styles.restrictionMessage}>{restrictionMessage}</Text>

            <View style={styles.restrictionDetailsBox}>
              <Text style={styles.restrictionDetailsLabel}>Details</Text>
              <Text style={styles.restrictionDetailsText}>
                {restrictionDetails || "No additional restriction details were provided."}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.restrictionCloseButton}
              onPress={closeRestrictionModal}
            >
              <Text style={styles.restrictionCloseButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showInterestModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>What would you like to do?</Text>

            {isSwapPost && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseSwap}>
                <Text style={styles.modalBtnText}>Swap with my item</Text>
              </TouchableOpacity>
            )}

            {isGiveawayPost && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseGive}>
                <Text style={styles.modalBtnText}>Receive as giveaway</Text>
              </TouchableOpacity>
            )}

            {!isSwapPost && !isGiveawayPost && (
              <Text style={styles.emptyModalText}>
                This post category is not available for requests.
              </Text>
            )}

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setShowInterestModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showSwapSelectModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: "75%" }]}>
            <Text style={styles.modalTitle}>Choose your swap item</Text>

            {myPostsLoading ? (
              <ActivityIndicator size="large" color={THEME.pink} />
            ) : mySwapPosts.length === 0 ? (
              <>
                <Text style={styles.emptyModalText}>You have no swap items.</Text>

                <TouchableOpacity
                  style={styles.modalBtn}
                  onPress={() => {
                    setShowSwapSelectModal(false);
                    router.push("/addPost");
                  }}
                >
                  <Text style={styles.modalBtnText}>Add Swap Item</Text>
                </TouchableOpacity>
              </>
            ) : (
              <FlatList
                data={mySwapPosts}
                keyExtractor={(i) => i.id}
                style={{ marginBottom: 10 }}
                renderItem={({ item }) => {
                  const selected = selectedOfferedPostId === item.id;

                  return (
                    <TouchableOpacity
                      style={[
                        styles.myPostItem,
                        selected && styles.myPostItemSelected,
                      ]}
                      onPress={() => setSelectedOfferedPostId(item.id)}
                    >
                      <Image
                        source={{ uri: item.images?.[0] }}
                        style={styles.myPostImage}
                      />

                      <View style={{ flex: 1 }}>
                        <Text style={styles.myPostTitle}>
                          {item.itemTitle || item.clothingType || "Item"}
                        </Text>

                        <Text style={styles.myPostMeta}>
                          Size: {item.size || "-"} • Condition:{" "}
                          {item.condition || "-"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                }}
              />
            )}

            {mySwapPosts.length > 0 && !myPostsLoading && (
              <TouchableOpacity
                style={[styles.modalBtn, { marginTop: 10 }]}
                onPress={handleConfirmSwap}
              >
                <Text style={styles.modalBtnText}>Send Swap Request</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setShowSwapSelectModal(false)}
            >
              <Text style={styles.modalCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showReportOptions} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.reportModalBox}>
            <View style={styles.reportModalHeaderRow}>
              <View style={styles.reportHeaderSpacer} />
              <Text style={styles.reportModalTitle}>Report</Text>
              <TouchableOpacity
                onPress={() => setShowReportOptions(false)}
                style={styles.reportCloseButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setReportTarget("post");
                setShowReportOptions(false);
                setShowReasonModal(true);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="document-text-outline" size={20} color={THEME.pink} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report Post</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Report inappropriate item details or content
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setReportTarget("user");
                setShowReportOptions(false);
                setShowReasonModal(true);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="person-outline" size={20} color={THEME.pink} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report User</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Report suspicious or inappropriate behavior
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reportSecondaryButton}
              onPress={() => setShowReportOptions(false)}
            >
              <Text style={styles.reportSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showReasonModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.reportModalBox, { maxHeight: "78%" }]}>
            <View style={styles.reportModalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowReasonModal(false);
                  setShowReportOptions(true);
                }}
                style={styles.reportCloseButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>

              <Text style={styles.reportModalTitle}>
                {reportTarget === "user" ? "Report User" : "Report Post"}
              </Text>

              <TouchableOpacity
                onPress={() => setShowReasonModal(false)}
                style={styles.reportCloseButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportModalSubtitle}>
              Choose the reason that best describes the issue.
            </Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              {(reportTarget === "user"
                ? REPORT_USER_REASONS
                : REPORT_POST_REASONS
              ).map((reason, i) => (
                <TouchableOpacity
                  key={String(reason) + '-' + i}
                  style={styles.reportReasonCard}
                  onPress={() => handleSelectReason(reason)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.reportReasonText}>{reason}</Text>
                  <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.reportSecondaryButton}
              onPress={() => setShowReasonModal(false)}
            >
              <Text style={styles.reportSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showCustomReasonModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.reportModalBox}>
            <View style={styles.reportModalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setShowReasonModal(true);
                }}
                style={styles.reportCloseButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>

              <Text style={styles.reportModalTitle}>Tell us more</Text>

              <TouchableOpacity
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setCustomReason("");
                }}
                style={styles.reportCloseButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportModalSubtitle}>
              Add details so the admin can review the report properly.
            </Text>

            <TextInput
              placeholder="Type your reason..."
              placeholderTextColor={THEME.textLightMuted}
              value={customReason}
              onChangeText={setCustomReason}
              multiline
              style={styles.customReasonInput}
            />

            <View style={styles.reportActionRow}>
              <TouchableOpacity
                style={styles.reportHalfSecondaryButton}
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setShowReasonModal(true);
                }}
              >
                <Text style={styles.reportSecondaryButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.reportSubmitButton}
                onPress={submitCustomReason}
              >
                <Text style={styles.reportSubmitButtonText}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={confirmConfig.visible}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmModal}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <View
              style={[
                styles.confirmIconWrap,
                confirmConfig.confirmVariant === "danger"
                  ? styles.confirmIconDanger
                  : styles.confirmIconPrimary,
              ]}
            >
              <Ionicons
                name={
                  confirmConfig.confirmVariant === "danger"
                    ? "warning-outline"
                    : "help-outline"
                }
                size={24}
                color={THEME.textLight}
              />
            </View>

            <Text style={styles.confirmTitle}>{confirmConfig.title}</Text>
            <Text style={styles.confirmMessage}>{confirmConfig.message}</Text>

            {confirmConfig.detailCard && (
              <View style={styles.confirmDetailCard}>
                {confirmConfig.detailCard.imageUri ? (
                  <Image
                    source={{ uri: confirmConfig.detailCard.imageUri }}
                    style={styles.confirmDetailImage}
                  />
                ) : (
                  <View style={styles.confirmDetailImageFallback}>
                    <Ionicons
                      name="image-outline"
                      size={22}
                      color={THEME.textLightMuted}
                    />
                  </View>
                )}

                <View style={styles.confirmDetailContent}>
                  {!!confirmConfig.detailCard.title && (
                    <Text style={styles.confirmDetailTitle}>
                      {confirmConfig.detailCard.title}
                    </Text>
                  )}

                  {!!confirmConfig.detailCard.subtitle && (
                    <Text style={styles.confirmDetailSubtitle}>
                      {confirmConfig.detailCard.subtitle}
                    </Text>
                  )}

                  {(confirmConfig.detailCard.metaLines || []).map((line, idx) => (
                    <Text key={`${line}-${idx}`} style={styles.confirmDetailMeta}>
                      {line}
                    </Text>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={closeConfirmModal}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmActionBtn,
                  confirmConfig.confirmVariant === "danger"
                    ? styles.confirmDangerBtn
                    : styles.confirmPrimaryBtn,
                ]}
                onPress={handleModalConfirm}
              >
                <Text style={styles.confirmActionText}>
                  {confirmConfig.confirmText}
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
  screen: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  scrollContent: {
    paddingBottom: 30,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: THEME.background,
  },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
  },

  backBtn: {
    width: 40,
    alignItems: "center",
    justifyContent: "center",
  },

  topBarTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "800",
    color: THEME.textDark,
  },

  feedItem: {
    marginVertical: 10,
    marginHorizontal: 10,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: THEME.cardBackground,
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    justifyContent: "space-between",
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  profileImage: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },

  profileFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
    backgroundColor: THEME.lightPink,
    justifyContent: "center",
    alignItems: "center",
  },

  username: {
    fontWeight: "700",
    fontSize: 15,
    color: THEME.pink,
  },

  locationText: {
    fontSize: 12,
    marginTop: 2,
    color: THEME.textDark,
  },

  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  categoryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },

  categoryText: {
    color: THEME.textLight,
    fontWeight: "700",
    fontSize: 12,
  },

  counterBox: {
    position: "absolute",
    right: 12,
    bottom: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },

  counterText: {
    fontSize: 12,
    color: THEME.textLight,
    fontWeight: "600",
  },

  noImageBox: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: THEME.cardBorder,
  },

  noImageText: {
    color: THEME.textMuted,
    marginTop: 6,
    fontWeight: "600",
  },

  detailsBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  itemTitleText: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textDark,
    marginBottom: 4,
  },

  description: {
    fontSize: 14,
    lineHeight: 20,
    color: THEME.textDark,
  },

  metaText: {
    fontSize: 12,
    marginTop: 4,
    color: THEME.textDark,
  },

  seeMoreText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: THEME.pink,
  },

  moreDetailsBox: {
    marginTop: 8,
    backgroundColor: THEME.cardBackground,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 12,
    padding: 10,
  },

  extraText: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 18,
    marginBottom: 3,
  },

  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 20,
  },

  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  actionCountText: {
    fontSize: 13,
    fontWeight: "700",
    color: THEME.textDark,
  },

  tradeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    marginLeft: "auto",
    backgroundColor: THEME.green,
    gap: 8,
  },

  tradeBtnDisabled: {
    backgroundColor: THEME.inactiveIcon,
  },

  tradeText: {
    color: THEME.textLight,
    fontSize: 14,
    fontWeight: "900",
  },

  zoomCloseBtn: {
    position: "absolute",
    top: 40,
    right: 20,
    backgroundColor: "rgba(0,0,0,0.6)",
    padding: 8,
    borderRadius: 20,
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
    color: THEME.textMuted,
    textAlign: "center",
  },

  restrictionDetailsBox: {
    width: "100%",
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f1cfe0",
    backgroundColor: THEME.cardBackground,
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
    color: THEME.textLight,
    fontSize: 15,
    fontWeight: "800",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  modalBox: {
    width: "85%",
    backgroundColor: THEME.cardBackground,
    borderRadius: 12,
    padding: 20,
    elevation: 10,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 12,
    color: THEME.textDark,
  },

  reportModalBox: {
    width: "88%",
    backgroundColor: THEME.cardBackground,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    elevation: 10,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },

  reportModalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },

  reportHeaderSpacer: {
    width: 34,
    height: 34,
  },

  reportCloseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.background,
  },

  reportModalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },

  reportModalSubtitle: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
    marginBottom: 14,
    textAlign: "center",
  },

  reportOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    marginBottom: 10,
  },

  reportOptionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    marginRight: 12,
  },

  reportOptionTextWrap: {
    flex: 1,
  },

  reportOptionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
  },

  reportOptionSubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 3,
    lineHeight: 17,
  },

  reportReasonCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    marginBottom: 10,
  },

  reportReasonText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: THEME.textDark,
    lineHeight: 20,
    paddingRight: 10,
  },

  reportSecondaryButton: {
    borderWidth: 1.5,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 4,
  },

  reportSecondaryButtonText: {
    color: THEME.textDark,
    fontSize: 14,
    fontWeight: "700",
  },

  reportActionRow: {
    flexDirection: "row",
    gap: 10,
  },

  reportHalfSecondaryButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  reportSubmitButton: {
    flex: 1,
    backgroundColor: THEME.pink,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  reportSubmitButtonText: {
    color: THEME.textLight,
    fontSize: 14,
    fontWeight: "800",
  },

  modalBtn: {
    backgroundColor: THEME.pink,
    paddingVertical: 10,
    borderRadius: 8,
    marginBottom: 10,
  },

  modalBtnText: {
    color: THEME.textLight,
    textAlign: "center",
    fontWeight: "700",
    fontSize: 15,
  },

  modalCancel: {
    paddingVertical: 10,
  },

  modalCancelText: {
    textAlign: "center",
    fontWeight: "600",
    color: THEME.textMuted,
  },

  myPostItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 8,
    marginBottom: 8,
  },

  myPostItemSelected: {
    borderColor: THEME.pink,
    backgroundColor: THEME.lightPink,
  },

  myPostImage: {
    width: 50,
    height: 50,
    borderRadius: 6,
    marginRight: 10,
    backgroundColor: THEME.cardBorder,
  },

  myPostTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 2,
    color: THEME.textDark,
  },

  myPostMeta: {
    fontSize: 12,
    color: THEME.textMuted,
  },

  emptyModalText: {
    textAlign: "center",
    marginBottom: 12,
    fontSize: 14,
    color: THEME.textMuted,
    lineHeight: 20,
  },

  customReasonInput: {
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: THEME.background,
    color: THEME.textDark,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 90,
    textAlignVertical: "top",
    marginBottom: 12,
    fontSize: 14,
  },

  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },

  confirmCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: THEME.cardBackground,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  confirmIconPrimary: {
    backgroundColor: THEME.pink,
  },

  confirmIconDanger: {
    backgroundColor: THEME.heartActive,
  },

  confirmTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: THEME.textDark,
    textAlign: "center",
    marginBottom: 8,
  },

  confirmMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: THEME.textMuted,
    textAlign: "center",
    marginBottom: 18,
  },

  confirmDetailCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 16,
    padding: 12,
    marginBottom: 18,
  },

  confirmDetailImage: {
    width: 76,
    height: 76,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: THEME.cardBorder,
  },

  confirmDetailImageFallback: {
    width: 76,
    height: 76,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  confirmDetailContent: {
    flex: 1,
  },

  confirmDetailTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: THEME.textDark,
    marginBottom: 4,
  },

  confirmDetailSubtitle: {
    fontSize: 13,
    color: THEME.textMuted,
    marginBottom: 6,
    lineHeight: 18,
  },

  confirmDetailMeta: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 18,
    marginBottom: 2,
  },

  confirmActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },

  confirmCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: THEME.cardBackground,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  confirmCancelText: {
    color: THEME.textDark,
    fontWeight: "600",
    fontSize: 14,
  },

  confirmActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  confirmPrimaryBtn: {
    backgroundColor: THEME.pink,
  },

  confirmDangerBtn: {
    backgroundColor: THEME.heartActive,
  },

  confirmActionText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
});
