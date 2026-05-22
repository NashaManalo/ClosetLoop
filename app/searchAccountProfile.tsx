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
  where,
} from "firebase/firestore";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";

import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";
import {
  calculateAverageRating,
  calculateFinalDisplayedRating,
  deriveAvailabilityFromTrades,
  formatRestrictionCountdown,
  isActiveTransactionStatus,
  getTradeRestrictionState,
  syncItemAvailability,
  TradeRestrictionUserData,
} from "../src/utils/transactionRules";

const THEME = {
  pink: "#D95C74",
  lightPink: "#F9DDE2",
  green: "#4caf50",
  background: "#FFF7F8",
  cardBackground: "#FFFFFF",
  cardBorder: "#E9E9E9",
  textDark: "#2C2C2C",
  textMuted: "#6F6F6F",
  textLightMuted: "#9E9E9E",
  inactiveIcon: "#BDBDBD",
  danger: "#E25563",
};

type TabKey = "items" | "diy";
type ContentType = "post" | "diy";

type ContentCard = {
  id: string;
  type: ContentType;
  userId?: string;
  userID?: string;
  images?: string[];
  thumbnail?: string;
  title?: string;
  itemTitle?: string;
  description?: string;
  itemDescription?: string;
  clothingType?: string;
  category?: string;
  size?: string;
  customSize?: string;
  condition?: string;
  customCondition?: string;
  location?: string;
  createdAt?: any;
  status?: string;
  availabilityStatus?: string;
  itemStatus?: string;
  isAvailable?: boolean;
  isLocked?: boolean;
};

const OTHER_LABEL = "Other (open text box)";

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

function getCreatedTime(item: any) {
  return item.createdAt?.toDate?.()?.getTime?.() ?? item.createdAt?.seconds ?? 0;
}

function getImage(item: ContentCard) {
  return item.type === "diy" ? item.thumbnail : item.images?.[0];
}

function getTitle(item: ContentCard) {
  return item.itemTitle || item.clothingType || item.title || "Clothing item";
}

function getDescription(item: ContentCard) {
  return item.description || item.itemDescription || "";
}

function getSize(item: ContentCard) {
  return item.size || item.customSize || "N/A";
}

function getCondition(item: ContentCard) {
  if (item.condition === "Other") return item.customCondition || "Other";
  return item.condition || item.customCondition || "N/A";
}

function getAvailability(item: ContentCard) {
  const availability = (item.availabilityStatus || "").toLowerCase();
  const status = (item.status || "").toLowerCase();
  const itemStatus = (item.itemStatus || "").toLowerCase();

  const unavailable =
    item.isAvailable === false ||
    item.isLocked === true ||
    [
      "unavailable",
      "locked",
      "completed",
      "arrange meet-up",
      "arrange meet up",
      "receive",
    ].includes(availability) ||
    [
      "unavailable",
      "locked",
      "completed",
      "arrange meet-up",
      "arrange meet up",
      "receive",
    ].includes(status) ||
    [
      "unavailable",
      "locked",
      "completed",
      "arrange meet-up",
      "arrange meet up",
      "receive",
    ].includes(itemStatus);

  return unavailable ? "Unavailable" : "Available";
}


function mapTransactionTypeFromCategory(category?: string): "Swap" | "Give Away" | null {
  const value = String(category || "").toLowerCase();
  if (value.includes("give")) return "Give Away";
  if (value.includes("swap")) return "Swap";
  return null;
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
      trade?.status === "Arrange Meet-Up" || trade?.status === "Arrange Meet Up";

    return (
      isGiveaway &&
      isQualifiedStatus &&
      createdAt instanceof Date &&
      createdAt >= sevenDaysAgo
    );
  }).length;

  return count >= 2;
}

async function createGiveawayRequest(postId: string, ownerId: string): Promise<boolean> {
  const uid = getAuth().currentUser?.uid;
  if (!uid) {
    Alert.alert("Error", "Please login.");
    return false;
  }

  if (uid === ownerId) {
    Alert.alert("Not allowed", "You cannot request your own item.");
    return false;
  }

  const limitReached = await checkGiveawayLimit(uid);
  if (limitReached) {
    Alert.alert("Limit reached", "You can only receive up to 2 giveaway items per week.");
    return false;
  }

  const requesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const alreadyRequested = requesterSnap.docs.some((d) => {
    const t = d.data() as any;
    return t.requestedPostId === postId && isActiveTransactionStatus(t.status);
  });

  if (alreadyRequested) {
    Alert.alert("Request already exists", "You already sent a giveaway request for this item.");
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
    message: "Someone is interested in your giveaway item. Please check Notifications for updates.",
    isRead: false,
    createdAt: now,
  });

  return true;
}

