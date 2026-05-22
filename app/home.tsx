import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import ImageViewer from "react-native-image-zoom-viewer";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  endAt,
  getDoc,
  getDocs,
  orderBy,
  query,
  startAt,
  updateDoc,
  where
} from "firebase/firestore";

import * as geofire from "geofire-common";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";
import {
  calculateAverageRating,
  deriveAvailabilityFromTrades,
  getReportRestrictionState,
  isActiveTransactionStatus,
  ReportRestrictionUserData,
  syncItemAvailability,
  TO_CONFIRM_TRANSACTION_STATUSES,
} from "../src/utils/transactionRules";
import { loadUserProfileWithRating } from "../src/utils/userProfile";
import { getMainScreenTopPadding } from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";

// =====================================================
// FIXED THEME (FINAL COLORS FROM YOUR TABLE)
// =====================================================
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
  bannerBackground: "#E6F4EA",
  greenDark: "#3E8E41",
  textMuted: "#6F6F6F",
  textLightMuted: "#9E9E9E",
  heartActive: "#E25563",
  inactiveIcon: "#BDBDBD",
  notificationDot: "#FF4D6D",
};

// =====================================================
// LIKE / SAVE HELPERS
// =====================================================
async function toggleLike(postId: string) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) return;

  const q = query(
    collection(db, "likes"),
    where("userId", "==", uid),
    where("postId", "==", postId)
  );
  const snap = await getDocs(q);

  if (!snap.empty) {
    await deleteDoc(doc(db, "likes", snap.docs[0].id));
  } else {
    await addDoc(collection(db, "likes"), {
      userId: uid,
      postId,
      createdAt: new Date(),
    });
  }
}

async function toggleSave(postId: string) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) return;

  const q = query(
    collection(db, "saves"),
    where("userId", "==", uid),
    where("postId", "==", postId)
  );
  const snap = await getDocs(q);

  if (!snap.empty) {
    await deleteDoc(doc(db, "saves", snap.docs[0].id));
  } else {
    await addDoc(collection(db, "saves"), {
      userId: uid,
      postId,
      createdAt: new Date(),
    });
  }
}

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function parseNewPostIds(rawValue?: string | string[]) {
  const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // Fall back to treating the param as a single post id.
  }

  return typeof value === "string" ? [value] : [];
}

function shuffleArray<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const randomIndex = Math.floor(Math.random() * (i + 1));
    [next[i], next[randomIndex]] = [next[randomIndex], next[i]];
  }
  return next;
}

function sortByCreatedAtDesc<T extends { createdAt?: any }>(items: T[]) {
  return [...items].sort((a, b) => {
    const aCreatedAt = a.createdAt?.toDate?.()?.getTime?.() ?? 0;
    const bCreatedAt = b.createdAt?.toDate?.()?.getTime?.() ?? 0;
    return bCreatedAt - aCreatedAt;
  });
}

