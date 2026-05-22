// app/profile/[userId].tsx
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
  orderBy,
  query,
  where,
} from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { db } from "../../src/firebase/firebaseConfig";
import {
  calculateAverageRating,
  calculateFinalDisplayedRating,
  formatRestrictionCountdown,
  getTradeRestrictionState,
  TradeRestrictionUserData,
} from "../../src/utils/transactionRules";

type UserDoc = {
  id: string;
  username?: string;
  displayName?: string;
  photoURL?: string;
  finalRating?: number;
  totalRatings?: number;
};

type PostDoc = {
  id: string;
  userId?: string;
  description?: string;
  images?: string[];
  clothingType?: string;
  size?: string;
  condition?: string;
  category?: string;
  location?: string;
};

export default function PublicProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [user, setUser] = useState<UserDoc | null>(null);
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const imageSize = width - 20;

  useEffect(() => {
    const load = async () => {
      if (!userId) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);

        // ----- USER PROFILE -----
        

        const userSnap = await getDoc(doc(db, "users", userId));
        if (userSnap.exists()) {
          const data = userSnap.data() as any;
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

          // FIX: match your Firestore structure safely
          const username =
            data.username && data.username !== ""
              ? data.username
              : data.email
              ? data.email.split("@")[0]
              : "user";

          const displayName =
            data.displayName && data.displayName !== ""
              ? data.displayName
              : data.firstName || data.lastName
              ? `${data.firstName || ""} ${data.lastName || ""}`.trim()
              : username;

          const photoURL =
            data.profilePicture && data.profilePicture !== ""
              ? data.profilePicture
              : null;

          setUser({
            id: userId,
            username,
            displayName,
            photoURL,
            finalRating,
            totalRatings,
          });
        }

        // ----- USER POSTS -----
        const qPosts = query(
          collection(db, "posts"),
          where("userId", "==", userId),
          orderBy("createdAt", "desc")
        );
        const snapPosts = await getDocs(qPosts);
        const postDocs: PostDoc[] = snapPosts.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        }));
        setPosts(postDocs);
      } catch (e) {
        console.log("PublicProfile load error:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userId]);

  if (loading) {
    return (
      <View style={styles.fullCenter}>
        <ActivityIndicator size="large" color="#007bff" />
        <Text style={{ marginTop: 8, color: "#555" }}>Loading profile...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.fullCenter}>
        <Text style={{ color: "#111", fontWeight: "600" }}>
          User not found.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={22} color="#111" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {user.username ? `@${user.username}` : "Profile"}
        </Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Profile info (username, name, posts) */}
      <View style={styles.profileBox}>
        {user.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Ionicons name="person" size={30} color="#666" />
          </View>
        )}

        <Text style={styles.displayName}>
          {user.displayName || user.username || "User"}
        </Text>

        {user.username && (
          <Text style={styles.username}>@{user.username}</Text>
        )}

        <View style={styles.ratingRow}>
          <Ionicons name="star" size={14} color="#F59E0B" />
          <Text style={styles.ratingText}>
            {Number(user.finalRating || 0).toFixed(1)}
          </Text>
          <Text style={styles.ratingMeta}>
            {`${Number(user.totalRatings || 0)} rating${
              Number(user.totalRatings || 0) === 1 ? "" : "s"
            }`}
          </Text>
        </View>

        <Text style={styles.postCount}>{posts.length} posts</Text>
      </View>

      {/* Posts list – scrollable like home */}
      {posts.length === 0 ? (
        <Text style={styles.noPosts}>No posts yet.</Text>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 20, paddingHorizontal: 10 }}
          renderItem={({ item }) => (
            <PublicPostCard post={item} imageSize={imageSize} />
          )}
        />
      )}
    </View>
  );
}

/* ─────────────────────────────
   LIKE + SAVE + INTEREST HELPERS (copied/adapted from home.tsx)
───────────────────────────── */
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

async function createSwapRequest(
  requestedPostId: string,
  ownerId: string,
  offeredPostId: string
) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) {
    Alert.alert("Error", "You must be logged in to send a swap request.");
    return;
  }

  const now = new Date();

  const tradeRef = await addDoc(collection(db, "tradeRequests"), {
    requesterId: uid,
    ownerId,
    requestedPostId,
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
    postId: requestedPostId,
    interestedId: uid,
    tradeRequestId: tradeRef.id,
    title: "New swap request",
    message: "Someone wants to swap with your item.",
    isRead: false,
    createdAt: now,
  });

  Alert.alert("Swap Request Sent", "The owner will review your offer.");
}

