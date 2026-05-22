import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import ImageViewer from "react-native-image-zoom-viewer";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";

import { useEffect, useMemo, useRef, useState } from "react";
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
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { db } from "../src/firebase/firebaseConfig";

const THEME = {
  pink: "#D95C74",
  mint: "#E6F4EA",
  lightPink: "#F9DDE2",
  pinkLavender: "#E9E9E9",
  green: "#4caf50",
  orange: "#ff9800",
  red: "#E25563",
  textDark: "#2C2C2C",
  textLight: "#fff",
  background: "#FFF7F8",
  cardBackground: "#FFFFFF",
  cardBorder: "#E9E9E9",
  textMuted: "#6F6F6F",
  textLightMuted: "#9E9E9E",
  inactiveIcon: "#BDBDBD",
  heartActive: "#E25563",
};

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
  isAvailable?: boolean;
  isLocked?: boolean;
  itemTitle?: string;
  itemDescription?: string;
  otherClothingType?: string;
  customSize?: string;
  customCondition?: string;
  audience?: string;
  fit?: string;
  sizeDescription?: string;
  defectNotes?: string;
  createdAt?: any;
};

type UserDoc = {
  username?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  photoURL?: string;
};

type ConfirmConfig = {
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
};

function normalizeStatus(value?: string) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

function isUnavailablePost(data: any) {
  const rawStatus = normalizeStatus(data?.status);

  return (
    data?.isAvailable === false ||
    data?.isLocked === true ||
    rawStatus === "unavailable" ||
    rawStatus === "unavaiable" ||
    rawStatus === "unavailable status" ||
    rawStatus === "not available" ||
    rawStatus === "locked" ||
    rawStatus === "completed"
  );
}

function getAvailabilityLabel(post: PostDoc) {
  return isUnavailablePost(post) ? "Unavailable" : "Available";
}

function getAvailabilityColor(post: PostDoc) {
  return isUnavailablePost(post) ? THEME.red : THEME.green;
}

function sortPostsNewestFirst(posts: PostDoc[]) {
  return [...posts].sort((a, b) => {
    const aTime = a.createdAt?.toDate?.()?.getTime?.() ?? 0;
    const bTime = b.createdAt?.toDate?.()?.getTime?.() ?? 0;
    return bTime - aTime;
  });
}

function getDisplayData(post: PostDoc) {
  const displayClothingType =
    post.clothingType === "Other"
      ? post.otherClothingType || "Other"
      : post.clothingType || "N/A";

  const itemTitle = post.itemTitle || displayClothingType || "Clothing item";
  const desc = post.description || post.itemDescription || "";
  const shortDesc = desc.length > 120 ? `${desc.slice(0, 120).trim()}...` : desc;
  const itemSize = post.size || post.customSize || "N/A";
  const itemCondition =
    post.condition === "Other"
      ? post.customCondition || "Other"
      : post.condition || post.customCondition || "N/A";

  return {
    displayClothingType,
    itemTitle,
    desc,
    shortDesc,
    itemSize,
    itemCondition,
    itemAudience: post.audience || post.genderFit || "",
    itemMeasurements: post.sizeDescription || post.measurements || "",
    itemDefects: post.defectNotes || post.defect || "",
  };
}

async function getCount(collectionName: "likes" | "saves", postId: string) {
  const snap = await getDocs(
    query(collection(db, collectionName), where("postId", "==", postId))
  );
  return snap.size;
}