async function createSwapRequest(postId: string, ownerId: string, offeredPostId: string): Promise<boolean> {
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

  const requesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const hasDuplicate = requesterSnap.docs.some((d) => {
    const t = d.data() as any;
    if (!isActiveTransactionStatus(t.status)) return false;
    return t.requestedPostId === postId;
  });

  if (hasDuplicate) {
    Alert.alert("Request already exists", "You already have an active request for this item.");
    return false;
  }

  const offeredState = await syncItemAvailability(offeredPostId);
  if (offeredState.isBlockedForNewRequests) {
    Alert.alert(
      "Swap item unavailable",
      "Your selected swap item is already in Arrange Meet-Up or a later transaction stage."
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
    transactionType: "Swap",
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

export default function SearchAccountProfile() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ContentCard>>(null);

  const { userId, from, previousTab } = useLocalSearchParams<{ userId: string; from?: string; previousTab?: string }>();
  const currentUserId = getAuth().currentUser?.uid || null;

  const previousSource = String(previousTab || from || "home").toLowerCase();
  const activeNav: "home" | "diy" | "add" | "notifications" | "profile" =
    previousSource.includes("diy")
      ? "diy"
      : previousSource.includes("notification") || previousSource.includes("inbox")
      ? "notifications"
      : previousSource.includes("add")
      ? "add"
      : previousSource.includes("profile")
      ? "profile"
      : "home";

  const getNavColor = (key: typeof activeNav) =>
    activeNav === key ? THEME.pink : THEME.inactiveIcon;

  const getNavTextStyle = (key: typeof activeNav) =>
    activeNav === key ? [styles.navText, { color: THEME.pink }] : styles.navText;

  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<ContentCard[]>([]);
  const [diyPosts, setDiyPosts] = useState<ContentCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("items");

  const [showPostsModal, setShowPostsModal] = useState(false);
  const [selectedPostIndex, setSelectedPostIndex] = useState(0);

  const [showReportOptions, setShowReportOptions] = useState(false);
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [showCustomReasonModal, setShowCustomReasonModal] = useState(false);
  const [customReason, setCustomReason] = useState("");

  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    title: "",
    message: "",
    confirmText: "OK",
    onConfirm: null as null | (() => void | Promise<void>),
  });

  const [selectedTransactionPost, setSelectedTransactionPost] = useState<ContentCard | null>(null);
  const [showInterestModal, setShowInterestModal] = useState(false);
  const [showSwapSelectModal, setShowSwapSelectModal] = useState(false);
  const [mySwapPosts, setMySwapPosts] = useState<ContentCard[]>([]);
  const [mySwapPostsLoading, setMySwapPostsLoading] = useState(false);
  const [selectedOfferedPostId, setSelectedOfferedPostId] = useState<string | null>(null);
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
    if (!currentUserId) {
      Alert.alert("Login required", "Please login first.");
      return false;
    }

    try {
      const userSnap = await getDoc(doc(db, "users", currentUserId));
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
    fetchData();
  }, [userId]);

  const fetchData = async () => {
    try {
      if (!userId) return;

      setLoading(true);

      const userSnap = await getDoc(doc(db, "users", userId));
      if (userSnap.exists()) {
        const userData = userSnap.data() as any;
        const [ownerTradeSnap, requesterTradeSnap] = await Promise.all([
          getDocs(query(collection(db, "tradeRequests"), where("ownerId", "==", userId))),
          getDocs(
            query(collection(db, "tradeRequests"), where("requesterId", "==", userId))
          ),
        ]);

        let ratingSum = 0;
        let totalRatings = 0;

        ownerTradeSnap.docs.forEach((snapshot) => {
          const trade = snapshot.data() as any;
          if (trade.status !== "Completed") return;
          const receivedRating = Number(trade.requesterRating || 0);
          if (receivedRating > 0) {
            ratingSum += receivedRating;
            totalRatings += 1;
          }
        });

        requesterTradeSnap.docs.forEach((snapshot) => {
          const trade = snapshot.data() as any;
          if (trade.status !== "Completed") return;
          const receivedRating = Number(trade.ownerRating || 0);
          if (receivedRating > 0) {
            ratingSum += receivedRating;
            totalRatings += 1;
          }
        });

        const averageRating = calculateAverageRating(ratingSum, totalRatings);
        const finalRating = calculateFinalDisplayedRating({
          averageRating,
          totalRatings,
        });

        setProfile({
          id: userId,
          ...userData,
          ratingSum,
          totalRatings,
          averageRating,
          finalRating,
        });
      }

      const [postSnap, diySnapUserID, diySnapUserId, tradeSnap] =
        await Promise.all([
          getDocs(query(collection(db, "posts"), where("userId", "==", userId))),
          getDocs(query(collection(db, "diyPosts"), where("userID", "==", userId))),
          getDocs(query(collection(db, "diyPosts"), where("userId", "==", userId))),
          getDocs(collection(db, "tradeRequests")),
        ]);

      const trades = tradeSnap.docs.map((d) => d.data() as any);

      const postList = postSnap.docs
        .map((d) => ({
          id: d.id,
          type: "post" as ContentType,
          ...(d.data() as any),
          ...deriveAvailabilityFromTrades(d.id, trades),
        }))
        .sort((a, b) => getCreatedTime(b) - getCreatedTime(a));

      const diyMap = new Map<string, ContentCard>();

      diySnapUserID.docs.forEach((d) => {
        diyMap.set(d.id, {
          id: d.id,
          type: "diy",
          ...(d.data() as any),
        });
      });

      diySnapUserId.docs.forEach((d) => {
        diyMap.set(d.id, {
          id: d.id,
          type: "diy",
          ...(d.data() as any),
        });
      });

      const diyList = Array.from(diyMap.values()).sort(
        (a, b) => getCreatedTime(b) - getCreatedTime(a)
      );

      setPosts(postList);
      setDiyPosts(diyList);
    } catch (error) {
      console.log("SearchAccountProfile error:", error);
    } finally {
      setLoading(false);
    }
  };

  const activeData = useMemo(() => {
    return tab === "items" ? posts : diyPosts;
  }, [tab, posts, diyPosts]);

  const username = profile?.username || profile?.userName || "";
  const fullName =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ||
    "Closet Loop User";

  const barangay = profile?.barangay || profile?.location?.barangay;
  const municipality = profile?.municipality || profile?.location?.municipality;
  const region = profile?.region || profile?.location?.region;

  const address =
    profile?.fullAddress ||
    profile?.address ||
    [barangay, municipality, region].filter(Boolean).join(", ") ||
    "No address added";

  const bio = profile?.bio || profile?.about || profile?.description || "";
  const finalRating = Number(
    profile?.finalRating ?? (profile?.averageRating || 0)
  ).toFixed(1);
  const totalRatings = Number(profile?.totalRatings || 0);

  const openItem = (item: ContentCard) => {
    if (item.type === "diy") {
      router.push({
        pathname: "/diyDetails",
        params: { id: item.id },
      } as any);
      return;
    }

    const index = posts.findIndex((p) => p.id === item.id);
    setSelectedPostIndex(index >= 0 ? index : 0);
    setShowPostsModal(true);

    setTimeout(() => {
      listRef.current?.scrollToIndex({
        index: index >= 0 ? index : 0,
        animated: false,
      });
    }, 300);
  };

  const openConfirm = (
    title: string,
    message: string,
    confirmText: string,
    onConfirm: () => void | Promise<void>
  ) => {
    setConfirmModal({
      visible: true,
      title,
      message,
      confirmText,
      onConfirm,
    });
  };

  const closeConfirm = () => {
    setConfirmModal({
      visible: false,
      title: "",
      message: "",
      confirmText: "OK",
      onConfirm: null,
    });
  };

  const submitReportUser = async (reason: string) => {
    if (!currentUserId || !userId) return;

    const reporterSnap = await getDoc(doc(db, "users", currentUserId));
    const reporterName = reporterSnap.exists()
      ? reporterSnap.data().username || "Unknown"
      : "Unknown";

    const reportPayload = {
      id: `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: "USER" as const,
      postId: null,
      reporterId: currentUserId,
      reporterUid: currentUserId,
      reportedUserId: userId,
      reporterName,
      reportedName: username || "Unknown",
      category: reason,
      details: reason,
      status: "pending" as const,
      createdAt: new Date(),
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

      console.log("submitReportUser fallback: saving to submittedReports", error);
      await saveSubmittedReportToUser({
        db,
        userId: currentUserId,
        report: reportPayload,
      });
    }

    setShowReportOptions(false);
    setShowReasonModal(false);
    setShowCustomReasonModal(false);
    setCustomReason("");

    openConfirm(
      "Report Submitted",
      "This user has been reported successfully.",
      "OK",
      async () => {}
    );
  };

  const handleSelectReason = (reason: string) => {
    if (reason === OTHER_LABEL) {
      setShowReasonModal(false);
      setShowCustomReasonModal(true);
      return;
    }

    setShowReasonModal(false);

    openConfirm(
      "Report User",
      "Are you sure you want to report this user?",
      "Report",
      () => submitReportUser(reason)
    );
  };

  const submitCustomReason = () => {
    const reason = customReason.trim();
    if (!reason) return;

    setShowCustomReasonModal(false);

    openConfirm(
      "Report User",
      "Are you sure you want to report this user?",
      "Report",
      () => submitReportUser(reason)
    );
  };


  const loadMySwapItems = async () => {
    if (!currentUserId) return;

    try {
      setMySwapPostsLoading(true);
      const [myPostSnap, tradeSnap] = await Promise.all([
        getDocs(query(collection(db, "posts"), where("userId", "==", currentUserId))),
        getDocs(collection(db, "tradeRequests")),
      ]);

      const busyStatuses = new Set(["Arrange Meet-Up", "Arrange Meet Up", "Receive", "Completed"]);
      const busyIds = new Set<string>();

      tradeSnap.docs.forEach((d) => {
        const t = d.data() as any;
        if (!busyStatuses.has(t.status)) return;
        if (t.offeredPostId) busyIds.add(t.offeredPostId);
        if (t.requestedPostId) busyIds.add(t.requestedPostId);
      });

      const items = myPostSnap.docs
        .map((d) => ({ id: d.id, type: "post" as ContentType, ...(d.data() as any) }))
        .filter((item) => String(item.category || "").toLowerCase().includes("swap"))
        .filter((item) => !busyIds.has(item.id))
        .filter((item) => getAvailability(item) === "Available")
        .sort((a, b) => getCreatedTime(b) - getCreatedTime(a));

      setMySwapPosts(items);
    } catch (error) {
      console.log("loadMySwapItems error:", error);
      Alert.alert("Error", "Failed to load your swap items.");
    } finally {
      setMySwapPostsLoading(false);
    }
  };

  const openInterestForPost = async (item: ContentCard) => {
    if (!currentUserId) {
      Alert.alert("Login required", "Please login first.");
      return;
    }

    if (currentUserId === item.userId) {
      Alert.alert("Not allowed", "You cannot transact with your own item.");
      return;
    }

    if (getAvailability(item) === "Unavailable") {
      Alert.alert("Item unavailable", "This item is no longer available.");
      return;
    }

    if (!(await ensureTransactionsAllowed())) return;

    setSelectedTransactionPost(item);
    setSelectedOfferedPostId(null);
    setShowInterestModal(true);
  };

  const handleChooseSwap = async () => {
    setShowInterestModal(false);
    if (!(await ensureTransactionsAllowed())) return;
    await loadMySwapItems();
    setShowSwapSelectModal(true);
  };

  const handleChooseGiveaway = async () => {
    const item = selectedTransactionPost;
    if (!item?.userId) return;
    const ownerId = item.userId;

    setShowInterestModal(false);
    if (!(await ensureTransactionsAllowed())) return;
    openConfirm(
      "Giveaway Disclaimer",
      "ClosetLoop only connects users. Review the item details carefully, coordinate safely, and continue only if you understand the transaction reminders.",
      "Agree and Continue",
      async () => {
        const success = await createGiveawayRequest(item.id, ownerId);
        if (success) {
          openConfirm(
            "Giveaway Request Sent",
            "Your giveaway request has been sent successfully.",
            "OK",
            async () => {}
          );
        }
      }
    );
  };

  const handleSendSwapRequest = async () => {
    const item = selectedTransactionPost;
    if (!item?.userId) return;
    const ownerId = item.userId;
    if (!selectedOfferedPostId) {
      Alert.alert("Select one", "Choose your swap item first.");
      return;
    }

    if (!(await ensureTransactionsAllowed())) return;
    openConfirm(
      "Swap Disclaimer",
      "ClosetLoop only connects users. Inspect the item carefully, meet in a safe place, and continue only if you fully understand the transaction reminders.",
      "Agree and Continue",
      async () => {
        const success = await createSwapRequest(item.id, ownerId, selectedOfferedPostId);
        if (success) {
          setShowSwapSelectModal(false);
          setSelectedOfferedPostId(null);
          openConfirm(
            "Swap Request Sent",
            "Your swap request has been sent successfully.",
            "OK",
            async () => {}
          );
        }
      }
    );
  };

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.container, styles.loadingScreen]}
        edges={["top", "left", "right"]}
      >
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={THEME.pink} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView
        style={[styles.container, styles.loadingScreen]}
        edges={["top", "left", "right"]}
      >
        <View style={styles.loadingBox}>
          <Text style={styles.loadingText}>User not found.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={router.back}>
            <Text style={styles.primaryButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const ProfileHeader = (
    <View style={styles.profileHeaderWrap}>
        <AppHeader
          title={username ? `@${username}` : "Profile"}
          onBackPress={router.back}
          backgroundColor={THEME.background}
          borderColor={THEME.cardBorder}
          rightSlot={(
            <TouchableOpacity
              style={styles.reportIconButton}
              onPress={() => setShowReportOptions(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="flag-outline" size={23} color={THEME.pink} />
            </TouchableOpacity>
          )}
          showBottomBorder
        />

        <View style={styles.headerCard}>
          <View style={styles.profileRow}>
            {profile.photoURL ? (
              <Image source={{ uri: profile.photoURL }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={42} color={THEME.pink} />
              </View>
            )}

            <View style={styles.profileInfo}>
              <Text style={styles.name}>{fullName}</Text>
              {!!username && <Text style={styles.username}>@{username}</Text>}
              <View style={styles.inlineRatingRow}>
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text style={styles.inlineRatingText}>{finalRating}</Text>
                <Text style={styles.inlineRatingMeta}>
                  {`${totalRatings} rating${totalRatings === 1 ? "" : "s"}`}
                </Text>
              </View>
              <Text style={styles.address} numberOfLines={2}>
                {address}
              </Text>
            </View>
          </View>

          {!!bio && <Text style={styles.bio}>{bio}</Text>}

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{posts.length}</Text>
              <Text style={styles.statLabel}>Items</Text>
            </View>

            <View style={styles.statBox}>
              <Text style={styles.statValue}>{diyPosts.length}</Text>
              <Text style={styles.statLabel}>DIY</Text>
            </View>
          </View>
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabItem, tab === "items" && styles.tabActive]}
            onPress={() => setTab("items")}
          >
            <Ionicons
              name="grid-outline"
              size={22}
              color={tab === "items" ? THEME.pink : THEME.textMuted}
            />
            <Text
              style={[styles.tabText, tab === "items" && styles.tabTextActive]}
            >
              Items
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, tab === "diy" && styles.tabActive]}
            onPress={() => setTab("diy")}
          >
            <Ionicons
              name="construct-outline"
              size={22}
              color={tab === "diy" ? THEME.pink : THEME.textMuted}
            />
            <Text style={[styles.tabText, tab === "diy" && styles.tabTextActive]}>
              DIY
            </Text>
          </TouchableOpacity>
        </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      {ProfileHeader}

      <FlatList
        data={activeData}
        numColumns={3}
        keyExtractor={(item) => item.id}
        style={styles.postsOnlyList}
        contentContainerStyle={[styles.gridContainer, { paddingBottom: 100 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const image = getImage(item);
          const availability = getAvailability(item);
          const unavailable = availability === "Unavailable";

          return (
            <TouchableOpacity
              style={styles.gridItem}
              onPress={() => openItem(item)}
              activeOpacity={0.85}
            >
              {image ? (
                <Image source={{ uri: image }} style={styles.gridImage} />
              ) : (
                <View style={styles.gridPlaceholder}>
                  <Ionicons name="image-outline" size={30} color="#999" />
                </View>
              )}

              {item.type === "post" && (
                <View
                  style={[
                    styles.statusBadge,
                    unavailable ? styles.unavailableBadge : styles.availableBadge,
                  ]}
                >
                  <Text style={styles.statusText}>{availability}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {tab === "items"
              ? "This user has no posted items yet."
              : "This user has no DIY uploads yet."}
          </Text>
        }
      />

      <BottomNavBar activeTab="profile" />

      <Modal
        visible={showPostsModal}
        animationType="slide"
        onRequestClose={() => setShowPostsModal(false)}
      >
        <View style={styles.postModalContainer}>
          <View style={[styles.postModalHeader, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity
              style={styles.modalHeaderIconButton}
              onPress={() => setShowPostsModal(false)}
              activeOpacity={0.85}
            >
              <Ionicons name="chevron-back" size={26} color={THEME.textDark} />
            </TouchableOpacity>

            <Text style={styles.postModalTitle} numberOfLines={1}>
              {username ? `@${username}` : "Post Details"}
            </Text>

            <View style={styles.modalHeaderIconButton} />
          </View>

          <FlatList
            ref={listRef}
            data={posts}
            keyExtractor={(item) => item.id}
            initialScrollIndex={selectedPostIndex}
            onScrollToIndexFailed={(info) => {
              setTimeout(() => {
                listRef.current?.scrollToIndex({
                  index: info.index,
                  animated: true,
                });
              }, 500);
            }}
            contentContainerStyle={styles.postList}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const image = getImage(item);
              const desc = getDescription(item);
              const availability = getAvailability(item);
              const unavailable = availability === "Unavailable";

              return (
                <View style={styles.fullPostCard}>
                  <View style={styles.postOwnerRow}>
                    {profile.photoURL ? (
                      <Image
                        source={{ uri: profile.photoURL }}
                        style={styles.smallAvatar}
                      />
                    ) : (
                      <View style={[styles.smallAvatar, styles.avatarPlaceholder]}>
                        <Ionicons name="person" size={18} color={THEME.pink} />
                      </View>
                    )}

                    <View style={{ flex: 1 }}>
                      <Text style={styles.postUsername}>
                        {username ? `@${username}` : "User"}
                      </Text>
                      {!!item.location && (
                        <Text style={styles.postLocation}>{item.location}</Text>
                      )}
                    </View>
                  </View>

                  {image ? (
                    <Image source={{ uri: image }} style={styles.fullPostImage} />
                  ) : (
                    <View style={styles.fullPostPlaceholder}>
                      <Ionicons name="image-outline" size={42} color="#999" />
                    </View>
                  )}

                  <View style={styles.fullPostDetails}>
                    <View style={styles.fullPostTitleRow}>
                      <Text style={styles.fullPostTitle}>{getTitle(item)}</Text>

                      <View
                        style={[
                          styles.fullPostBadge,
                          unavailable
                            ? styles.unavailableBadge
                            : styles.availableBadge,
                        ]}
                      >
                        <Text style={styles.statusText}>{availability}</Text>
                      </View>
                    </View>

                    {!!item.category && (
                      <Text style={styles.fullPostMeta}>Category: {item.category}</Text>
                    )}

                    <Text style={styles.fullPostMeta}>Size: {getSize(item)}</Text>
                    <Text style={styles.fullPostMeta}>
                      Condition: {getCondition(item)}
                    </Text>

                    {!!desc && <Text style={styles.fullPostDesc}>{desc}</Text>}

                    {currentUserId !== item.userId && (
                      <TouchableOpacity
                        style={[
                          styles.interestedButton,
                          unavailable && styles.interestedButtonDisabled,
                        ]}
                        onPress={() => openInterestForPost(item)}
                        disabled={unavailable}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={mapTransactionTypeFromCategory(item.category) === "Give Away" ? "gift-outline" : "swap-horizontal"}
                          size={19}
                          color="#fff"
                        />
                        <Text style={styles.interestedButtonText}>
                          {unavailable ? "Unavailable" : "I'm Interested"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            }}
          />
        </View>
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

      <Modal visible={showInterestModal} transparent animationType="fade" onRequestClose={() => setShowInterestModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>What would you like to do?</Text>

            {mapTransactionTypeFromCategory(selectedTransactionPost?.category) === "Swap" && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseSwap}>
                <Ionicons name="swap-horizontal" size={18} color="#fff" />
                <Text style={styles.modalBtnText}>Swap with my item</Text>
              </TouchableOpacity>
            )}

            {mapTransactionTypeFromCategory(selectedTransactionPost?.category) === "Give Away" && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseGiveaway}>
                <Ionicons name="gift-outline" size={18} color="#fff" />
                <Text style={styles.modalBtnText}>Receive as giveaway</Text>
              </TouchableOpacity>
            )}

            {!mapTransactionTypeFromCategory(selectedTransactionPost?.category) && (
              <Text style={styles.emptyModalText}>This item has no available transaction type.</Text>
            )}

            <TouchableOpacity style={styles.modalCancel} onPress={() => setShowInterestModal(false)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showSwapSelectModal} transparent animationType="fade" onRequestClose={() => setShowSwapSelectModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: "78%" }]}>
            <Text style={styles.modalTitle}>Choose your swap item</Text>

            {mySwapPostsLoading ? (
              <ActivityIndicator size="large" color={THEME.pink} style={{ marginVertical: 20 }} />
            ) : mySwapPosts.length === 0 ? (
              <Text style={styles.emptyModalText}>You have no available swap items.</Text>
            ) : (
              <FlatList
                data={mySwapPosts}
                keyExtractor={(item) => item.id}
                style={styles.swapList}
                renderItem={({ item }) => {
                  const selected = selectedOfferedPostId === item.id;
                  const image = getImage(item);

                  return (
                    <TouchableOpacity
                      style={[styles.swapItemCard, selected && styles.swapItemCardSelected]}
                      onPress={() => setSelectedOfferedPostId(item.id)}
                      activeOpacity={0.85}
                    >
                      {image ? (
                        <Image source={{ uri: image }} style={styles.swapItemImage} />
                      ) : (
                        <View style={styles.swapItemImageFallback}>
                          <Ionicons name="image-outline" size={22} color={THEME.textLightMuted} />
                        </View>
                      )}

                      <View style={{ flex: 1 }}>
                        <Text style={styles.swapItemTitle}>{getTitle(item)}</Text>
                        <Text style={styles.swapItemMeta}>Size: {getSize(item)} • Condition: {getCondition(item)}</Text>
                      </View>

                      {selected && <Ionicons name="checkmark-circle" size={22} color={THEME.pink} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}

            {mySwapPosts.length > 0 && !mySwapPostsLoading && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleSendSwapRequest}>
                <Ionicons name="send-outline" size={18} color="#fff" />
                <Text style={styles.modalBtnText}>Send Swap Request</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.modalCancel} onPress={() => setShowSwapSelectModal(false)}>
              <Text style={styles.modalCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showReportOptions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReportOptions(false)}
      >
        <View style={styles.reportModalOverlay}>
          <View style={styles.reportModalCard}>
            <View style={styles.reportHeaderRow}>
              <View style={styles.reportHeaderButton} />
              <Text style={styles.reportModalTitleCentered}>Report</Text>
              <TouchableOpacity onPress={() => setShowReportOptions(false)} style={styles.reportHeaderButton}>
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Report this user if you notice unsafe behavior, scams, harassment, fake identity, or repeated transaction issues.
            </Text>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setShowReportOptions(false);
                setShowReasonModal(true);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="person-circle-outline" size={22} color={THEME.pink} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report User</Text>
                <Text style={styles.reportOptionSubtitle}>Choose a reason and send it to the admin for review.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.reportSecondaryButton} onPress={() => setShowReportOptions(false)}>
              <Text style={styles.reportSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showReasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowReasonModal(false);
          setShowReportOptions(true);
        }}
      >
        <View style={styles.reportModalOverlay}>
          <View style={[styles.reportModalCard, { maxHeight: "78%" }]}> 
            <View style={styles.reportHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowReasonModal(false);
                  setShowReportOptions(true);
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.reportModalTitleCentered}>Report User</Text>
              <TouchableOpacity onPress={() => setShowReasonModal(false)} style={styles.reportHeaderButton}>
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>Select the reason that best describes the issue.</Text>

            <ScrollView style={styles.reportReasonScroll} contentContainerStyle={styles.reportReasonScrollContent} showsVerticalScrollIndicator={false}>
              {REPORT_USER_REASONS.map((reason) => (
                <TouchableOpacity key={reason} style={styles.reportReasonCard} onPress={() => handleSelectReason(reason)} activeOpacity={0.85}>
                  <Text style={styles.reportReasonText}>{reason}</Text>
                  <Ionicons name="chevron-forward" size={17} color={THEME.textLightMuted} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.reportSecondaryButton}
              onPress={() => {
                setShowReasonModal(false);
                setShowReportOptions(true);
              }}
            >
              <Text style={styles.reportSecondaryButtonText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCustomReasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowCustomReasonModal(false);
          setShowReasonModal(true);
        }}
      >
        <View style={styles.reportModalOverlay}>
          <View style={styles.reportModalCard}>
            <View style={styles.reportHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setShowReasonModal(true);
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.reportModalTitleCentered}>Custom Reason</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setCustomReason("");
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>Please describe the issue clearly so the admin can review it properly.</Text>

            <TextInput
              placeholder="Type your report details..."
              placeholderTextColor={THEME.textLightMuted}
              value={customReason}
              onChangeText={setCustomReason}
              multiline
              style={[styles.customReasonInput, styles.reportInput]}
            />

            <View style={styles.reportActionRow}>
              <TouchableOpacity
                style={styles.reportBackButton}
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setShowReasonModal(true);
                }}
              >
                <Text style={styles.reportBackButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.reportSubmitButton} onPress={submitCustomReason}>
                <Text style={styles.reportSubmitButtonText}>Submit Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={confirmModal.visible} transparent animationType="fade">
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmIcon}>
              <Ionicons name="warning-outline" size={24} color="#fff" />
            </View>

            <Text style={styles.confirmTitle}>{confirmModal.title}</Text>
            <Text style={styles.confirmMessage}>{confirmModal.message}</Text>

            <View style={styles.confirmActions}>
              {confirmModal.confirmText !== "OK" && (
                <TouchableOpacity style={styles.confirmCancel} onPress={closeConfirm}>
                  <Text style={styles.confirmCancelText}>Cancel</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.confirmButton}
                onPress={async () => {
                  const action = confirmModal.onConfirm;
                  closeConfirm();
                  if (action) await action();
                }}
              >
                <Text style={styles.confirmButtonText}>
                  {confirmModal.confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingScreen: {
    backgroundColor: THEME.background,
  },

  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 10,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  primaryButton: {
    marginTop: 12,
    backgroundColor: THEME.pink,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },

  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
  },

  profileHeaderWrap: {
    backgroundColor: THEME.background,
    paddingTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: THEME.cardBorder,
  },

  profileHeaderList: {
    backgroundColor: THEME.background,
  },

  postsOnlyList: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  topBar: {
    minHeight: 50,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    position: "relative",
  },

  circleButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.lightPink,
    alignItems: "center",
    justifyContent: "center",
  },

  backButtonPlain: {
    width: 38,
    height: 38,
    alignItems: "flex-start",
    justifyContent: "center",
  },

  reportIconButton: {
    width: 38,
    height: 38,
    alignItems: "flex-end",
    justifyContent: "center",
  },

  headerTitle: {
    position: "absolute",
    left: 70,
    right: 70,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "900",
    color: THEME.textDark,
  },

  headerCard: {
    marginHorizontal: 14,
    marginTop: 14,
    padding: 16,
    backgroundColor: THEME.cardBackground,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },

  profileRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },

  avatarPlaceholder: {
    backgroundColor: THEME.lightPink,
    alignItems: "center",
    justifyContent: "center",
  },

  profileInfo: {
    flex: 1,
    marginLeft: 16,
  },

  name: {
    fontSize: 20,
    fontWeight: "900",
    color: THEME.textDark,
  },

  username: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: "800",
    color: THEME.pink,
  },
  inlineRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  inlineRatingText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: THEME.textDark,
  },
  inlineRatingMeta: {
    fontSize: 11.5,
    color: THEME.textMuted,
  },
  address: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "600",
    color: THEME.textMuted,
  },

  bio: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    color: THEME.textMuted,
  },

  statsRow: {
    flexDirection: "row",
    marginTop: 18,
  },

  statBox: {
    flex: 1,
    alignItems: "center",
  },

  statValue: {
    fontSize: 20,
    fontWeight: "900",
    color: THEME.textDark,
  },

  statLabel: {
    marginTop: 2,
    fontSize: 13,
    color: THEME.textMuted,
  },

  tabRow: {
    flexDirection: "row",
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 10,
    backgroundColor: THEME.cardBackground,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: THEME.cardBorder,
  },

  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },

  tabActive: {
    borderBottomWidth: 3,
    borderBottomColor: THEME.pink,
  },

  tabText: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textMuted,
  },

  tabTextActive: {
    color: THEME.pink,
  },

  gridContainer: {
    paddingHorizontal: 2,
    paddingBottom: 100,
  },

  gridItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 1,
    backgroundColor: "#f3f4f6",
    position: "relative",
    overflow: "hidden",
  },

  gridImage: {
    width: "100%",
    height: "100%",
  },

  gridPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  statusBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },

  availableBadge: {
    backgroundColor: "rgba(22, 163, 74, 0.92)",
  },

  unavailableBadge: {
    backgroundColor: "rgba(220, 38, 38, 0.92)",
  },

  statusText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "900",
  },

  emptyText: {
    textAlign: "center",
    marginTop: 24,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  navBar: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
    paddingHorizontal: 10,
  },

  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  navText: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "600",
    color: THEME.textDark,
  },

  postModalContainer: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  postModalHeader: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: THEME.cardBorder,
    backgroundColor: THEME.background,
  },

  postModalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "900",
    color: THEME.textDark,
    marginHorizontal: 12,
  },

  modalHeaderIconButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },

  postList: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 40,
  },

  fullPostCard: {
    backgroundColor: THEME.cardBackground,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    overflow: "hidden",
    marginBottom: 18,
  },

  postOwnerRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
  },

  smallAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
  },

  postUsername: {
    fontSize: 14,
    fontWeight: "900",
    color: THEME.pink,
  },

  postLocation: {
    marginTop: 2,
    fontSize: 12,
    color: THEME.textMuted,
  },

  fullPostImage: {
    width: "100%",
    aspectRatio: 1,
    resizeMode: "cover",
    backgroundColor: THEME.cardBorder,
  },

  fullPostPlaceholder: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.cardBorder,
  },

  fullPostDetails: {
    padding: 14,
  },

  fullPostTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  fullPostTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "900",
    color: THEME.textDark,
  },

  fullPostBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },

  fullPostMeta: {
    marginTop: 6,
    fontSize: 13,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  fullPostDesc: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: THEME.textDark,
  },

  interestedButton: {
    marginTop: 14,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: THEME.green,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },

  interestedButtonDisabled: {
    backgroundColor: THEME.textLightMuted,
  },

  interestedButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },

  emptyModalText: {
    textAlign: "center",
    color: THEME.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginVertical: 12,
  },

  swapList: {
    marginBottom: 12,
  },

  swapItemCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    marginBottom: 10,
  },

  swapItemCardSelected: {
    borderColor: THEME.pink,
    backgroundColor: "#FFF8FB",
  },

  swapItemImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    marginRight: 10,
    backgroundColor: THEME.cardBorder,
  },

  swapItemImageFallback: {
    width: 56,
    height: 56,
    borderRadius: 10,
    marginRight: 10,
    backgroundColor: THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  swapItemTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: THEME.textDark,
  },

  swapItemMeta: {
    marginTop: 3,
    fontSize: 12,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  reportModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 18,
  },

  reportModalCard: {
    backgroundColor: THEME.cardBackground,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.lightPink,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  reportHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  reportHeaderButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  reportModalTitleCentered: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "800", color: THEME.textDark },
  reportIntroText: { fontSize: 13, color: THEME.textMuted, lineHeight: 19, marginBottom: 14 },
  reportOptionCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFF8FB", borderWidth: 1, borderColor: THEME.lightPink, borderRadius: 16, padding: 14, marginBottom: 10 },
  reportOptionIconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: THEME.lightPink, marginRight: 12 },
  reportOptionTextWrap: { flex: 1 },
  reportOptionTitle: { fontSize: 15, fontWeight: "800", color: THEME.textDark },
  reportOptionSubtitle: { fontSize: 12, color: THEME.textMuted, lineHeight: 17, marginTop: 3 },
  reportReasonScroll: { maxHeight: 320 },
  reportReasonScrollContent: { paddingBottom: 4 },
  reportReasonCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 13, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#FFF8FB", borderWidth: 1, borderColor: THEME.lightPink, marginBottom: 10 },
  reportReasonText: { flex: 1, fontSize: 14, color: THEME.textDark, fontWeight: "700" },
  reportSecondaryButton: { borderWidth: 1.5, borderColor: THEME.lightPink, borderRadius: 14, paddingVertical: 13, alignItems: "center", backgroundColor: THEME.cardBackground },
  reportSecondaryButtonText: { color: THEME.textDark, fontSize: 14, fontWeight: "700" },
  reportInput: { backgroundColor: "#FFF8FB", minHeight: 130 },
  reportActionRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 },
  reportBackButton: { borderWidth: 1.5, borderColor: THEME.lightPink, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, backgroundColor: THEME.cardBackground },
  reportBackButtonText: { color: THEME.textDark, fontSize: 14, fontWeight: "700" },
  reportSubmitButton: { backgroundColor: THEME.pink, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18 },
  reportSubmitButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },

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
    color: "#fff",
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
    width: "86%",
    backgroundColor: THEME.cardBackground,
    borderRadius: 16,
    padding: 20,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 12,
    color: THEME.textDark,
  },

  modalBtn: {
    backgroundColor: THEME.pink,
    paddingVertical: 11,
    borderRadius: 10,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  modalBtnText: {
    color: "#fff",
    textAlign: "center",
    fontWeight: "800",
    fontSize: 15,
  },

  modalCancel: {
    paddingVertical: 10,
  },

  modalCancelText: {
    textAlign: "center",
    fontWeight: "700",
    color: THEME.textMuted,
  },

  customReasonInput: {
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
    color: THEME.textDark,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 95,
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
    padding: 20,
    alignItems: "center",
  },

  confirmIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: THEME.danger,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  confirmTitle: {
    fontSize: 18,
    fontWeight: "900",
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

  confirmActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },

  confirmCancel: {
    flex: 1,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  confirmCancelText: {
    color: THEME.textDark,
    fontWeight: "800",
  },

  confirmButton: {
    flex: 1,
    backgroundColor: THEME.danger,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  confirmButtonText: {
    color: "#fff",
    fontWeight: "900",
  },
});