function formatRestrictionCountdown(targetTimeMs: number) {
  const remainingMs = Math.max(targetTimeMs - Date.now(), 0);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} day(s)`);
  if (days > 0 || hours > 0) parts.push(`${hours} hour(s)`);
  if (days > 0 || hours > 0 || minutes > 0) parts.push(`${minutes} minute(s)`);
  parts.push(`${seconds} second(s)`);

  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function getClothingIcon(type?: string) {
  const value = (type || "").toLowerCase();

  if (value.includes("shirt") || value.includes("top") || value.includes("blouse")) return "shirt-outline";
  if (value.includes("pants") || value.includes("jeans") || value.includes("trouser") || value.includes("short")) return "body-outline";
  if (value.includes("dress") || value.includes("skirt")) return "woman-outline";
  if (value.includes("shoe") || value.includes("sneaker") || value.includes("slipper") || value.includes("sandal")) return "footsteps-outline";
  if (value.includes("bag") || value.includes("purse")) return "bag-outline";
  if (value.includes("hat") || value.includes("cap")) return "ellipse-outline";

  return "shirt-outline";
}

// =====================================================
// GIVEAWAY LIMIT (uses Arrange Meet-Up with capital U)
// =====================================================
async function checkGiveawayLimit(uid: string) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Keep the Firestore query simple to avoid requiring an extra composite index.
  // We fetch this user's trade requests, then filter the rest in code.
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
    warningMessage = `This item already has an earlier transaction in ${transactionStatus} status.\n\nYou can still continue, but only one request can move forward later.`;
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

// =====================================================
// CREATE GIVEAWAY REQUEST
// =====================================================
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

  const limit = await checkGiveawayLimit(uid);
  if (limit) {
    Alert.alert(
      "Limit reached",
      "You can only receive up to 2 giveaway items per week."
    );
    return false;
  }

  // prevent duplicate giveaway request by the same requester for the same post
  const existingRequesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const alreadyRequested = existingRequesterSnap.docs.some((d) => {
    const t = d.data() as any;
    return (
      t.requestedPostId === postId &&
      isActiveTransactionStatus(t.status)
    );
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
// =====================================================
// CREATE SWAP REQUEST
// =====================================================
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

  const existingRequesterSnap = await getDocs(
    query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
  );

  const hasDuplicate = existingRequesterSnap.docs.some((d) => {
    const t = d.data() as any;
    if (!isActiveTransactionStatus(t.status)) return false;

    // exact same target + offered item request already exists
    if (t.requestedPostId === postId && t.offeredPostId === offeredPostId) return true;

    // same target item already requested by this requester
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
    Alert.alert(
      "Item unavailable",
      "This item is no longer available for swap."
    );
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
    message:
  "Someone wants to swap with your item. Please check Notifications for updates.",
    isRead: false,
    createdAt: now,
  });

  return true;
}
// =====================================================
// DOUBLE TAP HOOK
// =====================================================
function useDoubleTap(callback: () => void) {
  const lastTap = useRef(0);

  return () => {
    const now = Date.now();
    if (now - lastTap.current < 300) callback();
    lastTap.current = now;
  };
}

// =====================================================
// TYPES
// =====================================================
type PostDoc = {
  id: string;
  userId?: string;

  // Existing Home fields
  description?: string;
  images?: string[];
  location?: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  category?: string;
  lat?: number;
  lng?: number;
  createdAt?: any;
  distanceKm?: number;
  measurements?: string;
  defect?: string;
  genderFit?: string;
  extraDetails?: string;
  status?: string;
  isAvailable?: boolean;
  isLocked?: boolean;

  // Add Post fields / fallback support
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

type FeedPostDoc = PostDoc & {
  likeCount?: number;
  saveCount?: number;
  likedByMe?: boolean;
  savedByMe?: boolean;
  isFreshlyPosted?: boolean;
};

type UserDoc = {
  id?: string;
  username?: string;
  finalRating?: number;
  displayName?: string;
  photoURL?: string;
  averageRating?: number;
  totalRatings?: number;
  ratingSum?: number;
};

async function decoratePostsWithInteractions(
  posts: FeedPostDoc[],
  uid: string | null
) {
  if (posts.length === 0) return posts;

  const likeCounts: Record<string, number> = {};
  const saveCounts: Record<string, number> = {};
  const likedIds = new Set<string>();
  const savedIds = new Set<string>();
  const postIds = posts.map((post) => post.id);
  const idChunks = chunkArray(postIds, 10);

  const [likeSnaps, saveSnaps] = await Promise.all([
    Promise.all(
      idChunks.map((ids) =>
        getDocs(query(collection(db, "likes"), where("postId", "in", ids)))
      )
    ),
    Promise.all(
      idChunks.map((ids) =>
        getDocs(query(collection(db, "saves"), where("postId", "in", ids)))
      )
    ),
  ]);

  likeSnaps.forEach((snap) => {
    snap.forEach((likeDoc) => {
      const data = likeDoc.data() as any;
      const postId = data.postId;
      if (!postId) return;

      likeCounts[postId] = (likeCounts[postId] || 0) + 1;
      if (uid && data.userId === uid) likedIds.add(postId);
    });
  });

  saveSnaps.forEach((snap) => {
    snap.forEach((saveDoc) => {
      const data = saveDoc.data() as any;
      const postId = data.postId;
      if (!postId) return;

      saveCounts[postId] = (saveCounts[postId] || 0) + 1;
      if (uid && data.userId === uid) savedIds.add(postId);
    });
  });

  return posts.map((post) => ({
    ...post,
    likeCount: likeCounts[post.id] || 0,
    saveCount: saveCounts[post.id] || 0,
    likedByMe: likedIds.has(post.id),
    savedByMe: savedIds.has(post.id),
  }));
}

// =====================================================
// HOMESCREEN START
// =====================================================
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams() as {
    showMyNew?: string;
    newPostId?: string;
    forceAllNcr?: string;
  };

  const theme = THEME; // ALWAYS this theme

    const [feeds, setFeeds] = useState<FeedPostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // radius selection
  const [radiusKm, setRadiusKm] = useState<number | null>(null);

  // location state
  const [userLatLng, setUserLatLng] =
    useState<{ lat: number; lng: number } | null>(null);

  // ✅ NEW: permission state
  const [locationStatus, setLocationStatus] = useState<
    "unknown" | "granted" | "denied"
  >("unknown");
  const [locationCanAskAgain, setLocationCanAskAgain] = useState(true);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [pendingRadiusKm, setPendingRadiusKm] = useState<number | null>(null);
  const [locationActionLoading, setLocationActionLoading] = useState(false);

  const uid = getAuth().currentUser?.uid || null;
  const newPostIds = parseNewPostIds(params.showMyNew || params.newPostId);
  const shouldForceAllNcr = params.forceAllNcr === "1";
  const [pinnedPostIds, setPinnedPostIds] = useState<string[]>([]);
  const fetchFeedsRunId = useRef(0);

  // Local “hidden content” (only for current session; supports Undo)
  const [hiddenPostIdsLocal, setHiddenPostIdsLocal] = useState<Set<string>>(new Set());
  const [hiddenUserIdsLocal, setHiddenUserIdsLocal] = useState<Set<string>>(new Set());
  const [ignoredReportIdsLocal, setIgnoredReportIdsLocal] = useState<Set<string>>(new Set());
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [undoReportToast, setUndoReportToast] = useState<{
    visible: boolean;
    message: string;
    detail: string;
    onUndo: null | (() => Promise<void>);
  }>({
    visible: false,
    message: "",
    detail: "",
    onUndo: null,
  });
  const [undoReportLoading, setUndoReportLoading] = useState(false);
  const [undoAppliedToast, setUndoAppliedToast] = useState<{
    visible: boolean;
    title: string;
    detail: string;
  }>({
    visible: false,
    title: "",
    detail: "",
  });

  const showUndoAppliedToast = useCallback(
    (config: { title: string; detail: string }) => {
      setUndoAppliedToast({
        visible: true,
        title: config.title,
        detail: config.detail,
      });

      setTimeout(() => {
        setUndoAppliedToast({ visible: false, title: "", detail: "" });
      }, 3500);
    },
    []
  );

  const showUndoReportToast = useCallback(
    (config: { message: string; detail: string; onUndo: () => Promise<void> }) => {
      setUndoReportToast({
        visible: true,
        message: config.message,
        detail: config.detail,
        onUndo: config.onUndo,
      });
    },
    []
  );

  const handleUndoReportToast = useCallback(async () => {
    if (!undoReportToast.onUndo || undoReportLoading) return;

    try {
      setUndoReportLoading(true);
      await undoReportToast.onUndo();
      setUndoReportToast({
        visible: false,
        message: "",
        detail: "",
        onUndo: null,
      });
    } finally {
      setUndoReportLoading(false);
    }
  }, [undoReportToast, undoReportLoading]);

  const restorePostToFeed = useCallback((postToRestore: FeedPostDoc) => {
    setFeeds((prev) => {
      if (prev.some((item) => item.id === postToRestore.id)) return prev;
      return [postToRestore, ...prev];
    });
  }, []);

  useEffect(() => {
    if (newPostIds.length === 0) return;

    const mergedPinnedPostIds = [...new Set([...newPostIds, ...pinnedPostIds])];
    setPinnedPostIds(mergedPinnedPostIds);

    if (shouldForceAllNcr && radiusKm !== null) {
      setRadiusKm(null);
    }

    router.setParams({
      showMyNew: undefined,
      newPostId: undefined,
      forceAllNcr: undefined,
    });
    fetchFeeds(false, mergedPinnedPostIds, shouldForceAllNcr ? null : undefined);
  }, [newPostIds.join("|"), shouldForceAllNcr]);

  // =====================================================
  // GET USER LOCATION (OPTIONAL, BUT ENABLE BUTTON WORKS)
  // =====================================================
  const openDeviceSettings = useCallback(() => {
    Linking.openSettings().catch(() => {
      Alert.alert(
        "Settings unavailable",
        "Please enable location services from your device settings."
      );
    });
  }, []);

  const requestUserLocation = useCallback(
    async (showMessage = false) => {
      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();

        if (!servicesEnabled) {
          setLocationStatus("denied");
          setUserLatLng(null);

          if (showMessage) {
            Alert.alert(
              "Turn on location",
              "Enable location services for nearby results.",
              [
                { text: "Cancel", style: "cancel" },
                { text: "Open Settings", onPress: openDeviceSettings },
              ]
            );
          }

          return;
        }

        const permission = await Location.requestForegroundPermissionsAsync();

        setLocationCanAskAgain(permission.canAskAgain !== false);

        if (permission.status !== "granted") {
          setLocationStatus("denied");
          setUserLatLng(null);

          if (showMessage) {
            Alert.alert(
              "Location permission needed",
              permission.canAskAgain === false
                ? "Allow location access in Settings for nearby results."
                : "Allow location access for nearby results.",
              permission.canAskAgain === false
                ? [
                    { text: "Cancel", style: "cancel" },
                    { text: "Open Settings", onPress: openDeviceSettings },
                  ]
                : [{ text: "OK" }]
            );
          }

          return;
        }

        setLocationStatus("granted");

        let loc;

        try {
          loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
        } catch {
          loc = await Location.getLastKnownPositionAsync();
        }

        if (!loc) {
          setLocationStatus("denied");
          setUserLatLng(null);

          if (showMessage) {
            Alert.alert(
              "Location unavailable",
              "Please try again after location services are ready."
            );
          }

          return;
        }

        setUserLatLng({
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        });
      } catch {
        setLocationStatus("denied");
        setUserLatLng(null);

        if (showMessage) {
          Alert.alert(
            "Location unavailable",
            "You can still browse all posts."
          );
        }
      }
    },
    [openDeviceSettings]
  );

  const dismissLocationModal = useCallback(() => {
    setShowLocationModal(false);
    setPendingRadiusKm(null);
  }, []);

  const handleDisableLocation = useCallback(() => {
    setLocationStatus("unknown");
    setUserLatLng(null);
    setRadiusKm(null);
    setPendingRadiusKm(null);
    setShowLocationModal(false);
  }, []);

  const handleEnableLocation = useCallback(async () => {
    if (locationActionLoading) return;

    try {
      setLocationActionLoading(true);
      await requestUserLocation(true);
    } finally {
      setLocationActionLoading(false);
    }
  }, [locationActionLoading, requestUserLocation]);

  const handleRadiusSelect = useCallback(
    (value: number | null) => {
      if (value === null) {
        setPendingRadiusKm(null);
        setRadiusKm(null);
        return;
      }

      if (locationStatus !== "granted") {
        setPendingRadiusKm(value);
        setShowLocationModal(true);
        return;
      }

      setPendingRadiusKm(null);
      setRadiusKm(value);
    },
    [locationStatus]
  );

  useEffect(() => {
    if (locationStatus !== "granted") return;

    if (pendingRadiusKm !== null) {
      setRadiusKm(pendingRadiusKm);
      setPendingRadiusKm(null);
    }

    setShowLocationModal(false);
  }, [locationStatus, pendingRadiusKm]);

  // =====================================================
  // FETCH POSTS (with SAFE IN query)
  // =====================================================
  const fetchFeeds = async (
    refresh = false,
    overridePinnedPostIds?: string[],
    overrideRadiusKm?: number | null
  ) => {
    const runId = fetchFeedsRunId.current + 1;
    fetchFeedsRunId.current = runId;

    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);

      let posts: FeedPostDoc[] = [];
      const pinnedNewPostIds = new Set(
        overridePinnedPostIds ?? pinnedPostIds
      );
      const effectiveRadiusKm =
        overrideRadiusKm !== undefined ? overrideRadiusKm : radiusKm;

            // ✅ If location denied OR missing OR radius = All NCR -> show all posts
      const canUseLocation =
        locationStatus === "granted" &&
        userLatLng &&
        effectiveRadiusKm !== null;

      if (!canUseLocation) {
        const snap = await getDocs(
          query(collection(db, "posts"), orderBy("createdAt", "desc"))
        );
        posts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      } else {
        // ✅ Radius filtering (only when location granted)
        const bounds = geofire.geohashQueryBounds(
          [userLatLng.lat, userLatLng.lng],
          effectiveRadiusKm! * 1000
        );

        const tasks = bounds.map(([start, end]) =>
          getDocs(
            query(
              collection(db, "posts"),
              orderBy("geohash"),
              startAt(start),
              endAt(end)
            )
          )
        );

        const snaps = await Promise.all(tasks);
        const matches: PostDoc[] = [];

        snaps.forEach((s) => {
          s.docs.forEach((d) => {
            const data = d.data() as any;
            if (!data.lat || !data.lng) return;

            const dist = geofire.distanceBetween(
              [data.lat, data.lng],
              [userLatLng.lat, userLatLng.lng]
            );

            if (dist <= effectiveRadiusKm!) {
              matches.push({ id: d.id, ...data, distanceKm: dist });
            }
          });
        });

        posts = matches;
      }

// 🚫 ALWAYS HIDE USER’S OWN POSTS
if (uid) {
  posts = posts.filter((p) => p.userId !== uid || pinnedNewPostIds.has(p.id));
}

      // 🚫 hide posts that the user already LIKED or SAVED


// ================================================
// 🚫 HIDE POSTS USER ALREADY INTERESTED IN
// ================================================
if (uid) {
  const interestSnap = await getDocs(
    query(
      collection(db, "tradeRequests"),
      where("requesterId", "==", uid)
    )
  );

  const interestedIds = new Set<string>();

  interestSnap.forEach((doc) => {
  const t = doc.data();

  if (
    ["To Confirm", "Arrange Meet-Up", "Receive"].includes(t.status)
  ) {
    if (t.requestedPostId) interestedIds.add(t.requestedPostId);
    if (t.offeredPostId) interestedIds.add(t.offeredPostId);
  }
});


  posts = posts.filter((p) => !interestedIds.has(p.id));
}

// ================================================
// 🚫 HIDE REPORTED POSTS & USERS (LOCAL VISIBILITY)
// ================================================
if (uid) {
  const reportSnap = await getDocs(
    query(
      collection(db, "reports"),
      where("reporterId", "==", uid)
    )
  );

  const hiddenPostIds = new Set<string>();
  const hiddenUserIds = new Set<string>();

  reportSnap.forEach((doc) => {
    if (ignoredReportIdsLocal.has(doc.id)) return;

    const r = doc.data();
    if (r.status === "undone") return;

    if (r.postId) hiddenPostIds.add(r.postId);
    if (r.reportedUserId) hiddenUserIds.add(r.reportedUserId);
  });

  posts = posts.filter(
    (p) =>
      !hiddenPostIds.has(p.id) &&
      !hiddenUserIds.has(p.userId || "")
  );
}

// ================================================
// HIDE POSTS BASED ON TRADE STATUS / UNAVAILABLE ITEMS
// ================================================
const hiddenIds = new Set<string>();

const allTradeSnap = await getDocs(collection(db, "tradeRequests"));
const liveTrades = allTradeSnap.docs.map((d) => d.data() as any);

liveTrades.forEach((t) => {
  const hiddenStatuses = [
    "Arrange Meet-Up",
    "Arrange Meet Up",
    "Receive",
    "Completed",
  ];

  if (hiddenStatuses.includes(t.status)) {
    if (t.requestedPostId) hiddenIds.add(t.requestedPostId);
    if (t.offeredPostId) hiddenIds.add(t.offeredPostId);
  }
});

posts = posts.filter((p) => {
  const unavailableStatus = ["Unavailable", "Locked", "Completed"].includes(
    p.status || ""
  );

  return !hiddenIds.has(p.id) && !unavailableStatus && p.isAvailable !== false;
});

// Apply LOCAL hiding (from reports + Undo logic)
posts = posts.filter(
  (p) =>
    !hiddenPostIdsLocal.has(p.id) &&
    !hiddenUserIdsLocal.has(p.userId || "")
);

      if (pinnedNewPostIds.size > 0) {
        const missingNewPostIds = [...pinnedNewPostIds].filter(
          (postId) => !posts.some((post) => post.id === postId)
        );

        if (missingNewPostIds.length > 0) {
          const missingSnaps = await Promise.all(
            missingNewPostIds.map((postId) => getDoc(doc(db, "posts", postId)))
          );

          missingSnaps.forEach((snap) => {
            if (snap.exists()) {
              posts.push({ id: snap.id, ...(snap.data() as any) });
            }
          });
        }
      }

      posts = await decoratePostsWithInteractions(posts, uid);

      posts = posts.map((post) => ({
        ...post,
        isFreshlyPosted: pinnedNewPostIds.has(post.id),
      }));

      const pinnedPosts = posts.filter((post) => post.isFreshlyPosted);
      const regularPosts = posts.filter((post) => !post.isFreshlyPosted);
      const likedOrSavedPosts = regularPosts.filter(
        (post) => post.likedByMe || post.savedByMe
      );
      const normalPosts = regularPosts.filter(
        (post) => !post.likedByMe && !post.savedByMe
      );

      const orderedNormalPosts = shuffleArray(normalPosts);
const orderedLikedOrSavedPosts = shuffleArray(likedOrSavedPosts);

      posts = [
        ...sortByCreatedAtDesc(pinnedPosts),
        ...orderedNormalPosts,
        ...orderedLikedOrSavedPosts,
      ];

      const shouldShowDistance =
        locationStatus === "granted" && userLatLng !== null;

      posts = posts.map((post) => ({
        ...post,
        ...deriveAvailabilityFromTrades(post.id, liveTrades),
        distanceKm:
          shouldShowDistance &&
          typeof post.lat === "number" &&
          typeof post.lng === "number"
            ? geofire.distanceBetween(
                [post.lat, post.lng],
                [userLatLng.lat, userLatLng.lng]
              )
            : undefined,
      }));


      if (fetchFeedsRunId.current === runId) {
        setFeeds(posts);
      }
    } catch (e) {
      console.log("FETCH ERROR:", e);
      Alert.alert("Error", "Failed to load posts.");
    } finally {
      if (fetchFeedsRunId.current === runId) {
        refresh ? setRefreshing(false) : setLoading(false);
      }
    }
  };

const refreshHomeFeed = async () => {
  setPinnedPostIds([]);
  router.setParams({
    showMyNew: undefined,
    newPostId: undefined,
    forceAllNcr: undefined,
  });
  await fetchFeeds(true, []);
};

    useEffect(() => {
    fetchFeeds(false, pinnedPostIds);
  }, [locationStatus, userLatLng, radiusKm, pinnedPostIds.join("|")]);

  useFocusEffect(
  React.useCallback(() => {
    const routeNewPostIds = parseNewPostIds(params.showMyNew || params.newPostId);

    if (routeNewPostIds.length > 0) {
      const mergedPinnedPostIds = [...new Set([...routeNewPostIds, ...pinnedPostIds])];
      setPinnedPostIds(mergedPinnedPostIds);
      if (shouldForceAllNcr && radiusKm !== null) {
        setRadiusKm(null);
      }
      router.setParams({
        showMyNew: undefined,
        newPostId: undefined,
        forceAllNcr: undefined,
      });
      fetchFeeds(false, mergedPinnedPostIds, shouldForceAllNcr ? null : undefined);
      return;
    }

    fetchFeeds(false, pinnedPostIds);
  }, [
    uid,
    params.showMyNew,
    params.newPostId,
    pinnedPostIds.join("|"),
    shouldForceAllNcr,
    radiusKm,
  ])
);

// ============================================
// PART 2 — MAIN UI + HEADER FILTERS + NAVBAR
// ============================================

  // =====================================================
  // HEADER FILTER UI
  // =====================================================
  const HeaderFilters = (
    <View
      style={[
        styles.headerFilters,
        { backgroundColor: theme.background },
        { paddingTop: getMainScreenTopPadding(insets.top) },
      ]}
    >
      {/* SEARCH BUTTON */}
      <View style={styles.searchRow}>
        <TouchableOpacity
          style={[
            styles.searchButton,
            {
              backgroundColor: theme.lightPink,
              borderColor: theme.pinkLavender,
            },
          ]}
          onPress={() => router.push("/search")}
          activeOpacity={0.85}
        >
          <Ionicons
            name="search"
            size={20}
            color={theme.pink}
          />
          <Text
            style={[
              styles.searchPlaceholder,
              { color: theme.textDark },
            ]}
          >
            Search posts, clothes, users...
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.locationQuickButton,
            locationStatus === "granted" && styles.locationQuickButtonActive,
          ]}
          onPress={() => {
            setPendingRadiusKm(null);
            setShowLocationModal(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons
            name={locationStatus === "granted" ? "navigate" : "navigate-outline"}
            size={18}
            color={locationStatus === "granted" ? theme.textLight : theme.pink}
          />
        </TouchableOpacity>
      </View>

      {/* RADIUS CHIPS */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {[
  { label: "All NCR", value: null },
  { label: "5 km", value: 5 },
  { label: "10 km", value: 10 },
  { label: "20 km", value: 20 },
].map((opt, i) => {
          const active = radiusKm === opt.value;
          const lockedByLocation =
            opt.value !== null && locationStatus !== "granted";

          return (
            <TouchableOpacity
              key={i}
              onPress={() => handleRadiusSelect(opt.value)}
              style={[
                styles.chip,
                lockedByLocation && styles.chipDisabled,
                {
                  backgroundColor: active
                    ? theme.pink
                    : theme.lightPink,
                  borderColor: theme.pinkLavender,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? theme.textLight : theme.textDark,
                  fontWeight: "600",
                  opacity: lockedByLocation && !active ? 0.65 : 1,
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );


  const keyExtractor = useCallback((item: FeedPostDoc) => item.id, []);

  const renderFeedItem = useCallback(
    ({ item }: { item: FeedPostDoc }) => (
      <PostCard
        post={item}
        locationEnabled={locationStatus === "granted"}
        onRemove={() =>
          setFeeds((prev) => prev.filter((p) => p.id !== item.id))
        }
        setHiddenPostIdsLocal={setHiddenPostIdsLocal}
        setHiddenUserIdsLocal={setHiddenUserIdsLocal}
        setIgnoredReportIdsLocal={setIgnoredReportIdsLocal}
        showUndoReportToast={showUndoReportToast}
        showUndoAppliedToast={showUndoAppliedToast}
        restorePostToFeed={restorePostToFeed}
        refreshHomeFeed={refreshHomeFeed}
      />
    ),
    [locationStatus, refreshHomeFeed, restorePostToFeed, showUndoAppliedToast, showUndoReportToast]
  );

  // =====================================================
  // MAIN SCREEN RENDER UI
  // =====================================================
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* LOADING STATE */}
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={theme.pink} />
          <Text style={[styles.loadingText, { color: theme.textDark }]}>
            Loading...
          </Text>
        </View>
      ) : (
        <FlatList
          data={feeds}
          keyExtractor={keyExtractor}
          style={styles.feedList}
          contentContainerStyle={{ paddingBottom: 100 }}
          ListHeaderComponent={HeaderFilters}
          stickyHeaderIndices={[0]}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          updateCellsBatchingPeriod={80}
          windowSize={5}
          removeClippedSubviews
          renderItem={renderFeedItem}
          ListEmptyComponent={
            <Text
              style={[styles.centerMsg, { color: theme.textDark }]}
            >
              No posts found.
            </Text>
          }
          refreshing={refreshing}
          onRefresh={refreshHomeFeed}
        />
      )}
      

      {/* =====================================================
          BOTTOM NAVIGATION BAR (PINK THEME)
      ===================================================== */}
      <BottomNavBar activeTab="home" />

      <Modal
        visible={showLocationModal}
        transparent
        animationType="fade"
        onRequestClose={dismissLocationModal}
      >
        <Pressable
          style={styles.locationModalOverlay}
          onPress={dismissLocationModal}
        >
          <Pressable style={styles.locationModalCard} onPress={() => {}}>
            <View style={styles.locationModalIconWrap}>
              <Ionicons
                name={locationStatus === "granted" ? "navigate" : "navigate-outline"}
                size={24}
                color={THEME.pink}
              />
            </View>

            <Text style={styles.locationModalTitle}>Location Preferences</Text>
            <Text style={styles.locationModalMessage}>
              {locationStatus === "granted"
                ? "Nearby mode is on. Posts can show how many kilometers away they are from your current location."
                : locationCanAskAgain
                ? "Turn on location to show kilometer distance and enable nearby filters."
                : "Location access is blocked right now. Open Settings to enable nearby distance and filters again."}
            </Text>

            <View style={styles.locationStatusPill}>
              <Text style={styles.locationStatusPillText}>
                Current status: {locationStatus === "granted" ? "On" : "Off"}
              </Text>
            </View>

            {pendingRadiusKm !== null && locationStatus !== "granted" && (
              <Text style={styles.locationModalHint}>
                {pendingRadiusKm} km will be selected after location turns on.
              </Text>
            )}

            <TouchableOpacity
              style={[
                styles.locationOptionCard,
                locationStatus === "granted" && styles.locationOptionCardActive,
              ]}
              onPress={handleEnableLocation}
              disabled={locationActionLoading}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.locationOptionIcon,
                  locationStatus === "granted" && styles.locationOptionIconActive,
                ]}
              >
                <Ionicons
                  name="radio-button-on"
                  size={18}
                  color={locationStatus === "granted" ? THEME.textLight : THEME.pink}
                />
              </View>

              <View style={styles.locationOptionContent}>
                <Text style={styles.locationOptionTitle}>
                  {locationActionLoading ? "Turning on..." : "Turn On Location"}
                </Text>
                <Text style={styles.locationOptionDescription}>
                  Show kilometer distance from your current location.
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.locationOptionCard,
                locationStatus !== "granted" && styles.locationOptionCardActiveSoft,
              ]}
              onPress={handleDisableLocation}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.locationOptionIcon,
                  locationStatus !== "granted" && styles.locationOptionIconSoft,
                ]}
              >
                <Ionicons
                  name="radio-button-off"
                  size={18}
                  color={locationStatus !== "granted" ? THEME.textDark : THEME.textMuted}
                />
              </View>

              <View style={styles.locationOptionContent}>
                <Text style={styles.locationOptionTitle}>Turn Off Location</Text>
                <Text style={styles.locationOptionDescription}>
                  Keep only the saved address visible on each post.
                </Text>
              </View>
            </TouchableOpacity>

            {locationStatus === "denied" && !locationCanAskAgain && (
              <TouchableOpacity
                style={styles.locationSettingsButton}
                onPress={openDeviceSettings}
                activeOpacity={0.85}
              >
                <Text style={styles.locationSettingsButtonText}>Open Settings</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.locationModalCloseButton}
              onPress={dismissLocationModal}
              activeOpacity={0.85}
            >
              <Text style={styles.locationModalCloseButtonText}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {undoReportToast.visible && (
        <View style={styles.undoToast}>
          <View style={styles.undoToastIcon}>
            <Ionicons name="flag-outline" size={18} color={THEME.textLight} />
          </View>

          <View style={styles.undoToastTextBox}>
            <Text style={styles.undoToastTitle}>{undoReportToast.message}</Text>
            <Text style={styles.undoToastDetail}>{undoReportToast.detail}</Text>
          </View>

          <TouchableOpacity
            style={[styles.undoToastButton, undoReportLoading && styles.undoToastButtonDisabled]}
            onPress={handleUndoReportToast}
            disabled={undoReportLoading}
          >
            <Text style={styles.undoToastButtonText}>
              {undoReportLoading ? "Undoing..." : "Undo"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {undoAppliedToast.visible && (
        <View style={styles.undoAppliedToast}>
          <View style={styles.undoAppliedIcon}>
            <Ionicons name="checkmark-circle-outline" size={21} color={THEME.textLight} />
          </View>

          <View style={styles.undoAppliedTextBox}>
            <Text style={styles.undoAppliedTitle}>{undoAppliedToast.title}</Text>
            <Text style={styles.undoAppliedDetail}>{undoAppliedToast.detail}</Text>
          </View>
        </View>
      )}
    </View>
  );
}
// ============================================
// PART 3 — POSTCARD COMPONENT + MODALS
// ============================================

const PostCard = React.memo(function PostCard({
  post,
  locationEnabled,
  onRemove,
  setHiddenPostIdsLocal,
  setHiddenUserIdsLocal,
  setIgnoredReportIdsLocal,
  showUndoReportToast,
  showUndoAppliedToast,
  restorePostToFeed,
  refreshHomeFeed,
}: {
  post: FeedPostDoc;
  locationEnabled: boolean;
  onRemove: () => void;
  setHiddenPostIdsLocal: React.Dispatch<React.SetStateAction<Set<string>>>;
  setHiddenUserIdsLocal: React.Dispatch<React.SetStateAction<Set<string>>>;
  setIgnoredReportIdsLocal: React.Dispatch<React.SetStateAction<Set<string>>>;
  showUndoReportToast: (config: {
    message: string;
    detail: string;
    onUndo: () => Promise<void>;
  }) => void;
  showUndoAppliedToast: (config: {
    title: string;
    detail: string;
  }) => void;
  restorePostToFeed: (postToRestore: FeedPostDoc) => void;
  refreshHomeFeed: () => void;
}) {


  const router = useRouter();
  const { width } = useWindowDimensions();
  const theme = THEME;

  const uid = getAuth().currentUser?.uid || null;

  // STATES
  const [index, setIndex] = useState(0);
  const [user, setUser] = useState<UserDoc | null>(null);
  const [liked, setLiked] = useState(!!post.likedByMe);
  const [saved, setSaved] = useState(!!post.savedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [saveCount, setSaveCount] = useState(post.saveCount || 0);
  const [showFullDesc, setShowFullDesc] = useState(false);

  const [showInterestModal, setShowInterestModal] = useState(false);
  const [showSwapSelectModal, setShowSwapSelectModal] = useState(false);

  const [mySwapPosts, setMySwapPosts] = useState<PostDoc[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [selectedOfferedPostId, setSelectedOfferedPostId] =
    useState<string | null>(null);

  const [showZoom, setShowZoom] = useState(false);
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

 // REPORT STATES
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
  showCancel?: boolean;
  confirmVariant?: "primary" | "danger";
  detailCard?: {
    imageUri?: string;
    title?: string;
    subtitle?: string;
    metaLines?: string[];
    itemCards?: {
      label: string;
      imageUri?: string;
      title: string;
      subtitle?: string;
      metaLines?: string[];
    }[];
  } | null;
  onConfirm?: (() => void | Promise<void>) | null;
}>({
  visible: false,
  title: "",
  message: "",
  confirmText: "Confirm",
  showCancel: true,
  confirmVariant: "primary",
  detailCard: null,
  onConfirm: null,
});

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

  // DOUBLE TAP LIKE
  const doubleTap = useDoubleTap(async () => {
    if (liked) return;

    await toggleLike(post.id);
    setLiked(true);
    setLikeCount((prev) => prev + 1);
  });

  const images = post.images || [];
  const imageSize = width - 20;

  const category = post.category?.toLowerCase() || "";
  const isSwapPost = category.includes("swap");
  const isGiveawayPost = category.includes("give");

  const distanceText =
    typeof post.distanceKm === "number"
      ? `${post.distanceKm.toFixed(1)} km away`
      : "";
  const totalRatings = Number(user?.totalRatings || 0);
  const displayedRating = Number(
    user?.finalRating ||
      calculateAverageRating(user?.ratingSum, user?.totalRatings) ||
      user?.averageRating ||
      0
  ).toFixed(1);

  // LOAD USER DATA
  useEffect(() => {
    (async () => {
      if (post.userId) {
        const loadedUser = await loadUserProfileWithRating({
          db,
          userId: post.userId,
          fallbackName: "User",
        });

        if (loadedUser) {
          setUser(loadedUser as UserDoc);
        }
      }
    })();
  }, [post.userId]);

  useEffect(() => {
    setLiked(!!post.likedByMe);
    setSaved(!!post.savedByMe);
    setLikeCount(post.likeCount || 0);
    setSaveCount(post.saveCount || 0);
  }, [post.id, post.likedByMe, post.savedByMe, post.likeCount, post.saveCount]);

// LOAD USER'S SWAP POSTS (HIDE BUSY ITEMS: Arrange Meet-Up/Receive/Completed)
const loadMySwapItems = async () => {
  const me = uid;
  if (!me) return;

  try {
    setMyPostsLoading(true);

    const snap = await getDocs(
      query(collection(db, "posts"), where("userId", "==", me))
    );

    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as any),
    }));

    // ✅ keep only MY swap posts
    const mySwapOnly = items.filter((p) =>
      (p.category || "").toLowerCase().includes("swap")
    );

    const ids = mySwapOnly.map((i) => i.id);

    if (ids.length === 0) {
      setMySwapPosts([]);
      return;
    }

    // ✅ statuses that mean item is already "busy" and should NOT be selectable
    // include both spellings to avoid mismatch bugs
    const BUSY_STATUSES = new Set([
      "Arrange Meet-Up",
      "Arrange Meet Up",
      "Receive",
      "Completed",
    ]);

    // Firestore "in" max = 10 → chunk ids
    const chunk = <T,>(arr: T[], size: number) => {
      const out: T[][] = [];
      for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
      return out;
    };

    const idChunks = chunk(ids, 10);

    // ✅ a post can appear as offeredPostId OR requestedPostId
    const tradeSnaps = await Promise.all(
      idChunks.flatMap((c) => [
        getDocs(
          query(collection(db, "tradeRequests"), where("offeredPostId", "in", c))
        ),
        getDocs(
          query(collection(db, "tradeRequests"), where("requestedPostId", "in", c))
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

    // ✅ final selectable items
    const filtered = mySwapOnly.filter((p) => !busyIds.has(p.id));

    setMySwapPosts(filtered);
  } catch (e) {
    console.log("loadMySwapItems error:", e);
    Alert.alert("Error", "Failed to load swap items.");
  } finally {
    setMyPostsLoading(false);
  }
};

  // SWAP PATH
  const handleChooseSwap = async () => {
    setShowInterestModal(false);
    setSelectedOfferedPostId(null);
    await loadMySwapItems();
    setShowSwapSelectModal(true);
  };

  const continueSwapRequest = async () => {
  if (!selectedOfferedPostId || !post.userId) return;

  const success = await createSwapRequest(
    post.id,
    post.userId!,
    selectedOfferedPostId
  );

  if (success) {
    setShowSwapSelectModal(false);
    setSelectedOfferedPostId(null);

    openConfirmModal({
      title: "Swap Request Sent",
      message: "Your swap request has been sent successfully.",
      confirmText: "OK",
      showCancel: false,
      confirmVariant: "primary",
      onConfirm: async () => {},
    });
  }
};

  const continueGiveawayRequest = async () => {
  if (!post.userId) return;

  const success = await createGiveawayRequest(post.id, post.userId!);

  if (success) {
    openConfirmModal({
      title: "Giveaway Request Sent",
      message: "Your giveaway request has been sent successfully.",
      confirmText: "OK",
      showCancel: false,
      confirmVariant: "primary",
      onConfirm: async () => {},
    });
  }
};

  const runRequestedItemGuard = async (
    mode: "giveaway",
    proceed: () => Promise<void>
  ) => {
    const state = await evaluateRequestedItemState(post.id);

    if (state.hasLockedTransaction) {
      return Alert.alert(
        "Item unavailable",
        "This item already has a confirmed arranged transaction and is no longer available for another request."
      );
    }

    if (state.hasToConfirm) {
      return openConfirmModal({
        title: "Warning",
        message:
          mode === "giveaway"
            ? "This item already has a pending to-confirm transaction. You can still send another giveaway request, but the owner may choose another request first. Do you want to continue?"
            : "This item already has a pending to-confirm transaction. Do you want to continue?",
        confirmText: "Yes, Continue",
        confirmVariant: "danger",
        onConfirm: proceed,
      });
    }

    return proceed();
  };

  // IMPORTANT: this warning is only for the current user's offered item.
  // Do not warn User C just because User B's target item already has another To Confirm request.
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
      const selectedOfferedPost = mySwapPosts.find((item) => item.id === selectedOfferedPostId);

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
            selectedOfferedPost?.condition ? `Condition: ${selectedOfferedPost.condition}` : null,
          ]
            .filter(Boolean)
            .join(" • "),
          metaLines: [
            offeredState.transactionType ? `Earlier transaction: ${offeredState.transactionType}` : null,
            offeredState.transactionStatus ? `Status: ${offeredState.transactionStatus}` : null,
            offeredState.createdText ? `Created: ${offeredState.createdText}` : null,
            selectedOfferedPost?.category ? `Category: ${selectedOfferedPost.category}` : null,
            selectedOfferedPost?.measurements ? `Measurements: ${selectedOfferedPost.measurements}` : null,
            selectedOfferedPost?.description ? `Details: ${selectedOfferedPost.description}` : null,
          ].filter(Boolean) as string[],
        },
        onConfirm: proceed,
      });
    }

    return proceed();
  };

  const handleConfirmSwap = async () => {
    if (!selectedOfferedPostId) {
      return Alert.alert("Select one", "Choose a swap item.");
    }
    if (!post.userId) return;

    openConfirmModal({
      title: "Swap Disclaimer",
      message:
        "Please review the reminders below before you continue with this swap request.",
      confirmText: "Agree and Continue",
      confirmVariant: "primary",
      detailCard: {
        title: "Before You Continue",
        subtitle:
          "Proceed only if you fully understand and accept these swap reminders.",
        metaLines: [
          "1. ClosetLoop only connects users and is not responsible for the actual swap outcome.",
          "2. Check carefully if the actual item matches the photos, description, size, and condition before continuing.",
          "3. Coordinate respectfully and verify the item first before handing over your own item.",
          "4. Upload actual item photos only when the app asks for proof.",
          "",
          "Tap Agree and Continue only if you understand these reminders.",
        ],
      },
      onConfirm: () => runSwapOfferedItemGuard(continueSwapRequest),
    });
  };

  // GIVEAWAY PATH
  const handleChooseGive = async () => {
    setShowInterestModal(false);
    if (!post.userId) return;

    openConfirmModal({
      title: "Giveaway Disclaimer",
      message:
        "Please review the reminders below before you continue with this giveaway request.",
      confirmText: "Agree and Continue",
      confirmVariant: "primary",
      detailCard: {
        title: "Before You Continue",
        subtitle: "Proceed only if you fully understand and accept these transaction reminders.",
        metaLines: [
          "1. ClosetLoop only connects users and does not handle payments, meet-ups, or delivery protection.",
          "2. Review the item details carefully before sending your request.",
          "3. Coordinate respectfully and respond honestly during the transaction flow.",
          "4. Upload actual item photos only when the app asks for proof.",
          "",
          "Tap Agree and Continue only if you understand these reminders.",
        ],
      },
      onConfirm: () => runRequestedItemGuard("giveaway", continueGiveawayRequest),
    });
  };

  // DESC + FULL POST DETAILS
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

  async function submitReport(finalReason: string) {
    const uid = getAuth().currentUser?.uid;
    if (!uid) return Alert.alert("Error", "Please login first.");

    if (!post.userId) {
      return Alert.alert("Error", "Reported user not found.");
    }

    const currentReportTarget = reportTarget;
    const reportedUserId = post.userId;
    const now = new Date();

    const reporterSnap = await getDoc(doc(db, "users", uid));
    const reporterName = reporterSnap.exists()
      ? reporterSnap.data().username || "Unknown"
      : "Unknown";

    const reportedSnap = await getDoc(doc(db, "users", reportedUserId));
    const reportedName = reportedSnap.exists()
      ? reportedSnap.data().username || "Unknown"
      : "Unknown";

    const reportRestrictionState = getReportRestrictionState(
      reporterSnap.data() as ReportRestrictionUserData | undefined
    );

    if (reportRestrictionState.isRestricted) {
      setRestrictionMessage("You are temporarily restricted from reporting.");
      setRestrictionDetails(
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
          .join("\n")
      );
      setRestrictionEndsAt(reportRestrictionState.endsAtMs);
      setShowRestrictionModal(true);
      return;
    }

    const fallbackReport = {
      id: `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: currentReportTarget === "post" ? ("POST" as const) : ("USER" as const),
      postId: currentReportTarget === "post" ? post.id : null,
      reporterId: uid,
      reporterUid: uid,
      reportedUserId,
      reporterName,
      reportedName,
      category: finalReason,
      details: finalReason,
      status: "pending" as const,
      createdAt: now,
      sourceScreen: "home" as const,
    };

    let reportRef: { id: string } | null = null;
    let usedFallbackStorage = false;

    try {
      const createdRef = await submitReportToReportsCollection({
        db,
        report: fallbackReport,
      });
      reportRef = { id: createdRef.id };
    } catch (error: any) {
      if (error?.code === "permission-denied") {
        const freshUserSnap = await getDoc(doc(db, "users", uid));
        const freshRestrictionState = getReportRestrictionState(
          freshUserSnap.data() as ReportRestrictionUserData | undefined
        );

        if (freshRestrictionState.isRestricted) {
          setRestrictionMessage("You are temporarily restricted from reporting.");
          setRestrictionDetails(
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
              .join("\n") || "Your reporting access is currently restricted."
          );
          setRestrictionEndsAt(freshRestrictionState.endsAtMs);
          setShowRestrictionModal(true);
          return;
        }

        await saveSubmittedReportToUser({
          db,
          userId: uid,
          report: fallbackReport,
        });

        reportRef = { id: fallbackReport.id };
        usedFallbackStorage = true;
      } else {
        Alert.alert("Error", "Failed to submit report. Please try again.");
        return;
      }
    }

    setShowReasonModal(false);
    setShowCustomReasonModal(false);
    setShowReportOptions(false);
    setCustomReason("");
    setReportTarget(null);

    if (currentReportTarget === "post") {
      setHiddenPostIdsLocal((prev) => {
        const next = new Set(prev);
        next.add(post.id);
        return next;
      });
    } else if (currentReportTarget === "user") {
      setHiddenUserIdsLocal((prev) => {
        const next = new Set(prev);
        next.add(reportedUserId);
        return next;
      });
    }

    onRemove?.();

    showUndoReportToast({
      message:
        currentReportTarget === "user"
          ? "User hidden from your feed"
          : "Post hidden from your feed",
      detail: "Report submitted. Tap Undo if this was a mistake.",
      onUndo: async () => {
        let permanentlyUndone = false;

        if (!usedFallbackStorage && reportRef?.id) {
          try {
            await deleteDoc(doc(db, "reports", reportRef.id));
            permanentlyUndone = true;
          } catch {
            try {
              await updateDoc(doc(db, "reports", reportRef.id), {
                status: "undone",
                undoneAt: new Date(),
              });
              permanentlyUndone = true;
            } catch {
              setIgnoredReportIdsLocal((prev) => {
                const next = new Set(prev);
                next.add(reportRef!.id);
                return next;
              });
            }
          }
        }

        if (currentReportTarget === "post") {
          setHiddenPostIdsLocal((prev) => {
            const next = new Set(prev);
            next.delete(post.id);
            return next;
          });
        }

        if (currentReportTarget === "user") {
          setHiddenUserIdsLocal((prev) => {
            const next = new Set(prev);
            next.delete(reportedUserId);
            return next;
          });
        }

        restorePostToFeed(post);

        if (permanentlyUndone) {
          await refreshHomeFeed();
          showUndoAppliedToast({
            title: "Undo applied",
            detail: "The report was removed and the item is visible again.",
          });
        } else {
          showUndoAppliedToast({
            title: "Undo applied",
            detail: usedFallbackStorage
              ? "The item is visible again on this device."
              : "The item is visible again on this device. To keep it visible after restarting, allow users to delete or mark their own reports as undone in Firestore rules.",
          });
        }
      },
    });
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
        ? "Are you sure you want to report this user? This will hide their posts from your Home feed."
        : "Are you sure you want to report this post? This will hide it from your Home feed.",
    confirmText: "Report",
    confirmVariant: "danger",
    detailCard: {
      imageUri: post.images?.[0] || user?.photoURL || "",
      title: reportTarget === "user" ? user?.username || "Reported user" : itemTitle,
      subtitle:
        reportTarget === "user"
          ? "User report"
          : [
              displayClothingType ? `Type: ${displayClothingType}` : null,
              itemSize ? `Size: ${itemSize}` : null,
              itemCondition ? `Condition: ${itemCondition}` : null,
            ]
              .filter(Boolean)
              .join(" • "),
      metaLines: [
        `Reason: ${reason}`,
        post.category ? `Category: ${post.category}` : null,
        post.location ? `Location: ${post.location}` : null,
      ].filter(Boolean) as string[],
    },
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
        ? "Are you sure you want to report this user? This will hide their posts from your Home feed."
        : "Are you sure you want to report this post? This will hide it from your Home feed.",
    confirmText: "Report",
    confirmVariant: "danger",
    detailCard: {
      imageUri: post.images?.[0] || user?.photoURL || "",
      title: reportTarget === "user" ? user?.username || "Reported user" : itemTitle,
      subtitle:
        reportTarget === "user"
          ? "User report"
          : [
              displayClothingType ? `Type: ${displayClothingType}` : null,
              itemSize ? `Size: ${itemSize}` : null,
              itemCondition ? `Condition: ${itemCondition}` : null,
            ]
              .filter(Boolean)
              .join(" • "),
      metaLines: [
        `Reason: ${finalReason}`,
        post.category ? `Category: ${post.category}` : null,
        post.location ? `Location: ${post.location}` : null,
      ].filter(Boolean) as string[],
    },
    onConfirm: () => submitReport(finalReason),
  });
}