export default function PostDetail() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const router = useRouter();
  const listRef = useRef<FlatList<PostDoc>>(null);
  const uid = getAuth().currentUser?.uid || null;

  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [owner, setOwner] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialIndex, setInitialIndex] = useState(0);

  useEffect(() => {
    loadPosts();
  }, [postId]);

  async function loadPosts() {
    try {
      setLoading(true);

      if (!postId) {
        setPosts([]);
        return;
      }

      const selectedSnap = await getDoc(doc(db, "posts", postId));
      if (!selectedSnap.exists()) {
        setPosts([]);
        return;
      }

      const selectedPost = {
        id: selectedSnap.id,
        ...(selectedSnap.data() as any),
      } as PostDoc;

      if (selectedPost.userId && uid && selectedPost.userId !== uid) {
        Alert.alert(
          "Not allowed",
          "This screen is for managing your own posts only."
        );
        router.back();
        return;
      }

      let userPosts: PostDoc[] = [selectedPost];

      if (selectedPost.userId) {
        const ownerSnap = await getDoc(doc(db, "users", selectedPost.userId));
        setOwner(ownerSnap.exists() ? (ownerSnap.data() as UserDoc) : null);

        try {
          const postSnap = await getDocs(
            query(
              collection(db, "posts"),
              where("userId", "==", selectedPost.userId),
              orderBy("createdAt", "desc")
            )
          );
          userPosts = postSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          }));
        } catch {
          const postSnap = await getDocs(
            query(collection(db, "posts"), where("userId", "==", selectedPost.userId))
          );
          userPosts = sortPostsNewestFirst(
            postSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))
          );
        }
      }

      const index = Math.max(
        0,
        userPosts.findIndex((item) => item.id === selectedPost.id)
      );

      setInitialIndex(index);
      setPosts(userPosts);

      setTimeout(() => {
        if (index > 0) {
          listRef.current?.scrollToIndex({ index, animated: false });
        }
      }, 250);
    } catch (e) {
      console.log("postDetail loadPosts error:", e);
      Alert.alert("Error", "Failed to load post details.");
    } finally {
      setLoading(false);
    }
  }

  function updatePostInList(postIdToUpdate: string, updates: Partial<PostDoc>) {
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postIdToUpdate ? { ...item, ...updates } : item
      )
    );
  }

  function removePostFromList(postIdToRemove: string) {
    setPosts((prev) => prev.filter((item) => item.id !== postIdToRemove));
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.pink} />
      </View>
    );
  }

  if (posts.length === 0) {
    return (
      <View style={styles.screen}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={28} color={THEME.textDark} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>My Posts</Text>
          <View style={styles.backBtn} />
        </View>
        <View style={styles.center}>
          <Ionicons name="shirt-outline" size={42} color={THEME.pink} />
          <Text style={styles.emptyTitle}>No posts found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={28} color={THEME.textDark} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>My Posts</Text>
        <View style={styles.backBtn} />
      </View>

      <FlatList
        ref={listRef}
        data={posts}
        keyExtractor={(item) => item.id}
        initialScrollIndex={initialIndex}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            listRef.current?.scrollToIndex({
              index: info.index,
              animated: false,
            });
          }, 350);
        }}
        renderItem={({ item }) => (
          <OwnerPostCard
            post={item}
            owner={owner}
            onUpdated={(updates) => updatePostInList(item.id, updates)}
            onDeleted={() => removePostFromList(item.id)}
          />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

function OwnerPostCard({
  post,
  owner,
  onUpdated,
  onDeleted,
}: {
  post: PostDoc;
  owner: UserDoc | null;
  onUpdated: (updates: Partial<PostDoc>) => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const imageSize = width - 20;

  const [imageIndex, setImageIndex] = useState(0);
  const [showZoom, setShowZoom] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [saveCount, setSaveCount] = useState(0);
  const [showManageModal, setShowManageModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig>({
    visible: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmVariant: "primary",
    detailCard: null,
    onConfirm: null,
  });

  const images = post.images || [];
  const display = useMemo(() => getDisplayData(post), [post]);
  const statusLabel = getAvailabilityLabel(post);
  const statusColor = getAvailabilityColor(post);
  const isUnavailable = isUnavailablePost(post);

  const hasDescriptionSeeMore = display.desc.length > 120;
  const hasMoreDetails =
    !!display.itemTitle ||
    !!post.category ||
    !!display.displayClothingType ||
    !!display.itemSize ||
    !!display.itemCondition ||
    !!display.itemAudience ||
    !!post.fit ||
    !!display.itemMeasurements ||
    !!display.itemDefects ||
    !!post.extraDetails ||
    !!post.location ||
    !!post.status;

  useEffect(() => {
    loadCounts();
  }, [post.id]);

  async function loadCounts() {
    try {
      const [likes, saves] = await Promise.all([
        getCount("likes", post.id),
        getCount("saves", post.id),
      ]);
      setLikeCount(likes);
      setSaveCount(saves);
    } catch (e) {
      console.log("postDetail owner loadCounts error:", e);
    }
  }

  function openConfirmModal(config: Omit<ConfirmConfig, "visible">) {
    setConfirmConfig({
      visible: true,
      title: config.title,
      message: config.message,
      confirmText: config.confirmText,
      confirmVariant: config.confirmVariant || "primary",
      detailCard: config.detailCard || null,
      onConfirm: config.onConfirm || null,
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

  async function handleModalConfirm() {
    const action = confirmConfig.onConfirm;
    closeConfirmModal();
    if (action) await action();
  }

  function openEditPost() {
    setShowManageModal(false);
    router.push({
      pathname: "/editUserPosts",
      params: { id: post.id },
    } as any);
  }

  async function toggleAvailability() {
    const nextUnavailable = !isUnavailable;
    const nextStatus = nextUnavailable ? "Unavailable" : "Available";

    try {
      setActionLoading(true);
      await updateDoc(doc(db, "posts", post.id), {
        status: nextStatus,
        isAvailable: !nextUnavailable,
        isLocked: nextUnavailable,
        updatedAt: new Date(),
      });

      onUpdated({
        status: nextStatus,
        isAvailable: !nextUnavailable,
        isLocked: nextUnavailable,
      });

      setShowManageModal(false);
      Alert.alert("Updated", `Your post is now ${nextStatus}.`);
    } catch (e) {
      console.log("toggleAvailability error:", e);
      Alert.alert("Error", "Failed to update post status.");
    } finally {
      setActionLoading(false);
    }
  }

  function confirmToggleAvailability() {
    setShowManageModal(false);
    openConfirmModal({
      title: isUnavailable ? "Mark as Available?" : "Mark as Unavailable?",
      message: isUnavailable
        ? "This post will appear as available again."
        : "This post will be hidden from new transactions as unavailable.",
      confirmText: isUnavailable ? "Mark Available" : "Mark Unavailable",
      confirmVariant: isUnavailable ? "primary" : "danger",
      detailCard: {
        imageUri: post.images?.[0] || "",
        title: display.itemTitle,
        subtitle: `Current status: ${statusLabel}`,
        metaLines: [
          post.category ? `Category: ${post.category}` : null,
          post.location ? `Location: ${post.location}` : null,
        ].filter(Boolean) as string[],
      },
      onConfirm: toggleAvailability,
    });
  }

  async function deletePost() {
    try {
      setActionLoading(true);
      await deleteDoc(doc(db, "posts", post.id));
      onDeleted();
      Alert.alert("Deleted", "Your post has been deleted.");
    } catch (e) {
      console.log("deletePost error:", e);
      Alert.alert("Error", "Failed to delete post.");
    } finally {
      setActionLoading(false);
    }
  }

  function confirmDeletePost() {
    setShowManageModal(false);
    openConfirmModal({
      title: "Delete Post?",
      message:
        "This will remove the listing from your profile. This action cannot be undone.",
      confirmText: "Delete",
      confirmVariant: "danger",
      detailCard: {
        imageUri: post.images?.[0] || "",
        title: display.itemTitle,
        subtitle: `Status: ${statusLabel}`,
        metaLines: [
          post.category ? `Category: ${post.category}` : null,
          post.location ? `Location: ${post.location}` : null,
        ].filter(Boolean) as string[],
      },
      onConfirm: deletePost,
    });
  }

  return (
    <View style={styles.feedItem}>
      <View style={styles.headerRow}>
        <View style={styles.userRow}>
          {owner?.photoURL ? (
            <Image source={{ uri: owner.photoURL }} style={styles.profileImage} />
          ) : (
            <View style={styles.profileFallback}>
              <Ionicons name="person" size={18} color={THEME.pink} />
            </View>
          )}

          <View style={{ flexShrink: 1 }}>
            <Text style={styles.username}>
              {owner?.username || owner?.displayName || "You"}
            </Text>
            <Text style={styles.locationText}>{post.location || "Unknown"}</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <View
            style={[
              styles.statusBadge,
              {
                borderColor: statusColor,
                backgroundColor: `${statusColor}18`,
              },
            ]}
          >
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>
              {statusLabel}
            </Text>
          </View>

          <TouchableOpacity onPress={() => setShowManageModal(true)}>
            <Ionicons name="ellipsis-vertical" size={20} color={THEME.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ position: "relative" }}>
        <Pressable onLongPress={() => setShowZoom(true)}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) =>
              setImageIndex(Math.round(e.nativeEvent.contentOffset.x / imageSize))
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
              <View style={[styles.noImageBox, { width: imageSize, height: imageSize }]}>
                <Ionicons name="image-outline" size={42} color={THEME.textLightMuted} />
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
        <View style={styles.titleStatusRow}>
          <Text style={styles.itemTitleText}>{display.itemTitle}</Text>
          {!!post.category && (
            <View style={styles.categoryBadgeInline}>
              <Text style={styles.categoryTextInline}>{post.category}</Text>
            </View>
          )}
        </View>

        {!!display.desc && (
          <Text style={styles.description}>
            {showFullDesc ? display.desc : display.shortDesc}
          </Text>
        )}

        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Ionicons name="shirt-outline" size={14} color={THEME.textDark} />
            <Text style={styles.metaText}>{display.displayClothingType}</Text>
          </View>
          <View style={styles.metaPill}>
            <Ionicons name="resize-outline" size={14} color={THEME.textDark} />
            <Text style={styles.metaText}>{display.itemSize}</Text>
          </View>
          <View style={styles.metaPill}>
            <Ionicons name="sparkles-outline" size={14} color={THEME.textDark} />
            <Text style={styles.metaText}>{display.itemCondition}</Text>
          </View>
        </View>

        {(hasDescriptionSeeMore || hasMoreDetails) && (
          <>
            <TouchableOpacity onPress={() => setShowFullDesc((prev) => !prev)}>
              <Text style={styles.seeMoreText}>
                {showFullDesc ? "See less" : "See more"}
              </Text>
            </TouchableOpacity>

            {showFullDesc && hasMoreDetails && (
              <View style={styles.moreDetailsBox}>
                <Text style={styles.extraText}>Status: {statusLabel}</Text>
                {!!display.itemTitle && (
                  <Text style={styles.extraText}>Title: {display.itemTitle}</Text>
                )}
                {!!post.category && (
                  <Text style={styles.extraText}>Category: {post.category}</Text>
                )}
                {!!display.displayClothingType &&
                  display.displayClothingType !== "N/A" && (
                    <Text style={styles.extraText}>
                      Type: {display.displayClothingType}
                    </Text>
                  )}
                {!!display.itemSize && display.itemSize !== "N/A" && (
                  <Text style={styles.extraText}>Size: {display.itemSize}</Text>
                )}
                {!!display.itemCondition && display.itemCondition !== "N/A" && (
                  <Text style={styles.extraText}>
                    Condition: {display.itemCondition}
                  </Text>
                )}
                {!!display.itemAudience && (
                  <Text style={styles.extraText}>Audience: {display.itemAudience}</Text>
                )}
                {!!post.fit && (
                  <Text style={styles.extraText}>Fit / Style: {post.fit}</Text>
                )}
                {!!display.itemMeasurements && (
                  <Text style={styles.extraText}>
                    Measurements: {display.itemMeasurements}
                  </Text>
                )}
                {!!display.itemDefects &&
                  display.itemDefects.trim() !== "" &&
                  display.itemDefects !== "N/A" && (
                    <Text style={styles.extraText}>Defects: {display.itemDefects}</Text>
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

        <View style={styles.actionRow}>
          <View style={styles.actionButton}>
            <Ionicons name="heart-outline" size={24} color={THEME.heartActive} />
            <Text style={styles.actionCountText}>{likeCount}</Text>
          </View>

          <View style={styles.actionButton}>
            <Ionicons name="bookmark-outline" size={24} color={THEME.pink} />
            <Text style={styles.actionCountText}>{saveCount}</Text>
          </View>
        </View>
      </View>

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
        <TouchableOpacity onPress={() => setShowZoom(false)} style={styles.zoomCloseBtn}>
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
      </Modal>

      <Modal visible={showManageModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.manageModalBox}>
            <View style={styles.manageHeaderRow}>
              <View style={styles.manageHeaderSpacer} />
              <Text style={styles.manageModalTitle}>Post Options</Text>
              <TouchableOpacity
                onPress={() => setShowManageModal(false)}
                style={styles.manageCloseButton}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.manageOptionCard}
              onPress={openEditPost}
              activeOpacity={0.85}
            >
              <View style={styles.manageOptionIconWrap}>
                <Ionicons name="create-outline" size={20} color={THEME.pink} />
              </View>
              <View style={styles.manageOptionTextWrap}>
                <Text style={styles.manageOptionTitle}>Edit Post</Text>
                <Text style={styles.manageOptionSubtitle}>
                  Update photos, details, size, category, or location.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.manageOptionCard}
              onPress={confirmToggleAvailability}
              activeOpacity={0.85}
              disabled={actionLoading}
            >
              <View style={styles.manageOptionIconWrap}>
                <Ionicons
                  name={isUnavailable ? "checkmark-circle-outline" : "close-circle-outline"}
                  size={20}
                  color={isUnavailable ? THEME.green : THEME.red}
                />
              </View>
              <View style={styles.manageOptionTextWrap}>
                <Text style={styles.manageOptionTitle}>
                  {isUnavailable ? "Mark as Available" : "Mark as Unavailable"}
                </Text>
                <Text style={styles.manageOptionSubtitle}>
                  {isUnavailable
                    ? "Allow users to request this item again."
                    : "Stop users from sending new requests for this item."}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.manageOptionCard, styles.deleteOptionCard]}
              onPress={confirmDeletePost}
              activeOpacity={0.85}
              disabled={actionLoading}
            >
              <View style={[styles.manageOptionIconWrap, styles.deleteIconWrap]}>
                <Ionicons name="trash-outline" size={20} color={THEME.red} />
              </View>
              <View style={styles.manageOptionTextWrap}>
                <Text style={[styles.manageOptionTitle, { color: THEME.red }]}>Delete Post</Text>
                <Text style={styles.manageOptionSubtitle}>
                  Permanently remove this listing from your posts.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textLightMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.manageSecondaryButton}
              onPress={() => setShowManageModal(false)}
            >
              <Text style={styles.manageSecondaryButtonText}>Cancel</Text>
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
              <TouchableOpacity style={styles.confirmCancelBtn} onPress={closeConfirmModal}>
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
                <Text style={styles.confirmActionText}>{confirmConfig.confirmText}</Text>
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
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: THEME.background,
  },
  emptyTitle: {
    color: THEME.textDark,
    marginTop: 10,
    fontSize: 16,
    fontWeight: "800",
  },
  listContent: {
    paddingBottom: 24,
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
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  titleStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  categoryBadgeInline: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
  },
  categoryTextInline: {
    color: THEME.pink,
    fontSize: 11,
    fontWeight: "800",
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
    flex: 1,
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
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 6,
    gap: 10,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: THEME.textDark,
  },
  seeMoreText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "800",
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
    marginTop: 12,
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

  zoomCloseBtn: {
    position: "absolute",
    top: 40,
    right: 20,
    backgroundColor: "rgba(0,0,0,0.6)",
    padding: 8,
    borderRadius: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  manageModalBox: {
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
  manageHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  manageHeaderSpacer: {
    width: 34,
    height: 34,
  },
  manageCloseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.background,
  },
  manageModalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "900",
    color: THEME.textDark,
  },
  manageSubtitle: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 14,
  },
  manageOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    marginBottom: 10,
  },
  deleteOptionCard: {
    borderColor: "#f3c4c4",
    backgroundColor: "#fffafa",
  },
  manageOptionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.lightPink,
    marginRight: 12,
  },
  deleteIconWrap: {
    backgroundColor: "#fff4f4",
  },
  manageOptionTextWrap: {
    flex: 1,
  },
  manageOptionTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: THEME.textDark,
  },
  manageOptionSubtitle: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 3,
    lineHeight: 17,
  },
  manageSecondaryButton: {
    borderWidth: 1.5,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.cardBackground,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 4,
  },
  manageSecondaryButtonText: {
    color: THEME.textDark,
    fontSize: 14,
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
    backgroundColor: THEME.red,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "800",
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
    fontWeight: "800",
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
    fontWeight: "700",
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
    backgroundColor: THEME.red,
  },
  confirmActionText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
});