async function createGiveawayRequest(requestedPostId: string, ownerId: string) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) {
    Alert.alert("Error", "You must be logged in to send a giveaway request.");
    return;
  }
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const limitQuery = query(
    collection(db, "tradeRequests"),
    where("requesterId", "==", uid),
    where("type", "==", "GIVEAWAY"),
    where("createdAt", ">=", sevenDaysAgo)
  );

  const limitSnap = await getDocs(limitQuery);

  const activeCount = limitSnap.docs.filter((d) => {
    const data = d.data() as any;
    const activeStatuses = ["To Confirm", "Arrange Meet Up", "Receive", "Completed"];
    return activeStatuses.includes(data.status);
  }).length;

  if (activeCount >= 2) {
    Alert.alert(
      "Limit reached",
      "You can only receive up to 2 giveaway items each week. Try again next week."
    );
    return;
  }

  const tradeRef = await addDoc(collection(db, "tradeRequests"), {
    requesterId: uid,
    ownerId,
    requestedPostId,
    offeredPostId: null,
    type: "GIVEAWAY",
    status: "To Confirm",
    createdAt: now,
    updatedAt: now,
  });

  await addDoc(collection(db, "notifications"), {
    userId: ownerId,
    type: "ITEM_UPDATE",
    transactionType: "Give Away",
    status: "To Confirm",
    postId: requestedPostId,
    interestedId: uid,
    tradeRequestId: tradeRef.id,
    title: "New giveaway request",
    message: "Someone wants to receive your item.",
    isRead: false,
    createdAt: now,
  });

  Alert.alert(
    "Request Sent",
    "Your request to receive this item has been sent to the owner."
  );
}