function closeConfirmModal() {
  setConfirmConfig((prev) => ({
    ...prev,
    visible: false,
    detailCard: null,
    onConfirm: null,
    showCancel: true,
  }));
}

function openConfirmModal(config: {
  title: string;
  message: string;
  confirmText: string;
  showCancel?: boolean;
  confirmVariant?: "primary" | "danger";
  detailCard?: {
    imageUri?: string;
    title?: string;
    subtitle?: string;
    metaLines?: string[];
    itemCards?: {
      label: string;
      imageUri?: string;
      title: string;
      subtitle?: string;
      metaLines?: string[];
    }[];
  } | null;
  onConfirm: () => void | Promise<void>;
}) {
  setConfirmConfig({
    visible: true,
    title: config.title,
    message: config.message,
    confirmText: config.confirmText,
    showCancel: config.showCancel ?? true,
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

async function handleOpenReportOptions() {
  const currentUid = getAuth().currentUser?.uid;

  if (!currentUid) {
    Alert.alert("Error", "Please login first.");
    return;
  }

  try {
    const reportRestrictionDoc = await getDoc(doc(db, "users", currentUid));
    const reportRestrictionState = getReportRestrictionState(
      reportRestrictionDoc.data() as ReportRestrictionUserData | undefined
    );

    if (reportRestrictionState.isRestricted) {
      setRestrictionMessage("You are temporarily restricted from reporting.");
      setRestrictionDetails(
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
          .join("\n")
      );
      setRestrictionEndsAt(reportRestrictionState.endsAtMs);
      setShowRestrictionModal(true);
      return;
    }

    setShowReportOptions(true);
  } catch (error) {
    console.log("Report restriction precheck error:", error);
    Alert.alert("Error", "Unable to check restriction. Please try again.");
  }
}

  return (
    <View
      style={[
        styles.feedItem,
        {
          backgroundColor: theme.cardBackground,
          borderColor: theme.cardBorder,
        },
      ]}
    >
      {/* HEADER */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() =>
            post.userId &&
            router.push({
              pathname: "/homeUserProfile",
              params: { userId: post.userId },
            })
          }
          style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
        >
          {user?.photoURL ? (
            <Image
              source={{ uri: user.photoURL }}
              style={styles.profileImage}
            />
          ) : (
            <View
  style={[
    styles.profileImage,
    {
      backgroundColor: THEME.lightPink,
      justifyContent: "center",
      alignItems: "center",
    },
  ]}
>
  <Ionicons name="person" size={18} color={THEME.pink} />
</View>

          )}

          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.username, { color: theme.pink }]}>
              {user?.username || "User"}
            </Text>
            <View style={styles.userMetaRow}>
              <Ionicons name="star" size={12} color="#F59E0B" />
              <Text style={[styles.userRatingText, { color: theme.textDark }]}>
                {totalRatings > 0
                  ? `${displayedRating} (${totalRatings})`
                  : "No ratings yet"}
              </Text>
            </View>
            <>
              <Text style={[styles.locationText, { color: theme.textDark }]}>
                {post.location || "Unknown"}
              </Text>

              {locationEnabled && !!distanceText && (
                <Text style={[styles.distanceText, { color: theme.textDark }]}>
                  {distanceText}
                </Text>
              )}
            </>

          </View>
        </TouchableOpacity>

        {/* CATEGORY + MENU */}
        <View style={styles.headerRight}>
  {post.category && (
    <View style={[styles.categoryBadge, { backgroundColor: isGiveawayPost ? theme.pink : theme.green }]}>
      <Text style={styles.categoryText}>{post.category}</Text>
    </View>
  )}

          {/* REPORT MENU BUTTON */}
          <TouchableOpacity onPress={handleOpenReportOptions}>
            <Ionicons name="ellipsis-vertical" size={20} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* IMAGES */}
      <View style={{ position: "relative" }}>
        <Pressable
          onPressOut={doubleTap}
          onLongPress={() => setShowZoom(true)}
        >
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) =>
              setIndex(Math.round(e.nativeEvent.contentOffset.x / imageSize))
            }
            scrollEventThrottle={16}
          >
            {images.map((img, i) => (
              <Image
                key={i}
                source={{ uri: img }}
                style={{
                  width: imageSize,
                  height: imageSize,
                  backgroundColor: THEME.inactiveIcon,
                }}
              />
            ))}
          </ScrollView>
        </Pressable>

        {images.length > 0 && (
          <View style={styles.counterBox}>
            <Text style={styles.counterText}>
              {index + 1}/{images.length}
            </Text>
          </View>
        )}
      </View>

      {/* DETAILS */}
      <View style={styles.detailsBox}>
        {post.isFreshlyPosted && (
          <View style={styles.newPostBadge}>
            <Text style={styles.newPostBadgeText}>Newly posted</Text>
          </View>
        )}

        <Text style={styles.itemTitleText}>{itemTitle}</Text>

        {!!desc && (
          <Text style={[styles.description, { color: theme.textDark }]}>
            {showFullDesc ? desc : shortDesc}
          </Text>
        )}

        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Text style={styles.metaEmoji}>👕</Text>
            <Text style={[styles.metaText, { color: theme.textDark }]}> 
              {displayClothingType}
            </Text>
          </View>

          <View style={styles.metaPill}>
            <Text style={styles.metaEmoji}>📏</Text>
            <Text style={[styles.metaText, { color: theme.textDark }]}> 
              {itemSize}
            </Text>
          </View>

          <View style={styles.metaPill}>
            <Text style={styles.metaEmoji}>✨</Text>
            <Text style={[styles.metaText, { color: theme.textDark }]}> 
              {itemCondition}
            </Text>
          </View>
        </View>

        {(hasDescriptionSeeMore || hasMoreDetails) && (
          <>
            <TouchableOpacity onPress={() => setShowFullDesc(!showFullDesc)}>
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
                  <Text style={styles.extraText}>Category: {post.category}</Text>
                )}

                {!!displayClothingType && displayClothingType !== "N/A" && (
                  <Text style={styles.extraText}>Type: {displayClothingType}</Text>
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
                  <Text style={styles.extraText}>Audience: {itemAudience}</Text>
                )}

                {!!post.fit && (
                  <Text style={styles.extraText}>Fit / Style: {post.fit}</Text>
                )}

                {!!itemMeasurements && (
                  <Text style={styles.extraText}>
                    Measurements: {itemMeasurements}
                  </Text>
                )}

                {!!itemDefects &&
                  itemDefects.trim() !== "" &&
                  itemDefects !== "N/A" && (
                    <Text style={styles.extraText}>Defects: {itemDefects}</Text>
                  )}

                {!!post.extraDetails && (
                  <Text style={styles.extraText}>
                    Extra Details: {post.extraDetails}
                  </Text>
                )}

                {!!post.location && (
                  <Text style={styles.extraText}>Location: {post.location}</Text>
                )}

              </View>
            )}
          </>
        )}

        {/* ACTIONS */}
        <View style={styles.actionRow}>
          {/* LIKE */}
          <TouchableOpacity
            onPress={async () => {
              const nextLiked = !liked;
              await toggleLike(post.id);
              setLiked(nextLiked);
              setLikeCount((prev) => Math.max(0, prev + (nextLiked ? 1 : -1)));
            }}
            style={styles.actionButton}
          >
            <Ionicons
              name={liked ? "heart" : "heart-outline"}
              size={24}
              color={liked ? theme.heartActive : theme.inactiveIcon}
            />
            <Text style={[styles.actionCountText, { color: theme.textDark }]}>
              {likeCount}
            </Text>
          </TouchableOpacity>

          {/* SAVE */}
          <TouchableOpacity
            onPress={async () => {
              const nextSaved = !saved;
              await toggleSave(post.id);
              setSaved(nextSaved);
              setSaveCount((prev) => Math.max(0, prev + (nextSaved ? 1 : -1)));
            }}
            style={styles.actionButton}
          >
            <Ionicons
              name={saved ? "bookmark" : "bookmark-outline"}
              size={24}
              color={saved ? theme.pink : theme.inactiveIcon}
            />
            <Text style={[styles.actionCountText, { color: theme.textDark }]}>
              {saveCount}
            </Text>
          </TouchableOpacity>

          {/* INTEREST BUTTON */}
          <TouchableOpacity
            style={[
              styles.tradeBtn,
              { backgroundColor: theme.green },
            ]}
            onPress={async () => {
              try {
                const currentUid = getAuth().currentUser?.uid;

                if (!currentUid) {
                  Alert.alert("Error", "Please login first.");
                  return;
                }

                const userSnap = await getDoc(doc(db, "users", currentUid));
                const userData = userSnap.exists() ? userSnap.data() : null;

                const now = Date.now();
                const restrictedUntil =
                  userData?.tradeSuspendedUntil?.toDate?.()?.getTime?.() ||
                  userData?.tradeRestrictedUntil?.toDate?.()?.getTime?.() ||
                  userData?.tradingSuspendedUntil?.toDate?.()?.getTime?.() ||
                  0;

                const isRestricted =
                  userData?.tradeLimitedFeatures === true && restrictedUntil > now;

                if (isRestricted) {
                  setRestrictionMessage(
                    "You are temporarily restricted from starting transactions."
                  );
                  setRestrictionDetails(
                    `Restriction ends in: ${formatRestrictionCountdown(restrictedUntil)}`
                  );
                  setRestrictionEndsAt(restrictedUntil);
                  setShowRestrictionModal(true);
                  return;
                }

                setShowInterestModal(true);
              } catch (error) {
                console.log("Restriction check error:", error);
                Alert.alert("Error", "Unable to check restriction. Please try again.");
              }
            }}
          >
            <Ionicons name="swap-horizontal" size={20} color="#fff" />
            <Text style={styles.tradeText}>I&apos;m Interested</Text>
          </TouchableOpacity>
        </View>
      </View>
      

      {/* ============================================
            INTEREST MODAL
      ============================================ */}
      <Modal visible={showInterestModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>What would you like to do?</Text>
            <Text style={styles.modalDescription}>
              Choose how you want to proceed with this item.
            </Text>

            {isSwapPost && (
              <TouchableOpacity
                style={styles.modalBtn}
                onPress={handleChooseSwap}
              >
                <Text style={styles.modalBtnText}>Swap with my item</Text>
              </TouchableOpacity>
            )}

            {isGiveawayPost && (
              <TouchableOpacity
                style={styles.modalBtn}
                onPress={handleChooseGive}
              >
                <Text style={styles.modalBtnText}>Receive as giveaway</Text>
              </TouchableOpacity>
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

      {/* ============================================
            SWAP ITEM SELECT MODAL
      ============================================ */}
      <Modal visible={showSwapSelectModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: "75%" }]}>
            <Text style={styles.modalTitle}>Choose your swap item</Text>
            <Text style={styles.modalDescription}>
              Select one of your swap posts below, then send the request directly.
            </Text>

            {myPostsLoading ? (
              <ActivityIndicator size="large" color={theme.pink} />
            ) : mySwapPosts.length === 0 ? (
              <>
                <Text style={styles.emptyModalText}>
  You have no swap items.
</Text>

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
                style={styles.swapList}
                contentContainerStyle={styles.swapListContent}
                initialNumToRender={5}
                maxToRenderPerBatch={5}
                windowSize={5}
                removeClippedSubviews
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const selected = selectedOfferedPostId === item.id;
                  const itemLabel =
                    item.itemTitle ||
                    item.clothingType ||
                    item.otherClothingType ||
                    "Swap item";
                  const itemSizeLabel = item.size || item.customSize || "N/A";
                  const itemConditionLabel =
                    item.condition === "Other"
                      ? item.customCondition || "Other"
                      : item.condition || item.customCondition || "N/A";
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
                      <View style={styles.myPostTextWrap}>
                        <Text style={styles.myPostTitle}>
                          {itemLabel}
                        </Text>
                        <Text style={styles.myPostMeta}>
                          Size: {itemSizeLabel} • Condition: {itemConditionLabel}
                        </Text>
                        {!!item.location && (
                          <Text style={styles.myPostMetaSecondary}>
                            {item.location}
                          </Text>
                        )}
                      </View>
                      <Ionicons
                        name={selected ? "checkmark-circle" : "ellipse-outline"}
                        size={22}
                        color={selected ? THEME.pink : THEME.textLightMuted}
                      />
                    </TouchableOpacity>
                  );
                }}
              />
            )}

            {mySwapPosts.length > 0 && !myPostsLoading && (
              <TouchableOpacity
                style={[
                  styles.modalBtn,
                  styles.swapSubmitButton,
                  !selectedOfferedPostId && styles.swapSubmitButtonDisabled,
                ]}
                onPress={handleConfirmSwap}
                disabled={!selectedOfferedPostId}
              >
                <Text style={styles.modalBtnText}>Send Swap Request</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => {
                setShowSwapSelectModal(false);
                setSelectedOfferedPostId(null);
              }}
            >
              <Text style={styles.modalCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* ZOOM VIEWER MODAL */}
<Modal
  visible={showZoom}
  transparent
  animationType="fade"
  onRequestClose={() => setShowZoom(false)}
>
  <ImageViewer
    imageUrls={(post.images || []).map((img) => ({ url: img }))}
    index={index}
    enableSwipeDown
    onSwipeDown={() => setShowZoom(false)}
    saveToLocalByLongPress={false}
  />

  {/* Close button */}
      <TouchableOpacity
    onPress={() => setShowZoom(false)}
    style={{
      position: "absolute",
      top: 40,
      right: 20,
      backgroundColor: "rgba(0,0,0,0.6)",
      padding: 8,
      borderRadius: 20,
    }}
  >
    <Ionicons name="close" size={24} color="#fff" />
  </TouchableOpacity>
</Modal>

{/* RESTRICTION MODAL */}
<Modal
  visible={showRestrictionModal}
  transparent
  animationType="fade"
  onRequestClose={closeRestrictionModal}
>
  <Pressable style={styles.restrictionModalOverlay} onPress={closeRestrictionModal}>
    <Pressable style={styles.restrictionModalCard} onPress={() => {}}>
      <ScrollView
        style={styles.restrictionModalScroll}
        contentContainerStyle={styles.restrictionModalScrollContent}
        showsVerticalScrollIndicator={false}
      >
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
      </ScrollView>

      <TouchableOpacity
        style={styles.restrictionCloseButton}
        onPress={closeRestrictionModal}
      >
        <Text style={styles.restrictionCloseButtonText}>Close</Text>
      </TouchableOpacity>
    </Pressable>
  </Pressable>
</Modal>

{/* REPORT OPTIONS MODAL - styled like Confirm Transaction */}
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
        <TouchableOpacity
          onPress={() => setShowReportOptions(false)}
          style={styles.reportHeaderButton}
        >
          <Ionicons name="close" size={22} color={THEME.textDark} />
        </TouchableOpacity>
      </View>

      <Text style={styles.reportIntroText}>
        Choose what you want to report. Your report will be sent to the admin for review.
      </Text>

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
          <Ionicons name="document-text-outline" size={22} color={THEME.pink} />
        </View>

        <View style={styles.reportOptionTextWrap}>
          <Text style={styles.reportOptionTitle}>Report Post</Text>
          <Text style={styles.reportOptionSubtitle}>
            Report inappropriate item details, prohibited content, scams, or spam.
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
          <Ionicons name="person-circle-outline" size={22} color={THEME.pink} />
        </View>

        <View style={styles.reportOptionTextWrap}>
          <Text style={styles.reportOptionTitle}>Report User</Text>
          <Text style={styles.reportOptionSubtitle}>
            Report unsafe behavior, harassment, suspicious activity, or fake accounts.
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

{/* REPORT REASON MODAL - styled like Confirm Transaction */}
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

        <Text style={styles.reportModalTitleCentered}>
          {reportTarget === "user" ? "Report User" : "Report Post"}
        </Text>

        <TouchableOpacity
          onPress={() => {
            setShowReasonModal(false);
            setReportTarget(null);
          }}
          style={styles.reportHeaderButton}
        >
          <Ionicons name="close" size={22} color={THEME.textDark} />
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
        {(reportTarget === "user" ? REPORT_USER_REASONS : REPORT_POST_REASONS).map(
          (reason) => (
            <TouchableOpacity
              key={reason}
              style={styles.reportReasonCard}
              onPress={() => handleSelectReason(reason)}
              activeOpacity={0.85}
            >
              <View style={styles.reportReasonLeft}>
                
                <Text style={styles.reportReasonText}>{reason}</Text>
              </View>

              <Ionicons name="chevron-forward" size={17} color={THEME.textLightMuted} />
            </TouchableOpacity>
          )
        )}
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

{/* CUSTOM REASON MODAL - styled like Confirm Transaction */}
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

      <Text style={styles.reportIntroText}>
        Please describe the issue clearly so the admin can review it properly.
      </Text>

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

        <TouchableOpacity
          style={styles.reportSubmitButton}
          onPress={submitCustomReason}
        >
          <Text style={styles.reportSubmitButtonText}>Submit Report</Text>
        </TouchableOpacity>
      </View>
    </View>
  </View>
</Modal>

{/* STYLED CONFIRMATION MODAL */}
<Modal
  visible={confirmConfig.visible}
  transparent
  animationType="fade"
  onRequestClose={closeConfirmModal}
>
  <View style={styles.confirmOverlay}>
    <View style={styles.confirmCard}>
      <ScrollView
        style={styles.confirmScroll}
        contentContainerStyle={styles.confirmScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.confirmIconWrap,
            confirmConfig.confirmVariant === "danger"
              ? styles.confirmIconDanger
              : styles.confirmIconPrimary,
          ]}
        >
          <Ionicons
            name={confirmConfig.confirmVariant === "danger" ? "warning-outline" : "help-outline"}
            size={24}
            color={THEME.textLight}
          />
        </View>

        <Text style={styles.confirmTitle}>{confirmConfig.title}</Text>
        <Text style={styles.confirmMessage}>{confirmConfig.message}</Text>

        {confirmConfig.detailCard && (
          <View style={styles.confirmDetailCard}>
            {!!confirmConfig.detailCard.title && (
              <Text style={styles.confirmDetailTitle}>{confirmConfig.detailCard.title}</Text>
            )}
            {!!confirmConfig.detailCard.subtitle && (
              <Text style={styles.confirmDetailSubtitle}>{confirmConfig.detailCard.subtitle}</Text>
            )}
            {!!confirmConfig.detailCard.metaLines?.length && (
              <View style={{ marginBottom: confirmConfig.detailCard.itemCards?.length ? 12 : 0 }}>
                {confirmConfig.detailCard.metaLines.map((line, idx) => {
                  const isSpacer = line.trim() === "";

                  if (isSpacer) {
                    return <View key={`meta-spacer-${idx}`} style={{ height: 6 }} />;
                  }

                  return (
                    <Text
                      key={`meta-line-${idx}`}
                      style={styles.confirmDetailMeta}
                    >
                      {line}
                    </Text>
                  );
                })}
              </View>
            )}

            {!!confirmConfig.detailCard.itemCards?.length ? (
              <View style={styles.confirmTwoItemsWrap}>
                {confirmConfig.detailCard.itemCards.map((item, idx) => (
                  <View key={`${item.label}-${idx}`} style={styles.confirmSwapItemCard}>
                    <View style={styles.confirmSwapItemLabelRow}>
                      <Ionicons
                        name={idx === 0 ? "shirt-outline" : "swap-horizontal"}
                        size={15}
                        color={THEME.pink}
                      />
                      <Text style={styles.confirmDetailSectionLabel}>{item.label}</Text>
                    </View>

                    <View style={styles.confirmSwapItemRow}>
                      {item.imageUri ? (
                        <Image source={{ uri: item.imageUri }} style={styles.confirmDetailImage} />
                      ) : (
                        <View style={styles.confirmDetailImageFallback}>
                          <Ionicons name="image-outline" size={22} color={THEME.textLightMuted} />
                        </View>
                      )}

                      <View style={styles.confirmDetailContent}>
                        <Text style={styles.confirmSwapItemTitle}>{item.title}</Text>
                        {!!item.subtitle && (
                          <Text style={styles.confirmDetailSubtitle}>{item.subtitle}</Text>
                        )}
                        {(item.metaLines || []).map((line, lineIdx) => (
                          <Text key={`${line}-${lineIdx}`} style={styles.confirmDetailMeta}>
                            {line}
                          </Text>
                        ))}
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.confirmSingleDetailRow}>
                {!!confirmConfig.detailCard.imageUri && (
                  <Image
                    source={{ uri: confirmConfig.detailCard.imageUri }}
                    style={styles.confirmDetailImage}
                  />
                )}

                <View style={styles.confirmDetailContent}>
                  {(confirmConfig.detailCard.metaLines || []).map((line, idx) => {
                    const isSectionHeader = line === "Item You Want" || line === "Item You Offer";
                    const isSpacer = line.trim() === "";

                    if (isSpacer) {
                      return <View key={`spacer-${idx}`} style={{ height: 6 }} />;
                    }

                    return (
                      <Text
                        key={`${line}-${idx}`}
                        style={isSectionHeader ? styles.confirmDetailSectionLabel : styles.confirmDetailMeta}
                      >
                        {line}
                      </Text>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <View style={styles.confirmActions}>
        {confirmConfig.showCancel !== false && (
          <TouchableOpacity style={styles.confirmCancelBtn} onPress={closeConfirmModal}>
            <Text style={styles.confirmCancelText}>Cancel</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.confirmActionBtn,
            confirmConfig.showCancel === false && styles.confirmActionBtnFullWidth,
            confirmConfig.confirmVariant === "danger"
              ? styles.confirmDangerBtn
              : styles.confirmPrimaryBtn,
          ]}
          onPress={handleModalConfirm}
        >
          <Text style={styles.confirmActionText}>{confirmConfig.confirmText}</Text>
        </TouchableOpacity>
      </View>
    </View>
  </View>
</Modal>

    </View>
    
  );
});
// ============================================
// PART 4 — FINAL STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1 },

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
    maxHeight: "82%",
    backgroundColor: THEME.cardBackground,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: "stretch",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  confirmScroll: {
    width: "100%",
  },

  confirmScrollContent: {
    paddingBottom: 4,
  },

  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    alignSelf: "center",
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
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 16,
    padding: 12,
    marginBottom: 4,
  },

  confirmSingleDetailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  confirmTwoItemsWrap: {
    width: "100%",
    gap: 10,
  },

  confirmSwapItemCard: {
    backgroundColor: THEME.cardBackground,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 14,
    padding: 10,
  },

  confirmSwapItemLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 6,
  },

  confirmSwapItemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  confirmSwapItemTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
    marginBottom: 3,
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

  confirmDetailSectionLabel: {
    fontSize: 12,
    color: THEME.pink,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginTop: 2,
    marginBottom: 3,
  },

  confirmActions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    marginTop: 16,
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

  confirmActionBtnFullWidth: {
    flex: 0,
    width: "100%",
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

  undoToast: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 86,
    backgroundColor: "#2C2C2C",
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },

  undoToastIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.pink,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  undoToastTextBox: {
    flex: 1,
    marginRight: 10,
  },

  undoToastTitle: {
    color: THEME.textLight,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2,
  },

  undoToastDetail: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
    lineHeight: 15,
  },

  undoToastButton: {
    backgroundColor: THEME.textLight,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },

  undoToastButtonDisabled: {
    opacity: 0.65,
  },

  undoToastButtonText: {
    color: THEME.pink,
    fontWeight: "900",
    fontSize: 12,
  },

  undoAppliedToast: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: 86,
    backgroundColor: THEME.cardBackground,
    borderRadius: 20,
    paddingVertical: 13,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },

  undoAppliedIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.green,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },

  undoAppliedTextBox: {
    flex: 1,
  },

  undoAppliedTitle: {
    color: THEME.textDark,
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 2,
  },

  undoAppliedDetail: {
    color: THEME.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },

  centerMsg: {
    textAlign: "center",
    marginTop: 20,
    fontSize: 14,
    fontWeight: "500",
  },

  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 8,
    fontSize: 14,
  },

  // HEADER FILTERS
  headerFilters: {
    paddingHorizontal: 10,
    paddingTop: 35,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderColor: THEME.cardBorder,
  },

  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },

  searchButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 45,
  },

  searchPlaceholder: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "500",
  },

  locationQuickButton: {
    width: 45,
    height: 45,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 14,
    backgroundColor: THEME.lightPink,
  },

  locationQuickButtonActive: {
    backgroundColor: THEME.pink,
    borderColor: THEME.pink,
  },

  locationModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.38)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },

  locationModalCard: {
    width: "100%",
    maxWidth: 380,
    alignSelf: "center",
    backgroundColor: THEME.cardBackground,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },

  locationModalIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    alignSelf: "center",
    marginBottom: 14,
  },

  locationModalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
    textAlign: "center",
  },

  locationModalMessage: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: THEME.textMuted,
    textAlign: "center",
  },

  locationStatusPill: {
    alignSelf: "center",
    marginTop: 14,
    backgroundColor: THEME.background,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  locationStatusPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.textDark,
  },

  locationModalHint: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 17,
    color: THEME.pink,
    textAlign: "center",
  },

  locationOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: "#FFF8FB",
    padding: 14,
    marginTop: 12,
  },

  locationOptionCardActive: {
    borderColor: THEME.pink,
    backgroundColor: THEME.lightPink,
  },

  locationOptionCardActiveSoft: {
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
  },

  locationOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.cardBackground,
    marginRight: 12,
  },

  locationOptionIconActive: {
    backgroundColor: THEME.pink,
  },

  locationOptionIconSoft: {
    backgroundColor: THEME.lightPink,
  },

  locationOptionContent: {
    flex: 1,
  },

  locationOptionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
  },

  locationOptionDescription: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 17,
    color: THEME.textMuted,
  },

  locationSettingsButton: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    backgroundColor: THEME.cardBackground,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
  },

  locationSettingsButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: THEME.textDark,
  },

  locationModalCloseButton: {
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: THEME.pink,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
  },

  locationModalCloseButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textLight,
  },

  locationPermissionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    marginRight: 10,
  },

  locationPermissionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: THEME.textDark,
    marginBottom: 2,
  },

  locationPermissionText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: THEME.textMuted,
  },

  locationPermissionButton: {
    marginLeft: 10,
    backgroundColor: THEME.pink,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },

  locationPermissionButtonText: {
    color: THEME.textLight,
    fontSize: 12,
    fontWeight: "900",
  },

  chipsRow: {
  paddingVertical: 6,
  flexDirection: "row",
  justifyContent: "space-between", // 🔥 Equal spacing
  width: "100%",
},

