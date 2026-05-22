//app/profile.tsx
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { deleteUser, getAuth, signOut } from "firebase/auth";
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
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import {
  buildTrustScoreUpdate,
  calculateAverageRating,
  calculateFinalDisplayedRating,
  deriveAvailabilityFromTrades,
} from "../src/utils/transactionRules";
import { getMainScreenTopPadding } from "./components/AppHeader";
import BottomNavBar from "./components/BottomNavBar";

const PINK = "#db2777";
const LIGHT_PINK = "#fff5fa";
const MID_TEXT = "#374151";
const MUTED = "#6b7280";

type TabKey = "items" | "diy" | "likes" | "saves";
type ContentType = "post" | "diy";

type ContentCard = {
  id: string;
  type: ContentType;
  images?: string[];
  thumbnail?: string;
  title?: string;
  description?: string;
  itemDescription?: string;
  userId?: string;
  userID?: string;
  ownerName?: string;
  ownerPhotoURL?: string;
  itemTitle?: string;
  clothingType?: string;
  category?: string;
  size?: string;
  customSize?: string;
  condition?: string;
  customCondition?: string;
  location?: string;

  availabilityStatus?: string;
  status?: string;
  itemStatus?: string;
  isAvailable?: boolean;
  isLocked?: boolean;
};

function getContentTitle(item: ContentCard) {
  return item.itemTitle || item.clothingType || item.title || "Post";
}

function getContentDescription(item: ContentCard) {
  return item.description || item.itemDescription || "";
}

function getContentSize(item: ContentCard) {
  return item.size || item.customSize || "N/A";
}

function getContentCondition(item: ContentCard) {
  if (item.condition === "Other") return item.customCondition || "Other";
  return item.condition || item.customCondition || "N/A";
}

function getItemAvailabilityLabel(item: ContentCard) {
  const availability = (item.availabilityStatus || "").toString().trim().toLowerCase();
  const status = (item.status || "").toString().trim().toLowerCase();
  const itemStatus = (item.itemStatus || "").toString().trim().toLowerCase();

  const unavailableWords = [
    "unavailable",
    "locked",
    "completed",
    "in arrangement",
    "arrange meet up",
    "arrange meet-up",
    "receive",
  ];

  const isUnavailable =
    item.isAvailable === false ||
    item.isLocked === true ||
    unavailableWords.includes(availability) ||
    unavailableWords.includes(status) ||
    unavailableWords.includes(itemStatus);

  return isUnavailable ? "Unavailable" : "Available";
}