/* ─────────────────────────────
   Single post card (enhanced like Home) — replaces previous PublicPostCard
───────────────────────────── */
function PublicPostCard({
  post,
  imageSize,
}: {
  post: PostDoc;
  imageSize: number;
}) {
  const [index, setIndex] = useState(0);
  const images = post.images || [];
  const { width } = useWindowDimensions();
  const uid = getAuth().currentUser?.uid;
  const [user, setUser] = useState<UserDoc | null>(null);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showInterestModal, setShowInterestModal] = useState(false);
  const [showSwapSelectModal, setShowSwapSelectModal] = useState(false);
  const [myPosts, setMyPosts] = useState<PostDoc[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [selectedOfferedPostId, setSelectedOfferedPostId] =
    useState<string | null>(null);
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
      Alert.alert("Error", "You must be logged in to start transactions.");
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
    (async () => {
      if (post.userId) {
        const uSnap = await getDoc(doc(db, "users", post.userId));
        if (uSnap.exists()) setUser(uSnap.data() as UserDoc);
      }
      if (!uid || !post.id) return;
      const likeQ = query(
        collection(db, "likes"),
        where("userId", "==", uid),
        where("postId", "==", post.id)
      );
      const saveQ = query(
        collection(db, "saves"),
        where("userId", "==", uid),
        where("postId", "==", post.id)
      );
      const [likeSnap, saveSnap] = await Promise.all([getDocs(likeQ), getDocs(saveQ)]);
      setLiked(!likeSnap.empty);
      setSaved(!saveSnap.empty);
    })();
  }, [uid, post.id, post.userId]);

  const isGiveaway = (post.category || "").toLowerCase().includes("give");
  const isSwap = (post.category || "").toLowerCase().includes("swap");
  const showSwapOption = isSwap || (!isSwap && !isGiveaway);
  const showGiveOption = isGiveaway || (!isSwap && !isGiveaway);

  const loadMyPosts = async () => {
    const currentUid = getAuth().currentUser?.uid;
    if (!currentUid) {
      Alert.alert("Error", "You must be logged in to swap.");
      return;
    }
    try {
      setMyPostsLoading(true);
      const qMy = query(collection(db, "posts"), where("userId", "==", currentUid));
      const snap = await getDocs(qMy);
      const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      const availableOnly = raw.filter((p: any) => {
        const status = (p.availabilityStatus as string) || "Available";
        return status === "Available";
      });
      setMyPosts(availableOnly);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to load your items.");
    } finally {
      setMyPostsLoading(false);
    }
  };

  const handleChooseSwap = async () => {
    setShowInterestModal(false);
    if (!(await ensureTransactionsAllowed())) return;
    await loadMyPosts();
    setShowSwapSelectModal(true);
  };

  const handleConfirmSwap = async () => {
    if (!selectedOfferedPostId) {
      Alert.alert("Select an item", "Please choose one of your items to offer.");
      return;
    }
    if (!post.userId) {
      Alert.alert("Error", "This post has no owner.");
      return;
    }
    if (!(await ensureTransactionsAllowed())) return;
    try {
      await createSwapRequest(post.id, post.userId, selectedOfferedPostId);
      setShowSwapSelectModal(false);
      setSelectedOfferedPostId(null);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to send swap request.");
    }
  };

  const handleChooseReceive = async () => {
    setShowInterestModal(false);
    if (!post.userId) {
      Alert.alert("Error", "This post has no owner.");
      return;
    }
    if (!(await ensureTransactionsAllowed())) return;
    try {
      await createGiveawayRequest(post.id, post.userId);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to send giveaway request.");
    }
  };

  return (
    <View style={styles.postCard}>
      {images.length > 0 ? (
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / imageSize))}
            scrollEventThrottle={16}
          >
            {images.map((uri, idx) => (
              <Image
                key={idx}
                source={{ uri }}
                style={{ width: imageSize, height: imageSize, backgroundColor: "#ddd" }}
                resizeMode="cover"
              />
            ))}
          </ScrollView>

          <View style={styles.counterBox}>
            <Text style={styles.counterText}>{index + 1}/{images.length}</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.postImagePlaceholder, { width: imageSize, height: imageSize }]}>
          <Ionicons name="image" size={22} color="#777" />
        </View>
      )}

      <View style={styles.postDetails}>
        <Text style={styles.postDesc} numberOfLines={2}>{post.description || "No description"}</Text>
        <Text style={styles.postMeta} numberOfLines={1}>👕 {post.clothingType || "N/A"} · 📏 {post.size || "N/A"} · 🧵 {post.condition || "N/A"}</Text>
        {post.category && <Text style={styles.postCategory}>{post.category}</Text>}
        {post.location && <Text style={styles.postLocation} numberOfLines={1}>📍 {post.location}</Text>}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 }}>
          <TouchableOpacity onPress={async () => { await toggleLike(post.id); setLiked((s) => !s); }}>
            <Ionicons name={liked ? "heart" : "heart-outline"} size={24} color={liked ? "#E25563" : "#BDBDBD"} />
          </TouchableOpacity>

          <TouchableOpacity onPress={async () => { await toggleSave(post.id); setSaved((s) => !s); }}>
            <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={24} color={saved ? "#D95C74" : "#BDBDBD"} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tradeBtn}
            onPress={async () => {
              if (!(await ensureTransactionsAllowed())) return;
              setShowInterestModal(true);
            }}
          >
            <Ionicons name="swap-horizontal" size={18} color="#fff" />
            <Text style={styles.tradeText}>I&apos;m Interested</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal
        visible={showRestrictionModal}
        transparent
        animationType="fade"
        onRequestClose={closeRestrictionModal}
      >
        <View style={styles.restrictionModalOverlay}>
          <View style={styles.restrictionModalCard}>
            <View style={styles.restrictionIconWrap}>
              <Ionicons name="lock-closed-outline" size={26} color="#D95C74" />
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

      {/* Interest modal (simple) */}
      <Modal visible={showInterestModal} transparent animationType="fade" onRequestClose={() => setShowInterestModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>What do you want to do?</Text>
            <Text style={styles.modalSubtitle}>Item: <Text style={{ fontWeight: '700' }}>{post.clothingType || post.description || 'Item'}</Text></Text>
            {showSwapOption && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseSwap}><Text style={styles.modalBtnText}>Swap with one of my items</Text></TouchableOpacity>
            )}
            {showGiveOption && (
              <TouchableOpacity style={styles.modalBtn} onPress={handleChooseReceive}><Text style={styles.modalBtnText}>Receive as giveaway</Text></TouchableOpacity>
            )}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setShowInterestModal(false)}><Text style={styles.modalCancelText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Swap select modal (reused) */}
      <Modal visible={showSwapSelectModal} transparent animationType="fade" onRequestClose={() => setShowSwapSelectModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '70%' }]}>
            <Text style={styles.modalTitle}>Choose one of your items</Text>
            {myPostsLoading ? (
              <View style={{ paddingVertical: 20 }}><ActivityIndicator size="large" /></View>
            ) : myPosts.length === 0 ? (
              <View style={{ paddingVertical: 10 }}>
                <Text style={{ textAlign: 'center', marginBottom: 12 }}>You have no items to offer yet.</Text>
                <TouchableOpacity style={styles.modalBtn} onPress={() => { setShowSwapSelectModal(false); }}>
                  <Text style={styles.modalBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <FlatList data={myPosts} keyExtractor={(i) => i.id} style={{ maxHeight: 250 }} renderItem={({ item }) => {
                  const selected = selectedOfferedPostId === item.id;
                  return (
                    <TouchableOpacity style={[styles.myPostItem, selected && styles.myPostItemSelected]} onPress={() => setSelectedOfferedPostId(item.id)}>
                      {item.images?.[0] ? (
                        <Image source={{ uri: item.images[0] }} style={styles.myPostImage} />
                      ) : (
                        <View style={[styles.myPostImage, { backgroundColor: '#ddd', alignItems: 'center', justifyContent: 'center' }]}>
                          <Ionicons name="image" size={18} color="#777" />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.myPostTitle}>{item.clothingType || 'My item'}</Text>
                        {item.description && <Text style={styles.myPostDesc} numberOfLines={1}>{item.description}</Text>}
                        <Text style={styles.myPostMeta}>Size: {item.size || 'N/A'} • Condition: {item.condition || 'N/A'}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                }} />

                <TouchableOpacity style={[styles.modalBtn, { marginTop: 12 }]} onPress={handleConfirmSwap}><Text style={styles.modalBtnText}>Confirm Swap Request</Text></TouchableOpacity>
              </>
            )}

            <TouchableOpacity style={styles.modalCancel} onPress={() => setShowSwapSelectModal(false)}><Text style={styles.modalCancelText}>Close</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* ─────────────────────────────
   STYLES
───────────────────────────── */
const styles = StyleSheet.create({
  fullCenter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    backgroundColor: "#fff",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: "#111",
  },

  profileBox: {
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: "#f0f0f0",
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 8,
    backgroundColor: "#e5e7eb",
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 8,
    backgroundColor: "#e5e7eb",
    justifyContent: "center",
    alignItems: "center",
  },
  displayName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111",
  },
  username: {
    fontSize: 13,
    color: "#6b7280",
    marginTop: 2,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  ratingText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#111",
  },
  ratingMeta: {
    fontSize: 11.5,
    color: "#6b7280",
  },
  postCount: {
    fontSize: 12,
    color: "#6b7280",
    marginTop: 4,
  },
  noPosts: {
    textAlign: "center",
    marginTop: 20,
    color: "#777",
    fontSize: 13,
  },

  postCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#eee",
    marginTop: 12,
    overflow: "hidden",
  },
  postImagePlaceholder: {
    backgroundColor: "#e5e7eb",
    justifyContent: "center",
    alignItems: "center",
  },
  postDetails: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  postDesc: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
    color: "#111",
  },
  postMeta: { fontSize: 12, color: "#555" },
  postCategory: {
    fontSize: 12,
    color: "#007bff",
    marginTop: 2,
    fontWeight: "600",
  },
  postLocation: {
    fontSize: 11,
    color: "#6b7280",
    marginTop: 2,
  },

  counterBox: {
    position: "absolute",
    right: 8,
    bottom: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  counterText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  tradeBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007bff",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  tradeText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 4,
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
    color: "#D95C74",
    marginBottom: 6,
    textAlign: "center",
  },
  restrictionTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "800",
    color: "#111",
    textAlign: "center",
  },
  restrictionMessage: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: "#555",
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
    color: "#D95C74",
    marginBottom: 6,
  },
  restrictionDetailsText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#111",
  },
  restrictionCloseButton: {
    width: "100%",
    marginTop: 16,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: "#D95C74",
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
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  modalBox: {
    width: "80%",
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 20,
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
  },
  modalSubtitle: {
    fontSize: 14,
    color: "#555",
    marginBottom: 20,
  },
  modalBtn: {
    width: "100%",
    backgroundColor: "#007bff",
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: "center",
    marginBottom: 10,
  },
  modalBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  modalCancel: {
    width: "100%",
    paddingVertical: 10,
    alignItems: "center",
  },
  modalCancelText: {
    color: "#007bff",
    fontSize: 16,
    fontWeight: "600",
  },
  myPostItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#ddd",
    marginBottom: 10,
  },
  myPostItemSelected: {
    borderColor: "#007bff",
    backgroundColor: "#e5f1ff",
  },
  myPostImage: {
    width: 50,
    height: 50,
    borderRadius: 6,
    marginRight: 10,
  },
  myPostTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111",
  },
  myPostDesc: {
    fontSize: 12,
    color: "#555",
  },
  myPostMeta: {
    fontSize: 12,
    color: "#777",
  },
});
