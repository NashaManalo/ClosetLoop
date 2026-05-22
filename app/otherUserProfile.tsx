import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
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
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";

import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";
import {
  calculateAverageRating,
  calculateFinalDisplayedRating,
  deriveAvailabilityFromTrades,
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
  likeCount?: number;
  saveCount?: number;
  likedByMe?: boolean;
  savedByMe?: boolean;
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

const REPORT_POST_REASONS = [
  "Misleading item details",
  "Wrong category or spam",
  "Inappropriate photo or content",
  "Counterfeit or suspicious item",
  "Scam or Fraud Behavior",
  "Suspicious Activity",
  OTHER_LABEL,
];

async function toggleLike(postId: string) {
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

async function toggleSave(postId: string) {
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

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function decoratePostsWithInteractions(
  items: ContentCard[],
  uid: string | null
) {
  if (items.length === 0) return items;

  const likeCounts: Record<string, number> = {};
  const saveCounts: Record<string, number> = {};
  const likedIds = new Set<string>();
  const savedIds = new Set<string>();
  const postIds = items.map((item) => item.id);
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
    snap.forEach((docSnap) => {
      const data = docSnap.data() as any;
      const postId = data.postId;
      if (!postId) return;
      likeCounts[postId] = (likeCounts[postId] || 0) + 1;
      if (uid && data.userId === uid) likedIds.add(postId);
    });
  });

  saveSnaps.forEach((snap) => {
    snap.forEach((docSnap) => {
      const data = docSnap.data() as any;
      const postId = data.postId;
      if (!postId) return;
      saveCounts[postId] = (saveCounts[postId] || 0) + 1;
      if (uid && data.userId === uid) savedIds.add(postId);
    });
  });

  return items.map((item) => ({
    ...item,
    likeCount: likeCounts[item.id] || 0,
    saveCount: saveCounts[item.id] || 0,
    likedByMe: likedIds.has(item.id),
    savedByMe: savedIds.has(item.id),
  }));
}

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

function OtherUserPostCard({
  item,
  profilePhotoUrl,
  username,
  onReportPost,
  onToggleLike,
  onToggleSave,
}: {
  item: ContentCard;
  profilePhotoUrl?: string;
  username?: string;
  onReportPost: (item: ContentCard) => void;
  onToggleLike: (item: ContentCard) => Promise<void>;
  onToggleSave: (item: ContentCard) => Promise<void>;
}) {
  const { width } = useWindowDimensions();
  const [imageIndex, setImageIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const images = (item.images || []).filter(Boolean);
  const desc = getDescription(item);
  const hasLongDescription = desc.length > 120;
  const availability = getAvailability(item);
  const unavailable = availability === "Unavailable";
  const imageWidth = Math.max(width - 24, 0);

  return (
    <View style={styles.fullPostCard}>
      <View style={styles.postOwnerRow}>
        {profilePhotoUrl ? (
          <Image source={{ uri: profilePhotoUrl }} style={styles.smallAvatar} />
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

        <TouchableOpacity
          style={styles.postReportButton}
          onPress={() => onReportPost(item)}
        >
          <Ionicons name="flag-outline" size={16} color={THEME.pink} />
          <Text style={styles.postReportButtonText}>Report Post</Text>
        </TouchableOpacity>
      </View>

      {images.length > 0 ? (
        <View style={styles.fullPostMediaWrap}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(event) =>
              setImageIndex(
                Math.round(event.nativeEvent.contentOffset.x / imageWidth)
              )
            }
            scrollEventThrottle={16}
          >
            {images.map((uri, index) => (
              <Image
                key={`${item.id}-${uri}-${index}`}
                source={{ uri }}
                style={[styles.fullPostImage, { width: imageWidth }]}
              />
            ))}
          </ScrollView>

          {images.length > 1 && (
            <View style={styles.fullPostCounterBox}>
              <Text style={styles.fullPostCounterText}>
                {imageIndex + 1}/{images.length}
              </Text>
            </View>
          )}
        </View>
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
              unavailable ? styles.unavailableBadge : styles.availableBadge,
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

        {!!desc && (
          <Text style={styles.fullPostDesc}>
            {expanded || !hasLongDescription
              ? desc
              : `${desc.slice(0, 120).trim()}...`}
          </Text>
        )}

        {(hasLongDescription || !!item.clothingType || !!item.customSize || !!item.customCondition) && (
          <>
            <TouchableOpacity onPress={() => setExpanded((prev) => !prev)}>
              <Text style={styles.postSeeMoreText}>
                {expanded ? "See Less" : "See More"}
              </Text>
            </TouchableOpacity>

            {expanded && (
              <View style={styles.postExpandedDetails}>
                {!!item.clothingType && (
                  <Text style={styles.postExpandedText}>
                    Type: {item.clothingType}
                  </Text>
                )}
                {!!item.customSize && (
                  <Text style={styles.postExpandedText}>
                    Custom Size: {item.customSize}
                  </Text>
                )}
                {!!item.customCondition && (
                  <Text style={styles.postExpandedText}>
                    Custom Condition: {item.customCondition}
                  </Text>
                )}
                {!!item.location && (
                  <Text style={styles.postExpandedText}>
                    Location: {item.location}
                  </Text>
                )}
              </View>
            )}
          </>
        )}

        <View style={styles.postActionRow}>
          <TouchableOpacity
            style={styles.postActionButton}
            onPress={() => onToggleLike(item)}
          >
            <Ionicons
              name={item.likedByMe ? "heart" : "heart-outline"}
              size={22}
              color={item.likedByMe ? THEME.danger : THEME.inactiveIcon}
            />
            <Text style={styles.postActionCount}>
              {Number(item.likeCount || 0)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.postActionButton}
            onPress={() => onToggleSave(item)}
          >
            <Ionicons
              name={item.savedByMe ? "bookmark" : "bookmark-outline"}
              size={22}
              color={item.savedByMe ? THEME.pink : THEME.inactiveIcon}
            />
            <Text style={styles.postActionCount}>
              {Number(item.saveCount || 0)}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export default function OtherUserProfile() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ContentCard>>(null);

  const { userId, returnTo, from, tradeRequestId, diyId, postId } = useLocalSearchParams<{
    userId: string;
    returnTo?: string;
    from?: string;
    tradeRequestId?: string;
    diyId?: string;
    postId?: string;
  }>();
  const currentUserId = getAuth().currentUser?.uid || null;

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
  const [reportTarget, setReportTarget] = useState<"user" | "post">("user");
  const [selectedReportedPost, setSelectedReportedPost] = useState<ContentCard | null>(
    null
  );

  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    title: "",
    message: "",
    confirmText: "OK",
    onConfirm: null as null | (() => void | Promise<void>),
  });


  const goBackToSource = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    const target = String(returnTo || from || "");

    if (target === "diyDetails" || target === "/diyDetails") {
      router.replace({
        pathname: "/diyDetails",
        params: diyId ? { id: diyId } : postId ? { id: postId } : {},
      } as any);
      return;
    }

    if (target === "arrangeMeetup" || target === "/arrangeMeetup") {
      router.replace({
        pathname: "/arrangeMeetup",
        params: tradeRequestId ? { tradeRequestId } : {},
      } as any);
      return;
    }

    if (target === "receive" || target === "/receive") {
      router.replace({
        pathname: "/receive",
        params: tradeRequestId ? { tradeRequestId } : {},
      } as any);
      return;
    }

    if (target === "completedTransaction" || target === "/completedTransaction") {
      router.replace({
        pathname: "/completedTransaction",
        params: tradeRequestId ? { tradeRequestId } : {},
      } as any);
      return;
    }

    if (target === "cancelledTransaction" || target === "/cancelledTransaction") {
      router.replace({
        pathname: "/cancelledTransaction",
        params: tradeRequestId ? { tradeRequestId } : {},
      } as any);
      return;
    }

    if (
      target === "confirmTransaction" ||
      target === "/confirmTransaction" ||
      target === "transaction" ||
      target === "transactions"
    ) {
      router.replace({
        pathname: "/confirmTransaction",
        params: tradeRequestId ? { tradeRequestId } : {},
      } as any);
      return;
    }

    router.replace("/home");
  };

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
      const decoratedPostList = await decoratePostsWithInteractions(
        postList,
        currentUserId
      );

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

      setPosts(decoratedPostList);
      setDiyPosts(diyList);
    } catch (error) {
      console.log("OtherUserProfile error:", error);
    } finally {
      setLoading(false);
    }
  };

  const activeData = useMemo(() => {
    return tab === "items" ? posts : diyPosts;
  }, [tab, posts, diyPosts]);

  const updatePostInteractionState = (
    postId: string,
    updates: Partial<ContentCard>
  ) => {
    setPosts((prev) =>
      prev.map((item) => (item.id === postId ? { ...item, ...updates } : item))
    );
  };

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
        params: {
          id: item.id,
          from: "otherUserProfile",
          returnTo: "otherUserProfile",
          userId,
        },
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

  const submitReport = async (reason: string) => {
    if (!currentUserId || !userId) return;

    const reporterSnap = await getDoc(doc(db, "users", currentUserId));
    const reporterName = reporterSnap.exists()
      ? reporterSnap.data().username || "Unknown"
      : "Unknown";

    const reportPayload = {
      id: `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: reportTarget === "post" ? ("POST" as const) : ("USER" as const),
      postId: reportTarget === "post" ? selectedReportedPost?.id || null : null,
      reporterId: currentUserId,
      reporterUid: currentUserId,
      reportedUserId: userId,
      reporterName,
      reportedName: username || fullName || "Unknown",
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

      console.log("submitReport fallback: saving to submittedReports", error);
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
    setSelectedReportedPost(null);
    setReportTarget("user");

    openConfirm(
      "Report Submitted",
      reportTarget === "post"
        ? "This post has been reported successfully."
        : "This user has been reported successfully.",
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
      reportTarget === "post" ? "Report Post" : "Report User",
      reportTarget === "post"
        ? "Are you sure you want to report this post?"
        : "Are you sure you want to report this user?",
      "Report",
      () => submitReport(reason)
    );
  };

  const submitCustomReason = () => {
    const reason = customReason.trim();
    if (!reason) return;

    setShowCustomReasonModal(false);

    openConfirm(
      reportTarget === "post" ? "Report Post" : "Report User",
      reportTarget === "post"
        ? "Are you sure you want to report this post?"
        : "Are you sure you want to report this user?",
      "Report",
      () => submitReport(reason)
    );
  };

  const openReportPost = (item: ContentCard) => {
    setShowReportOptions(false);
    setShowCustomReasonModal(false);
    setCustomReason("");
    setSelectedReportedPost(item);
    setReportTarget("post");
    setShowReasonModal(true);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={THEME.pink} />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.loadingText}>User not found.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={goBackToSource}>
          <Text style={styles.primaryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppHeader
        title={username ? `@${username}` : "Profile"}
        onBackPress={goBackToSource}
        topInset={insets.top}
        backgroundColor={THEME.background}
        borderColor={THEME.cardBorder}
        rightSlot={(
          <TouchableOpacity
            style={styles.circleButton}
            onPress={() => {
              setReportTarget("user");
              setSelectedReportedPost(null);
              setShowReportOptions(true);
            }}
          >
            <Ionicons name="flag-outline" size={23} color={THEME.pink} />
          </TouchableOpacity>
        )}
        showBottomBorder
      />

      <FlatList
        data={activeData}
        numColumns={3}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.gridContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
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
          </>
        }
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

      <Modal
        visible={showPostsModal}
        animationType="slide"
        onRequestClose={() => setShowPostsModal(false)}
      >
        <View style={styles.postModalContainer}>
          <View style={[styles.postModalHeader, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity
              style={styles.circleButton}
              onPress={() => setShowPostsModal(false)}
            >
              <Ionicons name="close" size={24} color={THEME.textDark} />
            </TouchableOpacity>

            <Text style={styles.postModalTitle}>
              {username ? `@${username}'s posts` : "Posts"}
            </Text>

            <View style={styles.circleButton} />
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
            renderItem={({ item }) => (
              <OtherUserPostCard
                item={item}
                profilePhotoUrl={profile.photoURL}
                username={username}
                onReportPost={openReportPost}
                onToggleLike={async (postItem) => {
                  const nextLiked = await toggleLike(postItem.id);
                  updatePostInteractionState(postItem.id, {
                    likedByMe: nextLiked,
                    likeCount: Math.max(
                      0,
                      Number(postItem.likeCount || 0) + (nextLiked ? 1 : -1)
                    ),
                  });
                }}
                onToggleSave={async (postItem) => {
                  const nextSaved = await toggleSave(postItem.id);
                  updatePostInteractionState(postItem.id, {
                    savedByMe: nextSaved,
                    saveCount: Math.max(
                      0,
                      Number(postItem.saveCount || 0) + (nextSaved ? 1 : -1)
                    ),
                  });
                }}
              />
            )}
          />
        </View>
      </Modal>

      <Modal visible={showReportOptions} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Report</Text>

            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setShowReportOptions(false);
                setShowReasonModal(true);
              }}
            >
              <Text style={styles.modalBtnText}>Report User</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => {
                setShowReportOptions(false);
                setSelectedReportedPost(null);
                setReportTarget("user");
              }}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showReasonModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: "75%" }]}>
            <Text style={styles.modalTitle}>
              {reportTarget === "post" ? "Report Post" : "Report User"}
            </Text>

            <ScrollView>
              {(reportTarget === "post" ? REPORT_POST_REASONS : REPORT_USER_REASONS).map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={styles.modalBtn}
                  onPress={() => handleSelectReason(reason)}
                >
                  <Text style={styles.modalBtnText}>{reason}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => {
                setShowReasonModal(false);
                setSelectedReportedPost(null);
                setReportTarget("user");
              }}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showCustomReasonModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Tell us more</Text>

            <TextInput
              placeholder="Type your report details..."
              placeholderTextColor={THEME.textLightMuted}
              value={customReason}
              onChangeText={setCustomReason}
              multiline
              style={styles.customReasonInput}
            />

            <TouchableOpacity style={styles.modalBtn} onPress={submitCustomReason}>
              <Text style={styles.modalBtnText}>Submit Report</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => {
                setShowCustomReasonModal(false);
                setCustomReason("");
                setSelectedReportedPost(null);
                setReportTarget("user");
              }}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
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
    </View>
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

  profileTop: {
    flexGrow: 0,
  },

  topBar: {
    height: 50,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  circleButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: THEME.lightPink,
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "900",
    color: THEME.textDark,
    marginHorizontal: 10,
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
    marginTop: 6,
    gap: 4,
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

  sourceBackBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: THEME.background,
    borderTopWidth: 1,
    borderColor: THEME.cardBorder,
  },

  sourceBackButton: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: THEME.pink,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  sourceBackText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },

  navBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
  },

  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  navText: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: "700",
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
  },

  postModalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "900",
    color: THEME.textDark,
    marginHorizontal: 12,
  },

  postList: {
    paddingHorizontal: 12,
    paddingBottom: 30,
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
  postReportButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFF3F8",
    borderWidth: 1,
    borderColor: THEME.lightPink,
  },
  postReportButtonText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: THEME.pink,
  },

  fullPostImage: {
    height: 390,
    backgroundColor: THEME.cardBorder,
  },
  fullPostMediaWrap: {
    position: "relative",
    backgroundColor: THEME.cardBorder,
  },
  fullPostCounterBox: {
    position: "absolute",
    right: 12,
    bottom: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  fullPostCounterText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },

  fullPostPlaceholder: {
    height: 390,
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
  postSeeMoreText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "800",
    color: THEME.pink,
  },
  postExpandedDetails: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.cardBorder,
  },
  postExpandedText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.textMuted,
    marginBottom: 4,
  },
  postActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.cardBorder,
  },
  postActionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  postActionCount: {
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
  },

  modalBtnText: {
    color: "#fff",
    textAlign: "center",
    fontWeight: "800",
    fontSize: 15,
  },

  modalCancel: {
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.lightPink,
    backgroundColor: "#FFF8FB",
  },

  modalCancelText: {
    textAlign: "center",
    fontWeight: "800",
    color: THEME.pink,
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