function isItemUnavailable(item: ContentCard) {
  return getItemAvailabilityLabel(item) === "Unavailable";
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const auth = getAuth();
  const user = auth.currentUser;
  const uid = user?.uid || null;

  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<ContentCard[]>([]);
  const [diyPosts, setDiyPosts] = useState<ContentCard[]>([]);
  const [likedPosts, setLikedPosts] = useState<ContentCard[]>([]);
  const [savedPosts, setSavedPosts] = useState<ContentCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("items");
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [deletePostTarget, setDeletePostTarget] = useState<ContentCard | null>(null);
  const [selectedPostPreview, setSelectedPostPreview] = useState<ContentCard | null>(
    null
  );
  const [accountActionModal, setAccountActionModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    variant: "primary" | "danger";
    onConfirm: (() => void | Promise<void>) | null;
  }>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Continue",
    variant: "primary",
    onConfirm: null,
  });

  const fetchData = useCallback(async () => {
    if (!uid) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const appendOwnerDetails = async (
        items: ContentCard[]
      ): Promise<ContentCard[]> => {
        const ownerIds = Array.from(
          new Set(
            items
              .map((item) => item.userId || item.userID)
              .filter(Boolean)
          )
        ) as string[];

        if (ownerIds.length === 0) return items;

        const ownerEntries = await Promise.all(
          ownerIds.map(async (ownerId) => {
            const snap = await getDoc(doc(db, "users", ownerId));
            if (!snap.exists()) return null;
            const data = snap.data() as any;
            const fullName = [data.firstName, data.lastName]
              .filter(Boolean)
              .join(" ")
              .trim();
            const ownerName =
              (data.displayName || fullName || "").trim() || undefined;

            return [
              ownerId,
              {
                ownerName,
                ownerPhotoURL: data.photoURL,
              },
            ] as const;
          })
        );

        const ownerMap = new Map<
          string,
          { ownerName?: string; ownerPhotoURL?: string }
        >();

        ownerEntries.forEach((entry) => {
          if (!entry) return;
          const [id, details] = entry;
          ownerMap.set(id, details);
        });

        return items.map((item) => {
          const ownerId = item.userId || item.userID;
          const owner = ownerId ? ownerMap.get(ownerId) : undefined;
          if (!owner) return item;
          return { ...item, ...owner };
        });
      };

      const userRef = doc(db, "users", uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const userData = userSnap.data();
        const [ownerTradeSnap, requesterTradeSnap] = await Promise.all([
          getDocs(query(collection(db, "tradeRequests"), where("ownerId", "==", uid))),
          getDocs(
            query(collection(db, "tradeRequests"), where("requesterId", "==", uid))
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
          ...userData,
          ...buildTrustScoreUpdate(userData),
          ratingSum,
          totalRatings,
          averageRating,
          finalRating,
        });
      }

      const [postSnap, allTradeSnap] = await Promise.all([
        getDocs(query(collection(db, "posts"), where("userId", "==", uid))),
        getDocs(collection(db, "tradeRequests")),
      ]);
      const liveTrades = allTradeSnap.docs.map((d) => d.data() as any);
      setPosts(
        postSnap.docs.map((d) => ({
          id: d.id,
          type: "post",
          ...(d.data() as any),
          ...deriveAvailabilityFromTrades(d.id, liveTrades),
        }))
      );

      const diySnap = await getDocs(
        query(collection(db, "diyPosts"), where("userID", "==", uid))
      );
      setDiyPosts(
        diySnap.docs.map((d) => ({
          id: d.id,
          type: "diy",
          ...(d.data() as any),
        }))
      );

      const likeSnap = await getDocs(
        query(collection(db, "likes"), where("userId", "==", uid))
      );

      const likedRaw = await Promise.all(
        likeSnap.docs.map(async (docSnap) => {
          const data = docSnap.data() as any;
          const targetId = data.postId || data.diyId || data.itemId;
          if (!targetId) return null;

          const contentType: ContentType =
            data.type === "diy" || data.diyId ? "diy" : "post";

          const ref = doc(
            db,
            contentType === "diy" ? "diyPosts" : "posts",
            targetId
          );

          const pSnap = await getDoc(ref);
          if (!pSnap.exists()) {
            await deleteDoc(doc(db, "likes", docSnap.id));
            return null;
          }

          const pData = pSnap.data() as any;

          if (pData.userId === uid || pData.userID === uid) return null;

          const availability = (
            pData.availabilityStatus ||
            pData.status ||
            pData.itemStatus ||
            ""
          ).toString();

          if (
            contentType === "post" &&
            availability &&
            availability.toLowerCase() !== "available"
          ) {
            await deleteDoc(doc(db, "likes", docSnap.id));
            return null;
          }

          return { id: pSnap.id, type: contentType, ...pData };
        })
      );

      const likedFiltered = likedRaw.filter(Boolean) as ContentCard[];
      const likedWithOwners = await appendOwnerDetails(likedFiltered);
      setLikedPosts(likedWithOwners);

      const saveSnap = await getDocs(
        query(collection(db, "saves"), where("userId", "==", uid))
      );

      const savedRaw = await Promise.all(
        saveSnap.docs.map(async (docSnap) => {
          const data = docSnap.data() as any;
          const targetId = data.postId || data.diyId || data.itemId;
          if (!targetId) return null;

          const contentType: ContentType =
            data.type === "diy" || data.diyId ? "diy" : "post";

          const ref = doc(
            db,
            contentType === "diy" ? "diyPosts" : "posts",
            targetId
          );

          const pSnap = await getDoc(ref);
          if (!pSnap.exists()) {
            await deleteDoc(doc(db, "saves", docSnap.id));
            return null;
          }

          const pData = pSnap.data() as any;

          if (pData.userId === uid || pData.userID === uid) return null;

          const availability = (
            pData.availabilityStatus ||
            pData.status ||
            pData.itemStatus ||
            ""
          ).toString();

          if (
            contentType === "post" &&
            availability &&
            availability.toLowerCase() !== "available"
          ) {
            await deleteDoc(doc(db, "saves", docSnap.id));
            return null;
          }

          return { id: pSnap.id, type: contentType, ...pData };
        })
      );

      const savedFiltered = savedRaw.filter(Boolean) as ContentCard[];
      const savedWithOwners = await appendOwnerDetails(savedFiltered);
      setSavedPosts(savedWithOwners);
    } catch (e) {
      console.error("Profile load error:", e);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const activeData = useMemo(() => {
    const list =
      tab === "items"
        ? posts
        : tab === "diy"
        ? diyPosts
        : tab === "likes"
        ? likedPosts
        : savedPosts;

    return Array.isArray(list) ? list.filter(Boolean) : [];
  }, [tab, posts, diyPosts, likedPosts, savedPosts]);

  const savedKeySet = useMemo(
    () => new Set(savedPosts.map((s) => `${s.type}:${s.id}`)),
    [savedPosts]
  );

  const findUserContentDoc = async (
    collectionName: "likes" | "saves",
    itemId: string
  ) => {
    const snap = await getDocs(
      query(collection(db, collectionName), where("userId", "==", uid))
    );

    return snap.docs.find((d) => {
      const data = d.data() as any;
      return (
        data.postId === itemId || data.diyId === itemId || data.itemId === itemId
      );
    });
  };

  const openContent = (item: ContentCard) => {
    if (!item?.id) return;

    if (item.type === "diy") {
      router.push({ pathname: "/diyDetails", params: { id: item.id } } as any);
    } else {
      if (tab === "items") {
        setSelectedPostPreview(item);
        return;
      }

      if (tab === "likes" || tab === "saves") {
        router.push({
          pathname: "/searchPostDetail",
          params: { postId: item.id },
        } as any);
        return;
      }

      router.push({
        pathname: "/postDetail",
        params: {
          postId: item.id,
          segment: tab,
        },
      } as any);
    }
  };

  const toggleLike = async (item: ContentCard) => {
    if (!uid || !item?.id) return;

    try {
      const existing = await findUserContentDoc("likes", item.id);

      if (existing) {
        await deleteDoc(existing.ref);
        setLikedPosts((prev) =>
          prev.filter((p) => !(p.id === item.id && p.type === item.type))
        );
      } else {
        await addDoc(collection(db, "likes"), {
          userId: uid,
          postId: item.type === "diy" ? undefined : item.id,
          diyId: item.type === "diy" ? item.id : undefined,
          itemId: item.id,
          type: item.type,
          createdAt: new Date(),
        });

        setLikedPosts((prev) => {
          const key = `${item.type}:${item.id}`;
          if (prev.some((p) => `${p.type}:${p.id}` === key)) return prev;
          return [...prev, item];
        });
      }
    } catch (e) {
      console.error("Toggle like error:", e);
    }
  };

  const toggleSave = async (item: ContentCard) => {
    if (!uid || !item?.id) return;

    try {
      const existing = await findUserContentDoc("saves", item.id);

      if (existing) {
        await deleteDoc(existing.ref);
        setSavedPosts((prev) =>
          prev.filter((p) => !(p.id === item.id && p.type === item.type))
        );
      } else {
        await addDoc(collection(db, "saves"), {
          userId: uid,
          postId: item.type === "diy" ? undefined : item.id,
          diyId: item.type === "diy" ? item.id : undefined,
          itemId: item.id,
          type: item.type,
          createdAt: new Date(),
        });

        setSavedPosts((prev) => {
          const key = `${item.type}:${item.id}`;
          if (prev.some((p) => `${p.type}:${p.id}` === key)) return prev;
          return [...prev, item];
        });
      }
    } catch (e) {
      console.error("Toggle save error:", e);
    }
  };

  const deleteDiy = async (id: string) => {
    try {
      if (!id) return;
      await deleteDoc(doc(db, "diyPosts", id));
      setDiyPosts((prev) => prev.filter((d) => d.id !== id));
      Alert.alert("DIY deleted", "Your DIY was removed.");
    } catch (e) {
      console.error("Delete DIY error:", e);
      Alert.alert("Error", "Failed to delete DIY. Try again.");
    }
  };

  const confirmDeleteDiy = (id: string) => {
    Alert.alert("Delete DIY", "Are you sure you want to remove this DIY?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteDiy(id) },
    ]);
  };

  const deletePost = async (id: string) => {
    try {
      if (!id) return;
      await deleteDoc(doc(db, "posts", id));
      setPosts((prev) => prev.filter((p) => p.id !== id));
      Alert.alert("Post deleted", "Your post has been removed.");
    } catch (e) {
      console.error("Delete post error:", e);
      Alert.alert("Error", "Failed to delete post. Try again.");
    }
  };

  const confirmDeletePost = (item: ContentCard) => {
    setDeletePostTarget(item);
  };

  const closeAccountActionModal = () => {
    setAccountActionModal((prev) => ({
      ...prev,
      visible: false,
      onConfirm: null,
    }));
  };

  const openAccountActionModal = ({
    title,
    message,
    confirmText,
    variant = "primary",
    onConfirm,
  }: {
    title: string;
    message: string;
    confirmText: string;
    variant?: "primary" | "danger";
    onConfirm: () => void | Promise<void>;
  }) => {
    setAccountActionModal({
      visible: true,
      title,
      message,
      confirmText,
      variant,
      onConfirm,
    });
  };

  const handleAccountActionConfirm = async () => {
    const action = accountActionModal.onConfirm;
    closeAccountActionModal();
    if (action) {
      await action();
    }
  };

  const handleLogout = () => {
    openAccountActionModal({
      title: "Log Out",
      message: "Are you sure you want to log out of your account?",
      confirmText: "Log Out",
      onConfirm: async () => {
        try {
          await signOut(auth);
          router.replace("/login");
        } catch (e) {
          console.error("Logout error:", e);
          Alert.alert("Error", "Failed to log out. Please try again.");
        }
      },
    });
  };

  const handleDeleteAccount = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    try {
      await deleteUser(currentUser);
      Alert.alert("Account deleted", "Your account has been deleted.");
      router.replace("/home");
    } catch (e: any) {
      console.error("Delete account error:", e);
      if (e?.code === "auth/requires-recent-login") {
        Alert.alert(
          "Sign in again",
          "For security reasons, please log in again before deleting your account."
        );
      } else {
        Alert.alert("Error", "Failed to delete account. Please try again.");
      }
    }
  };

  const confirmDeleteAccount = () => {
    openAccountActionModal({
      title: "Delete Account",
      message: "Are you sure you want to delete your account? This action cannot be undone.",
      confirmText: "Delete Account",
      variant: "danger",
      onConfirm: handleDeleteAccount,
    });
  };

  if (!uid) {
    return (
      <View style={[styles.centered, styles.loadingScreen]}>
        <Text style={styles.notice}>You need to sign in to view your profile.</Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.replace("/login")}
        >
          <Text style={styles.primaryButtonText}>Go to login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingScreen]}>
        <View style={styles.loadingBox}>
        <ActivityIndicator size="large" color={PINK} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
        <BottomNavBar activeTab="profile" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.container, styles.loadingScreen]}>
        <View style={styles.loadingBox}>
          <Text style={styles.loadingText}>No profile found.</Text>
        </View>
      </View>
    );
  }

  const municipality = profile.municipality || profile.location?.municipality;
  const region = profile.region || profile.location?.region;

  const fullAddress =
    profile.fullAddress ||
    profile.address ||
    profile.completeAddress ||
    profile.location?.fullAddress ||
    profile.location?.address ||
    [profile.street, municipality, region].filter(Boolean).join(", ") ||
    `${municipality || "City"}, ${region || "Region"}`;

  const bio: string = profile.bio || profile.about || profile.description || "";
  const username = profile.username || profile.userName || profile.handle || "";
  const averageRating = Number(
    profile.finalRating ?? (profile.averageRating || 0)
  ).toFixed(1);
  const totalRatings = Number(profile.totalRatings || 0);

  return (
    <View style={styles.container}>
      <View style={styles.profileTop}>
        <View
          style={[
            styles.header,
            {
              marginTop: 8,
              paddingTop: getMainScreenTopPadding(insets.top, 4),
            },
          ]}
        >
          <TouchableOpacity
            style={styles.settingsIcon}
            onPress={() => setSettingsVisible(true)}
            hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
          >
            <Ionicons name="settings-outline" size={22} color="#444" />
          </TouchableOpacity>

          <View style={styles.profileSummaryRow}>
            <View style={styles.avatarWrap}>
              {profile.photoURL ? (
                <Image source={{ uri: profile.photoURL }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Ionicons name="person" size={40} color="#777" />
                </View>
              )}
            </View>

            <View style={styles.profileSummaryText}>
              <Text style={styles.name}>
                {profile.firstName} {profile.lastName}
              </Text>
              {username ? <Text style={styles.username}>@{username}</Text> : null}
              <View style={styles.inlineRatingRow}>
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text style={styles.inlineRatingText}>{averageRating}</Text>
                <Text style={styles.inlineRatingMeta}>
                  {`${totalRatings} rating${totalRatings === 1 ? "" : "s"}`}
                </Text>
              </View>
              <Text style={styles.location} numberOfLines={1}>
                {fullAddress}
              </Text>
            </View>
          </View>

          <View style={styles.profileMeta}>
            {bio ? (
              <Text style={styles.bio}>{bio}</Text>
            ) : (
              <TouchableOpacity
                style={styles.addBioButton}
                onPress={() => router.push("/editProfile")}
              >
                <Ionicons name="add-circle-outline" size={16} color={PINK} />
                <Text style={styles.addBioText}>Add bio</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{posts.length}</Text>
              <Text style={styles.statLabel}>Items</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{diyPosts.length}</Text>
              <Text style={styles.statLabel}>DIY</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{likedPosts.length}</Text>
              <Text style={styles.statLabel}>Likes</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{savedPosts.length}</Text>
              <Text style={styles.statLabel}>Saved</Text>
            </View>
          </View>

        </View>

        <View style={styles.tabRow}>
          {[
            { key: "items", icon: "grid-outline", label: "Items" },
            { key: "diy", icon: "construct-outline", label: "DIY" },
            { key: "likes", icon: "heart-outline", label: "Likes" },
            { key: "saves", icon: "bookmark-outline", label: "Saved" },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabItem, tab === t.key && styles.tabItemActive]}
              onPress={() => setTab(t.key as TabKey)}
            >
              <Ionicons
                name={t.icon as any}
                size={20}
                color={tab === t.key ? PINK : "#6b7280"}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        key={`grid-${tab}`}
        data={activeData}
        numColumns={3}
        keyExtractor={(item, index) =>
          item.id || `${item?.type || "item"}-${index}`
        }
        contentContainerStyle={styles.gridContainer}
        renderItem={({ item }) => {
          if (!item) return null;

          const sourceImage =
            item.type === "diy" ? item.thumbnail : item.images?.[0];

          const showOwner = false;

          const showStatusBadge = tab === "items" && item.type === "post";
          const availabilityLabel = getItemAvailabilityLabel(item);
          const unavailable = isItemUnavailable(item);

          return (
            <View style={styles.gridItem}>
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => openContent(item)}
                activeOpacity={0.85}
              >
                {sourceImage ? (
                  <Image source={{ uri: sourceImage }} style={styles.gridImage} />
                ) : (
                  <View style={styles.gridPlaceholder}>
                    <Ionicons name="image" size={30} color="#999" />
                  </View>
                )}
              </TouchableOpacity>

              {showStatusBadge ? (
                <View
                  style={[
                    styles.statusBadge,
                    unavailable ? styles.statusUnavailable : styles.statusAvailable,
                  ]}
                >
                  <Text style={styles.statusBadgeText}>{availabilityLabel}</Text>
                </View>
              ) : null}

              {showOwner ? (
                <View style={styles.ownerTag}>
                  <Ionicons name="person" size={12} color="#f9fafb" />
                  <Text style={styles.ownerText} numberOfLines={1}>
                    {item.ownerName || "Member"}
                  </Text>
                </View>
              ) : null}

              {tab === "diy" ? (
                <View style={styles.diyActionsRow}>
                  <TouchableOpacity
                    style={[styles.diyActionBtn, { backgroundColor: LIGHT_PINK }]}
                    onPress={() =>
                      router.push({
                        pathname: "/editDiy",
                        params: { id: item.id },
                      } as any)
                    }
                  >
                    <Ionicons name="create-outline" size={16} color={PINK} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.diyActionBtn, { backgroundColor: "#fee2e2" }]}
                    onPress={() => confirmDeleteDiy(item.id)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#b91c1c" />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.noPosts}>
            {tab === "likes"
              ? "No liked posts yet."
              : tab === "saves"
              ? "No saved posts yet."
              : tab === "items"
              ? "You haven’t posted anything yet."
              : "No DIY uploads yet."}
          </Text>
        }
      />

      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSettingsVisible(false)}
        >
          <View style={styles.settingsSheet}>
            <Text style={styles.sheetTitle}>Settings</Text>
            <Text style={styles.sheetSubtitle}>
              Manage your profile, alerts, privacy, and account actions.
            </Text>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setSettingsVisible(false);
                router.push("/editProfile");
              }}
            >
              <Ionicons
                name="person-circle-outline"
                size={20}
                color="#111827"
              />
              <Text style={styles.sheetItemText}>Edit profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setSettingsVisible(false);
                router.push("/notificationPreferences");
              }}
            >
              <Ionicons
                name="notifications-outline"
                size={20}
                color="#111827"
              />
              <Text style={styles.sheetItemText}>Notification preferences</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setSettingsVisible(false);
                router.push("/privacyAndSafety");
              }}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color="#111827"
              />
              <Text style={styles.sheetItemText}>Privacy & safety</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setSettingsVisible(false);
                router.push("/termsAndConditions");
              }}
            >
              <Ionicons
                name="document-text-outline"
                size={20}
                color="#111827"
              />
              <Text style={styles.sheetItemText}>Terms & Conditions</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setSettingsVisible(false);
                router.push("/aboutUs");
              }}
            >
              <Ionicons
                name="people-outline"
                size={20}
                color="#111827"
              />
              <Text style={styles.sheetItemText}>About Us</Text>
            </TouchableOpacity>

            <View style={styles.sheetDivider} />

            <TouchableOpacity
              style={[styles.sheetItem, styles.sheetActionButton]}
              onPress={() => {
                setSettingsVisible(false);
                handleLogout();
              }}
            >
              <Ionicons name="log-out-outline" size={20} color={PINK} />
              <Text style={[styles.sheetItemText, styles.sheetActionText]}>Log out</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.sheetItem, styles.sheetActionButton]}
              onPress={() => {
                setSettingsVisible(false);
                confirmDeleteAccount();
              }}
            >
              <Ionicons name="trash-outline" size={20} color={PINK} />
              <Text style={[styles.sheetItemText, styles.sheetActionText]}>
                Delete account
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={accountActionModal.visible}
        transparent
        animationType="fade"
        onRequestClose={closeAccountActionModal}
      >
        <TouchableOpacity
          style={styles.centeredModalOverlay}
          activeOpacity={1}
          onPress={closeAccountActionModal}
        >
          <View style={styles.confirmSheet}>
            <View
              style={[
                styles.confirmIconWrap,
                accountActionModal.variant === "danger"
                  ? styles.confirmIconWrapDanger
                  : styles.confirmIconWrapPrimary,
              ]}
            >
              <Ionicons
                name={
                  accountActionModal.variant === "danger"
                    ? "trash-outline"
                    : "log-out-outline"
                }
                size={22}
                color={
                  accountActionModal.variant === "danger" ? "#b91c1c" : PINK
                }
              />
            </View>
            <Text style={styles.confirmTitle}>{accountActionModal.title}</Text>
            <Text style={styles.confirmSubtitle}>{accountActionModal.message}</Text>

            <TouchableOpacity
              style={[
                styles.accountActionButton,
                accountActionModal.variant === "danger"
                  ? styles.confirmDeleteButton
                  : styles.accountPrimaryButton,
              ]}
              onPress={handleAccountActionConfirm}
            >
              <Text style={styles.confirmDeleteText}>
                {accountActionModal.confirmText}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmCancelButton}
              onPress={closeAccountActionModal}
            >
              <Text style={styles.confirmCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={!!deletePostTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeletePostTarget(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDeletePostTarget(null)}
        >
          <View style={styles.confirmSheet}>
            <View style={styles.confirmIconWrap}>
              <Ionicons name="trash-outline" size={22} color="#b91c1c" />
            </View>
            <Text style={styles.confirmTitle}>Delete post</Text>
            <Text style={styles.confirmSubtitle}>
              Are you sure you want to delete this post? This action cannot be undone.
            </Text>

            {!!deletePostTarget?.itemTitle && (
              <View style={styles.confirmPreview}>
                <Text style={styles.confirmPreviewLabel}>Selected post</Text>
                <Text style={styles.confirmPreviewText} numberOfLines={2}>
                  {deletePostTarget.itemTitle}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.confirmDeleteButton}
              onPress={async () => {
                const id = deletePostTarget?.id;
                setDeletePostTarget(null);
                if (id) await deletePost(id);
              }}
            >
              <Text style={styles.confirmDeleteText}>Delete Post</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmCancelButton}
              onPress={() => setDeletePostTarget(null)}
            >
              <Text style={styles.confirmCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={!!selectedPostPreview}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPostPreview(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewSheet}>
            <View style={styles.previewHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewTitle} numberOfLines={2}>
                  {selectedPostPreview ? getContentTitle(selectedPostPreview) : "Post"}
                </Text>
                {!!selectedPostPreview?.location && (
                  <Text style={styles.previewLocation} numberOfLines={1}>
                    {selectedPostPreview.location}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                style={styles.previewCloseButton}
                onPress={() => setSelectedPostPreview(null)}
              >
                <Ionicons name="close" size={20} color={MID_TEXT} />
              </TouchableOpacity>
            </View>

            {selectedPostPreview?.images?.[0] ? (
              <Image
                source={{ uri: selectedPostPreview.images[0] }}
                style={styles.previewImage}
              />
            ) : (
              <View style={styles.previewImagePlaceholder}>
                <Ionicons name="image-outline" size={30} color="#999" />
              </View>
            )}

            <View style={styles.previewMetaRow}>
              <Text style={styles.previewMetaText}>
                Size: {selectedPostPreview ? getContentSize(selectedPostPreview) : "N/A"}
              </Text>
              <Text style={styles.previewMetaText}>
                Condition:{" "}
                {selectedPostPreview ? getContentCondition(selectedPostPreview) : "N/A"}
              </Text>
            </View>

            {!!selectedPostPreview?.category && (
              <Text style={styles.previewCategory}>
                Category: {selectedPostPreview.category}
              </Text>
            )}

            {!!selectedPostPreview && (
              <Text style={styles.previewDescription}>
                {getContentDescription(selectedPostPreview) || "No description yet."}
              </Text>
            )}

            <TouchableOpacity
              style={styles.previewPrimaryButton}
              onPress={() => {
                const item = selectedPostPreview;
                setSelectedPostPreview(null);
                if (!item?.id) return;

                router.push({
                  pathname: "/postDetail",
                  params: {
                    postId: item.id,
                    segment: "posts",
                  },
                } as any);
              }}
            >
              <Text style={styles.previewPrimaryButtonText}>Open full post</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <BottomNavBar activeTab="profile" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", paddingTop: 0 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingScreen: { backgroundColor: "#fff5fa" },
  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 10,
    color: MUTED,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  profileTop: { flexShrink: 0, paddingBottom: 6 },
  notice: {
    fontSize: 14,
    color: MID_TEXT,
    marginBottom: 12,
    textAlign: "center",
    paddingHorizontal: 24,
  },
  primaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: PINK,
    borderRadius: 10,
  },
  primaryButtonText: { color: "#fff", fontWeight: "700" },

  header: {
    marginHorizontal: 14,
    marginTop: 14,
    marginBottom: 10,
    paddingTop: 26,
    paddingBottom: 12,
    paddingHorizontal: 16,
    position: "relative",
    backgroundColor: "#fff",
  },
  settingsIcon: {
    position: "absolute",
    top: 12,
    right: 8,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#fff0f6",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  profileSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 4,
  },
  profileSummaryText: {
    flex: 1,
    marginLeft: 14,
  },
  avatarWrap: { marginBottom: 10 },
  avatar: { width: 88, height: 88, borderRadius: 44 },
  avatarPlaceholder: {
    backgroundColor: "#e0e0e0",
    justifyContent: "center",
    alignItems: "center",
  },
  profileMeta: {
    marginTop: 2,
  },
  name: {
    fontSize: 18,
    fontWeight: "800",
    color: MID_TEXT,
  },
  username: {
    fontSize: 13,
    color: PINK,
    marginTop: 4,
    fontWeight: "700",
  },
  location: {
    marginTop: 6,
    color: "#4b5563",
    fontSize: 12,
    fontWeight: "600",
  },
  bio: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 19,
    marginTop: 8,
  },
  addBioButton: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
  },
  addBioText: {
    fontSize: 13,
    fontWeight: "700",
    color: PINK,
  },

  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 16,
  },
  statItem: { alignItems: "center", flex: 1 },
  statValue: { fontSize: 17, fontWeight: "800", color: MID_TEXT },
  statLabel: { color: MUTED, fontSize: 12, marginTop: 2 },
  inlineRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    gap: 4,
  },
  inlineRatingText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: MID_TEXT,
  },
  inlineRatingMeta: {
    fontSize: 11.5,
    color: MUTED,
  },
  tabRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#f5d0e6",
    marginHorizontal: 14,
    marginBottom: 10,
    paddingVertical: 2,
  },
  tabItem: {
    paddingVertical: 10,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabItemActive: {
    borderBottomWidth: 2,
    borderColor: PINK,
  },

  gridContainer: { paddingHorizontal: 2, paddingBottom: 90 },
  gridItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 1,
    borderRadius: 0,
    overflow: "hidden",
    position: "relative",
  },
  gridImage: { width: "100%", height: "100%" },
  gridPlaceholder: {
    flex: 1,
    backgroundColor: "#f0f0f0",
    justifyContent: "center",
    alignItems: "center",
  },

  statusBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    zIndex: 5,
  },
  statusAvailable: {
    backgroundColor: "rgba(22, 163, 74, 0.92)",
  },
  statusUnavailable: {
    backgroundColor: "rgba(220, 38, 38, 0.92)",
  },
  statusBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  ownerTag: {
    position: "absolute",
    left: 6,
    right: 6,
    bottom: 6,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    columnGap: 4,
  },
  ownerText: {
    color: "#f9fafb",
    fontSize: 11,
    fontWeight: "600",
  },
  quickActionRow: {
    position: "absolute",
    top: 6,
    right: 6,
    flexDirection: "row",
    gap: 6,
  },
  quickActionBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    justifyContent: "center",
    alignItems: "center",
  },
  noPosts: { textAlign: "center", marginTop: 20, color: "#666" },

  diyActionsRow: {
    position: "absolute",
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  diyActionBtn: {
    flex: 1,
    paddingVertical: 6,
    marginHorizontal: 4,
    alignItems: "center",
    borderRadius: 8,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  centeredModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  settingsSheet: {
    backgroundColor: "#fff",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  confirmSheet: {
    backgroundColor: "#fff",
    width: "100%",
    maxWidth: 360,
    borderRadius: 24,
    padding: 20,
    alignItems: "center",
  },
  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#fee2e2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  confirmIconWrapPrimary: {
    backgroundColor: "#FCE7F3",
  },
  confirmIconWrapDanger: {
    backgroundColor: "#FEE2E2",
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  confirmSubtitle: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: "#6b7280",
    textAlign: "center",
  },
  confirmPreview: {
    width: "100%",
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#f3d9f3",
    backgroundColor: "#fff5fa",
    padding: 12,
  },
  confirmPreviewLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: PINK,
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  confirmPreviewText: {
    fontSize: 13,
    color: "#374151",
    fontWeight: "600",
  },
  confirmDeleteButton: {
    width: "100%",
    marginTop: 16,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: "#b91c1c",
    alignItems: "center",
    justifyContent: "center",
  },
  accountActionButton: {
    width: "100%",
    marginTop: 16,
    minHeight: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  accountPrimaryButton: {
    backgroundColor: PINK,
  },
  confirmDeleteText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  confirmCancelButton: {
    width: "100%",
    marginTop: 10,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  confirmCancelText: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "700",
  },
  previewOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  previewSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    columnGap: 12,
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: MID_TEXT,
  },
  previewLocation: {
    marginTop: 4,
    fontSize: 12.5,
    color: MUTED,
    fontWeight: "600",
  },
  previewCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff0f6",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: {
    width: "100%",
    height: 280,
    borderRadius: 18,
    marginTop: 16,
    backgroundColor: "#f3f4f6",
  },
  previewImagePlaceholder: {
    width: "100%",
    height: 220,
    borderRadius: 18,
    marginTop: 16,
    backgroundColor: "#f3f4f6",
    alignItems: "center",
    justifyContent: "center",
  },
  previewMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 6,
    marginTop: 14,
  },
  previewMetaText: {
    fontSize: 13,
    color: MID_TEXT,
    fontWeight: "600",
  },
  previewCategory: {
    marginTop: 10,
    fontSize: 12.5,
    color: PINK,
    fontWeight: "700",
  },
  previewDescription: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    color: MID_TEXT,
  },
  previewPrimaryButton: {
    marginTop: 18,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: PINK,
    alignItems: "center",
    justifyContent: "center",
  },
  previewPrimaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 6,
    color: "#111827",
  },
  sheetSubtitle: {
    fontSize: 13,
    color: "#6b7280",
    marginBottom: 12,
  },
  sheetItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    columnGap: 10,
  },
  sheetActionButton: {
    width: "100%",
    alignSelf: "stretch",
    marginTop: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#f5d0e6",
    backgroundColor: LIGHT_PINK,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetItemText: {
    fontSize: 14,
    color: "#111827",
  },
  sheetActionText: {
    color: PINK,
    fontWeight: "700",
  },
  sheetDivider: {
    height: 1,
    backgroundColor: "#e5e7eb",
    marginVertical: 8,
  },

  navBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: "#f3d9f3",
    backgroundColor: "#fff0f6",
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
    color: "#333",
  },
});
