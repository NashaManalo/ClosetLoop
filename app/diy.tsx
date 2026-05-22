import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextLayoutEventData,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";
import {
  getReportRestrictionState,
  ReportRestrictionUserData,
} from "../src/utils/transactionRules";
import BottomNavBar from "./components/BottomNavBar";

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

const REPORT_DIY_REASONS = [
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

function toMillis(value: any) {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value?.seconds === "number") return value.seconds * 1000;
  return 0;
}

function sortTutorialsForFeed(items: any[]) {
  const freshItems = items
    .filter((item) => !item.likedByMe && !item.savedByMe)
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  const interactedItems = items
    .filter((item) => item.likedByMe || item.savedByMe)
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  return [...freshItems, ...interactedItems];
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

function ExpandableDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const [isLong, setIsLong] = useState(false);

  const handleTextLayout = (
    e: NativeSyntheticEvent<TextLayoutEventData>
  ) => {
    if (e.nativeEvent.lines.length > 2) {
      setIsLong(true);
    }
  };

  if (!text?.trim()) return null;

  return (
    <View style={styles.descriptionWrap}>
      <Text
        style={styles.descriptionText}
        numberOfLines={expanded ? undefined : 2}
        onTextLayout={handleTextLayout}
      >
        {text}
      </Text>

      {isLong && (
        <TouchableOpacity onPress={() => setExpanded((prev) => !prev)}>
          <Text style={styles.seeMoreText}>
            {expanded ? "See less" : "See more"}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function DiyScreen() {
  const router = useRouter();
  const uid = getAuth().currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [tutorials, setTutorials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [imageLoaded, setImageLoaded] = useState<Record<string, boolean>>({});
  const [profileLoaded, setProfileLoaded] = useState<Record<string, boolean>>(
    {}
  );

  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reasonModalVisible, setReasonModalVisible] = useState(false);
  const [customReasonModalVisible, setCustomReasonModalVisible] = useState(false);
  const [manageModalVisible, setManageModalVisible] = useState(false);

  const [customReason, setCustomReason] = useState("");

  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [reportTarget, setReportTarget] = useState<"diy" | "user" | null>(null);

  const [hiddenDIYIdsLocal, setHiddenDIYIdsLocal] = useState<Set<string>>(
    new Set()
  );
  const [hiddenUserIdsLocal, setHiddenUserIdsLocal] = useState<Set<string>>(
    new Set()
  );

  const [confirmConfig, setConfirmConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    confirmVariant?: "primary" | "danger";
    onConfirm?: (() => void | Promise<void>) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmVariant: "primary",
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

  const showReportRestrictionNotice = (
    reportRestrictionState: ReturnType<typeof getReportRestrictionState>,
    fallbackDetails = "Your reporting access is currently restricted."
  ) => {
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
        .join("\n") || fallbackDetails
    );
    setRestrictionEndsAt(reportRestrictionState.endsAtMs);
    setShowRestrictionModal(true);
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

  const loadDIY = async (refresh = false) => {
    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);

      const diyQuery = query(
        collection(db, "diyPosts"),
        orderBy("createdAt", "desc")
      );
      const diySnap = await getDocs(diyQuery);

      let items = await Promise.all(
        diySnap.docs.map(async (docSnap) => {
          const data: any = { id: docSnap.id, ...docSnap.data() };

          if (data.userID) {
            const userSnap = await getDoc(doc(db, "users", data.userID));
            if (userSnap.exists()) {
              const u = userSnap.data() as any;
              data.username =
                u.username || u.displayName || u.name || "User";
              data.userPhoto = u.photoURL || null;
            }
          }

          return {
            ...data,
            likeCount: 0,
            saveCount: 0,
            likedByMe: false,
            savedByMe: false,
          };
        })
      );

      items = items.filter((item) => {
        if (hiddenDIYIdsLocal.has(item.id)) return false;
        if (hiddenUserIdsLocal.has(item.userID)) return false;
        return true;
      });

      const diyIds = items.map((item) => item.id);

      const likeCounts: Record<string, number> = {};
      const saveCounts: Record<string, number> = {};
      const likedIds = new Set<string>();
      const savedIds = new Set<string>();

      if (diyIds.length > 0) {
        const chunk = <T,>(arr: T[], size: number) => {
          const out: T[][] = [];
          for (let i = 0; i < arr.length; i += size) {
            out.push(arr.slice(i, i + size));
          }
          return out;
        };

        const idChunks = chunk(diyIds, 10);

        const [likeSnaps, saveSnaps] = await Promise.all([
          Promise.all(
            idChunks.map((ids) =>
              getDocs(
                query(collection(db, "likes"), where("postId", "in", ids))
              )
            )
          ),
          Promise.all(
            idChunks.map((ids) =>
              getDocs(
                query(collection(db, "saves"), where("postId", "in", ids))
              )
            )
          ),
        ]);

        likeSnaps.forEach((snap) => {
          snap.forEach((d) => {
            const data = d.data() as any;
            const postId = data.postId;
            const targetType = data.targetType;

            if (!postId || !diyIds.includes(postId)) return;
            if (targetType && targetType !== "DIY") return;

            likeCounts[postId] = (likeCounts[postId] || 0) + 1;
            if (data.userId === uid) likedIds.add(postId);
          });
        });

        saveSnaps.forEach((snap) => {
          snap.forEach((d) => {
            const data = d.data() as any;
            const postId = data.postId;
            const targetType = data.targetType;

            if (!postId || !diyIds.includes(postId)) return;
            if (targetType && targetType !== "DIY") return;

            saveCounts[postId] = (saveCounts[postId] || 0) + 1;
            if (data.userId === uid) savedIds.add(postId);
          });
        });
      }

      const enriched = items.map((item) => ({
        ...item,
        likeCount: likeCounts[item.id] || 0,
        saveCount: saveCounts[item.id] || 0,
        likedByMe: likedIds.has(item.id),
        savedByMe: savedIds.has(item.id),
      }));

      const sorted = sortTutorialsForFeed(enriched);

      setTutorials(sorted);

      sorted
        .flatMap((item) => [item.thumbnail, item.userPhoto])
        .filter(Boolean)
        .forEach((uri: string) => {
          Image.prefetch(uri).catch(() => null);
        });
    } catch (e) {
      console.log("DIY FETCH ERROR:", e);
      Alert.alert("Error", "Failed to load DIY tutorials.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDIY();
  }, [hiddenDIYIdsLocal, hiddenUserIdsLocal]);

  useFocusEffect(
    useCallback(() => {
      loadDIY();
    }, [hiddenDIYIdsLocal, hiddenUserIdsLocal])
  );

  const refreshDIYFeed = async () => {
    await loadDIY(true);
  };

  const toggleLike = async (item: any) => {
    if (!uid) {
      Alert.alert("Login required", "Please sign in to like DIY posts.");
      return;
    }

    const alreadyLiked = !!item.likedByMe;

    setTutorials((prev) =>
      sortTutorialsForFeed(
        prev.map((x) =>
          x.id === item.id
            ? {
                ...x,
                likedByMe: !alreadyLiked,
                likeCount: Math.max(
                  0,
                  (x.likeCount || 0) + (alreadyLiked ? -1 : 1)
                ),
              }
            : x
        )
      )
    );

    try {
      const q = query(
        collection(db, "likes"),
        where("userId", "==", uid),
        where("postId", "==", item.id)
      );
      const snap = await getDocs(q);

      const existingDIY = snap.docs.find((d) => {
        const data = d.data() as any;
        return !data.targetType || data.targetType === "DIY";
      });

      if (existingDIY) {
        await deleteDoc(doc(db, "likes", existingDIY.id));
      } else {
        await addDoc(collection(db, "likes"), {
          userId: uid,
          postId: item.id,
          targetType: "DIY",
          createdAt: new Date(),
        });
      }
    } catch (e) {
      console.log("LIKE ERROR:", e);
      Alert.alert("Error", "Failed to update like.");
      await loadDIY(true);
    }
  };

  const toggleSave = async (item: any) => {
    if (!uid) {
      Alert.alert("Login required", "Please sign in to save DIY posts.");
      return;
    }

    const alreadySaved = !!item.savedByMe;

    setTutorials((prev) =>
      sortTutorialsForFeed(
        prev.map((x) =>
          x.id === item.id
            ? {
                ...x,
                savedByMe: !alreadySaved,
                saveCount: Math.max(
                  0,
                  (x.saveCount || 0) + (alreadySaved ? -1 : 1)
                ),
              }
            : x
        )
      )
    );

    try {
      const q = query(
        collection(db, "saves"),
        where("userId", "==", uid),
        where("postId", "==", item.id)
      );
      const snap = await getDocs(q);

      const existingDIY = snap.docs.find((d) => {
        const data = d.data() as any;
        return !data.targetType || data.targetType === "DIY";
      });

      if (existingDIY) {
        await deleteDoc(doc(db, "saves", existingDIY.id));
      } else {
        await addDoc(collection(db, "saves"), {
          userId: uid,
          postId: item.id,
          targetType: "DIY",
          createdAt: new Date(),
        });
      }
    } catch (e) {
      console.log("SAVE ERROR:", e);
      Alert.alert("Error", "Failed to update save.");
      await loadDIY(true);
    }
  };

  function closeConfirmModal() {
    setConfirmConfig((prev) => ({
      ...prev,
      visible: false,
      onConfirm: null,
    }));
  }

  function openConfirmModal(config: {
    title: string;
    message: string;
    confirmText: string;
    confirmVariant?: "primary" | "danger";
    onConfirm: () => void | Promise<void>;
  }) {
    setConfirmConfig({
      visible: true,
      title: config.title,
      message: config.message,
      confirmText: config.confirmText,
      confirmVariant: config.confirmVariant || "primary",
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

  const submitReport = async (reason: string) => {
    if (!uid || !selectedItem || !reportTarget) {
      Alert.alert("Error", "Missing report details.");
      return;
    }

    const currentTarget = reportTarget;
    const currentItem = selectedItem;

    const trimmedReason = reason.trim();
    const isOtherReason =
      trimmedReason !== OTHER_LABEL &&
      !REPORT_DIY_REASONS.includes(trimmedReason) &&
      !REPORT_USER_REASONS.includes(trimmedReason);

    try {
      const reportRestrictionDoc = await getDoc(doc(db, "users", uid));
      const reportRestrictionState = getReportRestrictionState(
        reportRestrictionDoc.data() as ReportRestrictionUserData | undefined
      );

      if (reportRestrictionState.isRestricted) {
        setReasonModalVisible(false);
        setCustomReasonModalVisible(false);
        setReportModalVisible(false);
        setCustomReason("");
        setReportTarget(null);
        showReportRestrictionNotice(reportRestrictionState);
        return;
      }

      const payload = {
        id: `diy-feed-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: currentTarget === "diy" ? "DIY_POST" : "USER",
        reason: isOtherReason ? "Other" : trimmedReason,
        category: isOtherReason ? "Other" : trimmedReason,
        details: trimmedReason,
        other_label: isOtherReason ? trimmedReason : "",
        createdAt: new Date(),
        reporterId: uid,
        reporterUid: uid,
        reportedUserId: currentItem.userID || "",
        postId: currentTarget === "diy" ? currentItem.id : null,
        reportedPostId: currentTarget === "diy" ? currentItem.id : "",
        diyTitle: currentTarget === "diy" ? currentItem.title || "" : "",
        diyCategory: currentTarget === "diy" ? currentItem.category || "" : "",
        diyDifficulty:
          currentTarget === "diy" ? currentItem.difficulty || "" : "",
        status: "pending",
        sourceScreen: "diy",
      };

      let reportRef: { id: string } | null = null;
      let usedFallbackStorage = false;

      try {
        const createdRef = await addDoc(collection(db, "reports"), payload);
        reportRef = { id: createdRef.id };
      } catch (error: any) {
        if (error?.code !== "permission-denied") {
          throw error;
        }

        console.log("DIY report fallback: saving to submittedReports", error);
        await saveSubmittedReportToUser({
          db,
          userId: uid,
          report: payload,
        });

        reportRef = { id: payload.id };
        usedFallbackStorage = true;
      }

      if (currentTarget === "diy") {
        setHiddenDIYIdsLocal((prev) => {
          const next = new Set(prev);
          next.add(currentItem.id);
          return next;
        });
      } else {
        setHiddenUserIdsLocal((prev) => {
          const next = new Set(prev);
          next.add(currentItem.userID);
          return next;
        });
      }

      setTutorials((prev) =>
        prev.filter((item) =>
          currentTarget === "diy"
            ? item.id !== currentItem.id
            : item.userID !== currentItem.userID
        )
      );

      setReasonModalVisible(false);
      setCustomReasonModalVisible(false);
      setReportModalVisible(false);
      setCustomReason("");
      setSelectedItem(null);
      setReportTarget(null);

      Alert.alert(
        "Report submitted",
        currentTarget === "user"
          ? "This user is now hidden from your DIY feed."
          : "This DIY is now hidden from your DIY feed.",
        [
          {
            text: "Undo",
            onPress: async () => {
              try {
                if (!usedFallbackStorage && reportRef) {
                  await deleteDoc(doc(db, "reports", reportRef.id));
                }

                if (currentTarget === "diy") {
                  setHiddenDIYIdsLocal((prev) => {
                    const next = new Set(prev);
                    next.delete(currentItem.id);
                    return next;
                  });
                } else {
                  setHiddenUserIdsLocal((prev) => {
                    const next = new Set(prev);
                    next.delete(currentItem.userID);
                    return next;
                  });
                }

                await refreshDIYFeed();
              } catch (undoError) {
                console.log("UNDO REPORT ERROR:", undoError);
                Alert.alert("Error", "Failed to undo report.");
              }
            },
          },
          { text: "OK" },
        ]
      );
    } catch (e: any) {
      console.log("REPORT ERROR:", e);

      if (e?.code === "permission-denied") {
        try {
          const freshRestrictionDoc = await getDoc(doc(db, "users", uid));
          const freshRestrictionState = getReportRestrictionState(
            freshRestrictionDoc.data() as ReportRestrictionUserData | undefined
          );

          showReportRestrictionNotice(freshRestrictionState);
          return;
        } catch (restrictionError) {
          console.log("DIY report restriction refresh error:", restrictionError);
        }
      }

      Alert.alert("Error", "Failed to submit report.");
    }
  };

  const handleSelectReason = (reason: string) => {
    if (reason === OTHER_LABEL) {
      setReasonModalVisible(false);
      setCustomReasonModalVisible(true);
      return;
    }

    setReasonModalVisible(false);

    openConfirmModal({
      title: reportTarget === "user" ? "Report User" : "Report DIY",
      message:
        reportTarget === "user"
          ? "Are you sure you want to report this user? This will hide their DIY posts from your DIY feed."
          : "Are you sure you want to report this DIY? This will hide it from your DIY feed.",
      confirmText: "Report",
      confirmVariant: "danger",
      onConfirm: () => submitReport(reason),
    });
  };

  const submitCustomReason = () => {
    const finalReason = customReason.trim();

    if (!finalReason) {
      Alert.alert("Missing reason", "Please enter a report reason.");
      return;
    }

    setCustomReasonModalVisible(false);

    openConfirmModal({
      title: reportTarget === "user" ? "Report User" : "Report DIY",
      message:
        reportTarget === "user"
          ? "Are you sure you want to report this user? This will hide their DIY posts from your DIY feed."
          : "Are you sure you want to report this DIY? This will hide it from your DIY feed.",
      confirmText: "Report",
      confirmVariant: "danger",
      onConfirm: () => submitReport(finalReason),
    });
  };

  const confirmDelete = (id: string) => {
    Alert.alert("Delete DIY", "Are you sure you want to delete this?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteDIY(id),
      },
    ]);
  };

  const deleteDIY = async (id: string) => {
    try {
      await deleteDoc(doc(db, "diyPosts", id));
      setTutorials((prev) => prev.filter((item) => item.id !== id));
      Alert.alert("Success", "DIY deleted.");
    } catch (e) {
      console.log("DELETE ERROR:", e);
      Alert.alert("Error", "Failed to delete DIY.");
    }
  };

  const openReportMenu = async () => {
    if (!uid) {
      Alert.alert("Error", "Please login first.");
      return;
    }

    try {
      const reportRestrictionDoc = await getDoc(doc(db, "users", uid));
      const reportRestrictionState = getReportRestrictionState(
        reportRestrictionDoc.data() as ReportRestrictionUserData | undefined
      );

      if (reportRestrictionState.isRestricted) {
        showReportRestrictionNotice(reportRestrictionState);
        return;
      }

      setReportModalVisible(true);
    } catch (error) {
      console.log("DIY report restriction precheck error:", error);
      Alert.alert("Error", "Unable to check restriction. Please try again.");
    }
  };

  const openMenu = (item: any) => {
    setSelectedItem(item);
    if (item.userID === uid) {
      setManageModalVisible(true);
    } else {
      void openReportMenu();
    }
  };

  const renderCard = ({ item }: { item: any }) => {
    const liked = !!item.likedByMe;
    const saved = !!item.savedByMe;

    return (
      <View style={styles.feedCard}>
        <View style={styles.feedHeader}>
          <TouchableOpacity
            style={styles.profileRow}
            onPress={() =>
              router.push({
                pathname: "/searchAccountProfile",
                params: { userId: item.userID },
              })
            }
          >
            {item.userPhoto ? (
              <View style={styles.avatarWrap}>
                {!profileLoaded[item.id] && (
                  <View style={[styles.avatar, styles.avatarPlaceholder]}>
                    <ActivityIndicator size="small" color={THEME.pink} />
                  </View>
                )}
                <Image
                  source={{ uri: item.userPhoto, cache: "force-cache" }}
                  style={styles.avatar}
                  onLoadEnd={() =>
                    setProfileLoaded((prev) => ({ ...prev, [item.id]: true }))
                  }
                />
              </View>
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={18} color={THEME.textDark} />
              </View>
            )}

            <View style={styles.nameWrap}>
              <Text style={styles.usernameText}>{item.username || "User"}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => openMenu(item)}
          >
            <Ionicons
              name="ellipsis-vertical"
              size={20}
              color={THEME.textDark}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.96}
          onPress={() =>
            router.push({ pathname: "/diyDetails", params: { id: item.id } })
          }
        >
          <View style={styles.imageWrap}>
            {item.thumbnail ? (
              <>
                {!imageLoaded[item.id] && (
                  <View style={[styles.feedImage, styles.imagePlaceholder]}>
                    <ActivityIndicator size="small" color={THEME.pink} />
                  </View>
                )}
                <Image
                  source={{ uri: item.thumbnail, cache: "force-cache" }}
                  style={styles.feedImage}
                  resizeMode="cover"
                  fadeDuration={0}
                  progressiveRenderingEnabled
                  onLoadEnd={() =>
                    setImageLoaded((prev) => ({ ...prev, [item.id]: true }))
                  }
                />
              </>
            ) : (
              <View style={[styles.feedImage, styles.imagePlaceholder]}>
                <Ionicons name="image-outline" size={32} color={THEME.pink} />
              </View>
            )}
          </View>

          <View style={styles.contentArea}>
            <Text style={styles.titleText}>{item.title || "DIY Tutorial"}</Text>

            <ExpandableDescription text={item.description || ""} />

            <View style={styles.metaRowWrap}>
              <View style={styles.metaPill}>
                <Ionicons name="pricetag-outline" size={14} color={THEME.pink} />
                <Text style={styles.metaPillText}>
                  {item.category || "Uncategorized"}
                </Text>
              </View>

              <View style={styles.metaPill}>
                <Ionicons
                  name="barbell-outline"
                  size={14}
                  color={THEME.green}
                />
                <Text style={styles.metaPillText}>
                  {item.difficulty || "Unknown"}
                </Text>
              </View>

              {!!item.estimatedTime && (
                <View style={styles.metaPill}>
                  <Ionicons
                    name="time-outline"
                    size={14}
                    color={THEME.pink}
                  />
                  <Text style={styles.metaPillText}>{item.estimatedTime}</Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => toggleLike(item)}
            style={styles.actionButton}
            activeOpacity={0.8}
          >
            <Ionicons
              name={liked ? "heart" : "heart-outline"}
              size={24}
              color={liked ? THEME.pink : THEME.inactiveIcon}
            />
            <Text style={styles.actionCountText}>
              {item.likeCount || 0}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => toggleSave(item)}
            style={styles.actionButton}
            activeOpacity={0.8}
          >
            <Ionicons
              name={saved ? "bookmark" : "bookmark-outline"}
              size={22}
              color={saved ? THEME.pink : THEME.inactiveIcon}
            />
            <Text style={styles.actionCountText}>
              {item.saveCount || 0}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const HeaderFilters = (
    <View style={styles.headerFilters}>
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.searchButton}
        onPress={() => router.push("/searchDIYBar")}
      >
        <Ionicons name="search" size={20} color={THEME.pink} />
        <Text style={styles.searchPlaceholder}>
          Search DIY, accounts, posts...
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: THEME.background }]}
      edges={["top", "left", "right"]}
    >
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={THEME.pink} />
          <Text style={styles.loadingText}>Loading DIY tutorials...</Text>
        </View>
      ) : tutorials.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>No DIY tutorials yet.</Text>
        </View>
      ) : (
        <FlatList
          data={tutorials}
          keyExtractor={(item) => item.id}
          renderItem={renderCard}
          contentContainerStyle={[styles.listContent, { paddingBottom: 100 + insets.bottom }]}
          ListHeaderComponent={HeaderFilters}
          stickyHeaderIndices={[0]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadDIY(true)}
              colors={[THEME.pink]}
              tintColor={THEME.pink}
            />
          }
        />
      )}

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

      {/* REPORT OPTIONS MODAL - same format as Home */}
      <Modal
        transparent
        visible={reportModalVisible}
        animationType="fade"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <View style={styles.reportModalOverlay}>
          <View style={styles.reportModalCard}>
            <View style={styles.reportHeaderRow}>
              <View style={styles.reportHeaderButton} />
              <Text style={styles.reportModalTitleCentered}>Report</Text>
              <TouchableOpacity onPress={() => setReportModalVisible(false)} style={styles.reportHeaderButton}>
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Choose what you want to report. Your report will be sent to the admin for review.
            </Text>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setReportTarget("diy");
                setReportModalVisible(false);
                setReasonModalVisible(true);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="document-text-outline" size={22} color={THEME.pink} />
              </View>
              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report DIY</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Report inappropriate DIY content, unsafe instructions, scams, spam, or prohibited content.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setReportTarget("user");
                setReportModalVisible(false);
                setReasonModalVisible(true);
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

            <TouchableOpacity style={styles.reportSecondaryButton} onPress={() => setReportModalVisible(false)}>
              <Text style={styles.reportSecondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* REPORT REASON MODAL - same format as Home */}
      <Modal
        transparent
        visible={reasonModalVisible}
        animationType="fade"
        onRequestClose={() => {
          setReasonModalVisible(false);
          setReportModalVisible(true);
        }}
      >
        <View style={styles.reportModalOverlay}>
          <View style={[styles.reportModalCard, { maxHeight: "78%" }]}>
            <View style={styles.reportHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setReasonModalVisible(false);
                  setReportModalVisible(true);
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.reportModalTitleCentered}>
                {reportTarget === "user" ? "Report User" : "Report DIY"}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setReasonModalVisible(false);
                  setReportTarget(null);
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>Select the reason that best describes the issue.</Text>

            <ScrollView style={styles.reportReasonScroll} contentContainerStyle={styles.reportReasonScrollContent} showsVerticalScrollIndicator={false}>
              {(reportTarget === "user" ? REPORT_USER_REASONS : REPORT_DIY_REASONS).map((reason) => (
                <TouchableOpacity key={reason} style={styles.reportReasonCard} onPress={() => handleSelectReason(reason)} activeOpacity={0.85}>
                  <View style={styles.reportReasonLeft}>
                    <Text style={styles.reportReasonText}>{reason}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={THEME.textLightMuted} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.reportSecondaryButton}
              onPress={() => {
                setReasonModalVisible(false);
                setReportModalVisible(true);
              }}
            >
              <Text style={styles.reportSecondaryButtonText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* CUSTOM REASON MODAL - same format as Home */}
      <Modal
        transparent
        visible={customReasonModalVisible}
        animationType="fade"
        onRequestClose={() => {
          setCustomReasonModalVisible(false);
          setReasonModalVisible(true);
        }}
      >
        <View style={styles.reportModalOverlay}>
          <View style={styles.reportModalCard}>
            <View style={styles.reportHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setCustomReasonModalVisible(false);
                  setReasonModalVisible(true);
                }}
                style={styles.reportHeaderButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.reportModalTitleCentered}>Custom Reason</Text>
              <TouchableOpacity
                onPress={() => {
                  setCustomReasonModalVisible(false);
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
                  setCustomReasonModalVisible(false);
                  setReasonModalVisible(true);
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

      <Modal transparent visible={manageModalVisible} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>DIY Options</Text>

            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setManageModalVisible(false);
                if (selectedItem) {
                  router.push({
                    pathname: "/editDiy",
                    params: { id: selectedItem.id },
                  });
                }
              }}
            >
              <Text style={styles.modalBtnText}>Edit DIY</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setManageModalVisible(false);
                if (selectedItem) {
                  confirmDelete(selectedItem.id);
                }
              }}
            >
              <Text style={styles.modalBtnText}>Delete DIY</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setManageModalVisible(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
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
                color="#fff"
              />
            </View>

            <Text style={styles.confirmTitle}>{confirmConfig.title}</Text>
            <Text style={styles.confirmMessage}>{confirmConfig.message}</Text>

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

      <BottomNavBar activeTab="diy" addRoute="/addDiy" profileRoute="/profile" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  headerFilters: {
    paddingHorizontal: 10,
    paddingTop: 15,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
  },

  searchButton: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 45,
    backgroundColor: THEME.lightPink,
    borderColor: THEME.pinkLavender,
    marginBottom: 8,
  },

  searchPlaceholder: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "500",
    color: THEME.textDark,
  },

  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 110,
  },

  loadingText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: THEME.textDark,
  },

  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 110,
  },

  emptyText: {
    fontSize: 16,
    color: THEME.textDark,
  },

  listContent: {
    paddingHorizontal: 10,
    paddingBottom: 115,
  },

  feedCard: {
    width: "100%",
    alignSelf: "center",
    backgroundColor: THEME.cardBackground,
    borderColor: THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
    marginVertical: 10,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },

  feedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 12,
    paddingRight: 12,
    paddingVertical: 10,
    backgroundColor: THEME.cardBackground,
  },

  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  avatarWrap: {
    width: 40,
    height: 40,
    marginRight: 12,
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.lightPink,
  },

  avatarPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  nameWrap: {
    flex: 1,
    paddingLeft: 4,
  },

  usernameText: {
    fontSize: 15,
    fontWeight: "700",
    color: THEME.textDark,
  },

  menuButton: {
    padding: 4,
  },

  imageWrap: {
    width: "100%",
    backgroundColor: "#f7eef4",
  },

  feedImage: {
    width: "100%",
    height: 320,
    backgroundColor: "#f7eef4",
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  contentArea: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: THEME.cardBackground,
  },

  titleText: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
    lineHeight: 24,
    marginBottom: 8,
  },

  descriptionWrap: {
    marginBottom: 10,
  },

  descriptionText: {
    fontSize: 14,
    lineHeight: 21,
    color: THEME.textDark,
  },

  seeMoreText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: THEME.pink,
  },

  metaRowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.cardBackground,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },

  metaPillText: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: "700",
    color: THEME.textDark,
  },

  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 2,
    backgroundColor: THEME.cardBackground,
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

  customReasonInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 10,
    minHeight: 80,
    textAlignVertical: "top",
    marginBottom: 12,
    backgroundColor: THEME.cardBackground,
    color: THEME.textDark,
  },

  // REPORT MODALS - Home format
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
  reportOptionTextWrap: { flex: 1 },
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
  reportReasonScroll: { maxHeight: 320 },
  reportReasonScrollContent: { paddingBottom: 4 },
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
    backgroundColor: "#e85d75",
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
    backgroundColor: "#e85d75",
  },

  confirmActionText: {
    color: THEME.textLight,
    fontWeight: "700",
    fontSize: 14,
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

  navTextActive: {
    color: THEME.pink,
  },
});