chip: {
  borderWidth: 1,
  paddingVertical: 8,
  paddingHorizontal: 14,
  borderRadius: 16,
  minWidth: 70,                    // 🔥 Same width
  alignItems: "center",            // centers text inside
  borderColor: THEME.pinkLavender,
  backgroundColor: THEME.lightPink,
},

chipDisabled: {
  opacity: 0.8,
},

chipActive: {
  backgroundColor: THEME.pink,
  borderColor: THEME.pink,
},


  feedList: {
    flex: 1,
    paddingHorizontal: 10,
  },

  // POST CARD
  feedItem: {
    marginVertical: 10,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },

  // HEADER ROW INSIDE CARD
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    justifyContent: "space-between",
  },

  profileImage: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },

  username: {
    fontWeight: "700",
    fontSize: 15,
  },
  userMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  userRatingText: {
    fontSize: 11.5,
    fontWeight: "600",
  },

  locationText: {
    fontSize: 12,
    marginTop: 2,
  },

  distanceText: {
    fontSize: 12,
    marginTop: 1,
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

  // IMAGE COUNTER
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

  // DETAILS BOX
  detailsBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  newPostBadge: {
    alignSelf: "flex-start",
    backgroundColor: THEME.mint,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },

  newPostBadgeText: {
    color: THEME.textDark,
    fontSize: 11,
    fontWeight: "700",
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

  seeMoreText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: THEME.pink,
  },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 4,
    gap: 10,
  },

  metaPill: {
    flexDirection: "row",
    alignItems: "center",
  },

  metaText: {
    fontSize: 12,
  },

  // ACTION ROW
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 12,
  },

  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 2,
  },

  actionCountText: {
    fontSize: 13,
    fontWeight: "700",
  },
  metaEmoji: {
    fontSize: 14,
  },

  tradeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: THEME.green,
    gap: 8,
    marginLeft: "auto",
  },

  tradeText: {
    color: THEME.textLight,
    fontSize: 14,
    fontWeight: "900",
  },

  // NAVBAR
  navBar: {
  height: 70,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-evenly", // 🔥 EVEN spacing
  borderTopWidth: 1,
  borderColor: THEME.cardBorder,
  backgroundColor: THEME.background,
  paddingHorizontal: 10,
},

navItem: {
  flex: 1,                         // 🔥 Makes each item equal width
  alignItems: "center",
  justifyContent: "center",
},

  navText: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "600",
    color: THEME.textDark,
  },

  // MODALS
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  modalBox: {
    width: "90%",
    maxWidth: 380,
    backgroundColor: THEME.cardBackground,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    elevation: 10,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
    color: THEME.textDark,
  },

  modalDescription: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    color: THEME.textMuted,
    marginBottom: 14,
  },

  modalBtn: {
    backgroundColor: THEME.pink,
    paddingVertical: 12,
    borderRadius: 12,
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

  swapList: {
    marginBottom: 6,
  },

  swapListContent: {
    paddingBottom: 4,
  },

  // REPORT MODALS (Confirm Transaction inspired)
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
    borderColor: THEME.pinkLavender,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  reportHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },

  reportHeaderButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },

  reportModalTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },

  reportIntroText: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
    marginBottom: 14,
  },

  reportOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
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
    backgroundColor: THEME.lightPink,
    marginRight: 12,
  },

  reportOptionTextWrap: {
    flex: 1,
  },

  reportOptionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textDark,
  },

  reportOptionSubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 17,
    marginTop: 3,
  },

  reportReasonScroll: {
    maxHeight: 320,
  },

  reportReasonScrollContent: {
    paddingBottom: 4,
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
    borderColor: THEME.pinkLavender,
    marginBottom: 10,
  },

  reportReasonLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },

  reportReasonDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    marginRight: 10,
  },

  reportReasonText: {
    flex: 1,
    fontSize: 14,
    color: THEME.textDark,
    fontWeight: "700",
  },

  reportSecondaryButton: {
    borderWidth: 1.5,
    borderColor: THEME.pinkLavender,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: THEME.cardBackground,
  },

  reportSecondaryButtonText: {
    color: THEME.textDark,
    fontSize: 14,
    fontWeight: "700",
  },

  reportInput: {
    backgroundColor: "#FFF8FB",
    minHeight: 130,
  },

  reportActionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },

  reportBackButton: {
    borderWidth: 1.5,
    borderColor: THEME.pinkLavender,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    backgroundColor: THEME.cardBackground,
  },

  reportBackButtonText: {
    color: THEME.textDark,
    fontSize: 14,
    fontWeight: "700",
  },

  reportSubmitButton: {
    backgroundColor: THEME.pink,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },

  reportSubmitButtonText: {
    color: THEME.textLight,
    fontSize: 14,
    fontWeight: "800",
  },

  // MY SWAP POSTS LIST
  myPostItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 14,
    marginBottom: 10,
    backgroundColor: "#FFF8FB",
  },

  myPostItemSelected: {
    borderColor: THEME.pink,
    backgroundColor: THEME.lightPink,
  },

  myPostImage: {
    width: 58,
    height: 58,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: THEME.cardBorder,
  },

  myPostTextWrap: {
    flex: 1,
    paddingRight: 12,
  },

  myPostTitle: {
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 3,
    color: THEME.textDark,
  },

  myPostMeta: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 17,
  },

  myPostMetaSecondary: {
    marginTop: 4,
    fontSize: 11.5,
    lineHeight: 16,
    color: THEME.textLightMuted,
  },

  swapSubmitButton: {
    marginTop: 10,
  },

  swapSubmitButtonDisabled: {
    opacity: 0.55,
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
emptyModalText: {
  textAlign: "center",
  marginBottom: 12,
  fontSize: 14,
  color: THEME.textMuted,
  lineHeight: 20,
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
    maxHeight: "82%",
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
    alignItems: "stretch",
  },
  restrictionModalScroll: {
    width: "100%",
  },
  restrictionModalScrollContent: {
    alignItems: "center",
    paddingBottom: 4,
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
