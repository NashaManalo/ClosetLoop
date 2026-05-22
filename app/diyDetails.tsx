import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";

const { width } = Dimensions.get("window");
const CONTENT_WIDTH = width - 32;

const THEME = {
  pink: "#D95C74",
  pinkDark: "#D95C74",
  shell: "#FFF7F8",
  card: "#FFFFFF",
  soft: "#F9DDE2",
  border: "#E9E9E9",
  text: "#2C2C2C",
  muted: "#6F6F6F",
  mint: "#E6F4EA",
  mintText: "#2C2C2C",
  green: "#4caf50",
  inactiveIcon: "#BDBDBD",
  danger: "#E25563",
};

export default function DiyDetails() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const auth = getAuth();
  const currentUserId = auth.currentUser?.uid || null;

  const [tutorial, setTutorial] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [likeCount, setLikeCount] = useState(0);

  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const scrollRef = useRef<any>(null);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const ref = doc(db, "diyPosts", String(id));
        const snap = await getDoc(ref);

        if (snap.exists()) {
          const raw = snap.data() as any;
          const data = { id, ...raw } as any;

          setTutorial(data);

          const likeSnap = await getDocs(
            query(collection(db, "likes"), where("postId", "==", String(id)))
          );

          const diyLikes = likeSnap.docs.filter((likeDoc) => {
            const likeData = likeDoc.data() as any;
            return !likeData.targetType || likeData.targetType === "DIY";
          });

          setLikeCount(diyLikes.length);

          const creatorId = data.userID || data.userId;

          if (creatorId) {
            const userRef = doc(db, "users", creatorId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) setUserData(userSnap.data());
          }
        }
      } catch (error) {
        console.log("Load DIY details error:", error);
        Alert.alert("Error", "Failed to load DIY details.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [id]);

  const goNext = () => {
    if (!tutorial?.steps || stepIndex >= tutorial.steps.length - 1) return;
    const newIndex = stepIndex + 1;
    scrollRef.current?.scrollTo({ x: width * newIndex, animated: true });
    setStepIndex(newIndex);
  };

  const goPrev = () => {
    if (stepIndex <= 0) return;
    const newIndex = stepIndex - 1;
    scrollRef.current?.scrollTo({ x: width * newIndex, animated: true });
    setStepIndex(newIndex);
  };

  const openEditDIY = () => {
    setShowOptionsModal(false);

    router.push({
      pathname: "/editDiy",
      params: { id: String(id) },
    } as any);
  };

  const openDeleteConfirm = () => {
    setShowOptionsModal(false);
    setShowDeleteConfirmModal(true);
  };

  const deleteDIY = async () => {
    try {
      if (!id || deleting) return;

      setDeleting(true);
      await deleteDoc(doc(db, "diyPosts", String(id)));

      setShowDeleteConfirmModal(false);

      Alert.alert("DIY Deleted", "Your DIY guide has been deleted.", [
        {
          text: "OK",
          onPress: () => router.replace("/profile"),
        },
      ]);
    } catch (error) {
      console.log("Delete DIY error:", error);
      Alert.alert("Error", "Failed to delete DIY. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.pink} />
      </View>
    );
  }

  if (!tutorial) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Tutorial not found</Text>
      </View>
    );
  }

  const totalSteps = tutorial.steps?.length || 0;
  const creatorId = tutorial.userID || tutorial.userId;
  const isOwner = !!currentUserId && !!creatorId && currentUserId === creatorId;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top * 0, 8) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.topIconBtn}>
          <Ionicons name="chevron-back" size={24} color={THEME.pink} />
        </TouchableOpacity>

        <Text style={styles.topTitle}>DIY Guide</Text>

        {isOwner ? (
          <TouchableOpacity
            onPress={() => setShowOptionsModal(true)}
            style={styles.topIconBtn}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={THEME.pink} />
          </TouchableOpacity>
        ) : (
          <View style={styles.topIconSpacer} />
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={{ uri: tutorial.thumbnail }}
          style={styles.heroImage}
          resizeMode="contain"
        />

        <View style={styles.heroContent}>
          <Text style={styles.eyebrow}>Community Tutorial</Text>
          <Text style={styles.title}>{tutorial.title}</Text>

          {tutorial.description ? (
            <Text style={styles.description}>{tutorial.description}</Text>
          ) : null}

          <View style={styles.metaWrap}>
            {!!tutorial.category && (
              <View style={styles.metaChip}>
                <Ionicons name="pricetag-outline" size={14} color={THEME.pink} />
                <Text style={styles.metaChipText}>{tutorial.category}</Text>
              </View>
            )}

            {!!tutorial.difficulty && (
              <View style={[styles.metaChip, styles.metaChipMint]}>
                <Ionicons name="barbell-outline" size={14} color={THEME.mintText} />
                <Text style={[styles.metaChipText, styles.metaChipMintText]}>
                  {tutorial.difficulty}
                </Text>
              </View>
            )}

            {!!tutorial.estimatedTime && (
              <View style={styles.metaChip}>
                <Ionicons name="time-outline" size={14} color={THEME.pink} />
                <Text style={styles.metaChipText}>{tutorial.estimatedTime}</Text>
              </View>
            )}
          </View>

          {userData && (
            <TouchableOpacity
              style={styles.creatorRow}
              activeOpacity={0.85}
              onPress={() => {
                if (!creatorId) return;

                router.push({
                  pathname: "/otherUserProfile",
                  params: { userId: creatorId },
                } as any);
              }}
            >
              <Image
                source={{
                  uri:
                    userData.photoURL ||
                    "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                }}
                style={styles.userImage}
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.creatorLabel}>Created by</Text>
                <Text style={styles.username}>
                  {userData.username || userData.displayName || "DIY Creator"}
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </TouchableOpacity>
          )}

          <View style={styles.articleMetaRow}>
            <Text style={styles.articleMetaText}>
              By {userData?.username || userData?.displayName || "Community Creator"}
            </Text>

            <View style={styles.articleMetaDivider} />

            <View style={styles.likesRow}>
              <Ionicons name="heart" size={14} color={THEME.pink} />
              <Text style={styles.articleMetaText}>
                {likeCount} {likeCount === 1 ? "like" : "likes"}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Materials Needed</Text>

          <View style={styles.materialsWrap}>
            {tutorial.materials?.length ? (
              tutorial.materials.map((m: string, index: number) => (
                <View key={index} style={styles.materialChip}>
                  <View style={styles.materialDot} />
                  <Text style={styles.materialText}>{m}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptySectionText}>No materials listed.</Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Step-by-Step</Text>
            <Text style={styles.progressText}>
              {Math.min(stepIndex + 1, totalSteps)} / {totalSteps || 1}
            </Text>
          </View>

          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            ref={scrollRef}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / width);
              setStepIndex(idx);
            }}
            style={styles.stepsScroll}
          >
            {(tutorial.steps || []).map((step: any, index: number) => (
              <View key={index} style={styles.slide}>
                <View style={styles.stepBody}>
                  <Image
                    source={{ uri: step.image }}
                    style={styles.stepImage}
                    resizeMode="cover"
                  />

                  <View style={styles.stepTextWrap}>
                    <View style={styles.stepMetaRow}>
                      <Text style={styles.stepBadge}>Step {index + 1}</Text>
                      <Text style={styles.stepMetaText}>
                        Step {index + 1} of {totalSteps || 1}
                      </Text>
                    </View>

                    <Text style={styles.stepHeader}>Step {index + 1}</Text>
                    <Text style={styles.stepText}>{step.text}</Text>
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={[styles.navBtn, stepIndex === 0 && styles.navBtnDisabled]}
              disabled={stepIndex === 0}
              onPress={goPrev}
              accessibilityRole="button"
              accessibilityLabel="Go to previous step"
            >
              <Ionicons name="arrow-back" size={20} color="#fff" />
            </TouchableOpacity>

            <View style={styles.paginationWrap}>
              {(tutorial.steps || []).map((_: any, index: number) => (
                <View
                  key={index}
                  style={[
                    styles.paginationDot,
                    index === stepIndex && styles.paginationDotActive,
                  ]}
                />
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.navBtn,
                stepIndex === totalSteps - 1 && styles.navBtnDisabled,
              ]}
              disabled={stepIndex === totalSteps - 1}
              onPress={goNext}
              accessibilityRole="button"
              accessibilityLabel="Go to next step"
            >
              <Ionicons name="arrow-forward" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={styles.controlsLabelRow}>
            <Text
              style={[
                styles.controlsLabel,
                stepIndex === 0 && styles.controlsLabelDisabled,
              ]}
            >
              Back
            </Text>
            <Text
              style={[
                styles.controlsLabel,
                stepIndex === totalSteps - 1 && styles.controlsLabelDisabled,
              ]}
            >
              Next
            </Text>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={showOptionsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOptionsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.optionsCard}>
            <View style={styles.optionsHandle} />

            <Text style={styles.optionsTitle}>DIY Options</Text>
            <Text style={styles.optionsSubtitle}>
              Manage this DIY guide. You can edit the details or delete it permanently.
            </Text>

            <TouchableOpacity style={styles.optionRow} onPress={openEditDIY}>
              <View style={[styles.optionIconWrap, styles.optionEditIcon]}>
                <Ionicons name="create-outline" size={20} color={THEME.pink} />
              </View>

              <View style={styles.optionTextBox}>
                <Text style={styles.optionTitle}>Edit DIY</Text>
                <Text style={styles.optionDescription}>
                  Update the title, image, materials, or steps.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.optionRow} onPress={openDeleteConfirm}>
              <View style={[styles.optionIconWrap, styles.optionDeleteIcon]}>
                <Ionicons name="trash-outline" size={20} color={THEME.danger} />
              </View>

              <View style={styles.optionTextBox}>
                <Text style={[styles.optionTitle, { color: THEME.danger }]}>Delete DIY</Text>
                <Text style={styles.optionDescription}>
                  Remove this DIY guide from ClosetLoop.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionsCancelButton}
              onPress={() => setShowOptionsModal(false)}
            >
              <Text style={styles.optionsCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDeleteConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteConfirmModal(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmIconDanger}>
              <Ionicons name="warning-outline" size={24} color="#fff" />
            </View>

            <Text style={styles.confirmTitle}>Delete DIY?</Text>
            <Text style={styles.confirmMessage}>
              Are you sure you want to delete this DIY guide? This action cannot be undone.
            </Text>

            <View style={styles.confirmPreviewCard}>
              <Image source={{ uri: tutorial.thumbnail }} style={styles.confirmPreviewImage} />

              <View style={styles.confirmPreviewTextBox}>
                <Text style={styles.confirmPreviewTitle} numberOfLines={2}>
                  {tutorial.title || "DIY Guide"}
                </Text>
                <Text style={styles.confirmPreviewSubtitle} numberOfLines={2}>
                  {tutorial.category || "DIY"} • {tutorial.difficulty || "No difficulty"}
                </Text>
              </View>
            </View>

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setShowDeleteConfirmModal(false)}
                disabled={deleting}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.confirmDeleteBtn, deleting && styles.disabledButton]}
                onPress={deleteDIY}
                disabled={deleting}
              >
                <Text style={styles.confirmDeleteText}>
                  {deleting ? "Deleting..." : "Delete"}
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
  container: { flex: 1, backgroundColor: THEME.shell },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    backgroundColor: THEME.shell,
  },
  topIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.soft,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  topIconSpacer: { width: 42, height: 42 },
  topTitle: {
    flex: 1,
    marginHorizontal: 10,
    fontSize: 18,
    fontWeight: "900",
    color: THEME.text,
  },
  heroImage: {
    width: CONTENT_WIDTH,
    height: 300,
    alignSelf: "center",
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  heroContent: { paddingHorizontal: 16, paddingTop: 18 },
  eyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: THEME.pink,
    marginBottom: 8,
  },
  title: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "900",
    color: THEME.pinkDark,
    marginBottom: 12,
  },
  description: { fontSize: 16, lineHeight: 25, color: THEME.muted },
  metaWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.soft,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  metaChipMint: { backgroundColor: THEME.mint, borderColor: "#c7e8cf" },
  metaChipText: { marginLeft: 6, fontSize: 12, fontWeight: "700", color: THEME.text },
  metaChipMintText: { color: THEME.mintText },
  creatorRow: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 10,
  },
  userImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
    backgroundColor: "#f2e7ed",
  },
  creatorLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    color: "#777",
    marginBottom: 3,
  },
  username: { fontSize: 15, fontWeight: "800", color: THEME.text },
  articleMetaRow: { marginTop: 14, flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  articleMetaText: { fontSize: 13, fontWeight: "600", color: THEME.muted },
  articleMetaDivider: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#d9b7c9",
    marginHorizontal: 10,
  },
  likesRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  section: { marginTop: 28, marginHorizontal: 16, paddingTop: 0 },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: "900", color: THEME.pink, marginBottom: 14 },
  progressText: { fontSize: 12, fontWeight: "800", color: "#777" },
  materialsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  materialChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.soft,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  materialDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.pink, marginRight: 8 },
  materialText: { fontSize: 14, color: THEME.text, fontWeight: "600" },
  emptySectionText: { fontSize: 14, color: THEME.muted },
  stepsScroll: { width: width, marginLeft: -16 },
  slide: { width, paddingBottom: 0 },
  stepBody: { width: CONTENT_WIDTH, alignSelf: "center" },
  stepImage: { width: "100%", height: CONTENT_WIDTH * 0.92, borderRadius: 28, backgroundColor: "#eee" },
  stepTextWrap: { paddingTop: 16, paddingBottom: 6 },
  stepMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  stepBadge: {
    alignSelf: "flex-start",
    backgroundColor: THEME.soft,
    color: THEME.pink,
    fontSize: 12,
    fontWeight: "800",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: "hidden",
    marginBottom: 0,
  },
  stepMetaText: { fontSize: 12, fontWeight: "700", color: "#8d7480" },
  stepHeader: { fontSize: 20, fontWeight: "900", color: THEME.pinkDark, marginBottom: 8 },
  stepText: { fontSize: 15, lineHeight: 23, color: THEME.text },
  controlsRow: { marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnDisabled: { opacity: 0.38 },
  paginationWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    flex: 1,
    marginHorizontal: 10,
  },
  paginationDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ecd3df" },
  paginationDotActive: { width: 22, backgroundColor: THEME.pink },
  controlsLabelRow: { marginTop: 8, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  controlsLabel: { fontSize: 12, fontWeight: "700", color: THEME.pink },
  controlsLabelDisabled: { opacity: 0.45 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  optionsCard: {
    backgroundColor: THEME.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  optionsHandle: {
    width: 42,
    height: 5,
    borderRadius: 999,
    backgroundColor: THEME.border,
    alignSelf: "center",
    marginBottom: 14,
  },
  optionsTitle: { fontSize: 18, fontWeight: "900", color: THEME.text, marginBottom: 4 },
  optionsSubtitle: { fontSize: 13, color: THEME.muted, lineHeight: 18, marginBottom: 14 },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
  },
  optionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  optionEditIcon: { backgroundColor: THEME.soft },
  optionDeleteIcon: { backgroundColor: "#FEE2E2" },
  optionTextBox: { flex: 1 },
  optionTitle: { fontSize: 15, fontWeight: "900", color: THEME.text },
  optionDescription: { fontSize: 12, color: THEME.muted, marginTop: 2, lineHeight: 16 },
  optionsCancelButton: {
    marginTop: 2,
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: THEME.card,
  },
  optionsCancelText: { color: THEME.text, fontSize: 14, fontWeight: "800" },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 22,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: THEME.card,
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
  confirmIconDanger: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.danger,
    marginBottom: 14,
  },
  confirmTitle: { fontSize: 18, fontWeight: "900", color: THEME.text, textAlign: "center", marginBottom: 8 },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: THEME.muted,
    textAlign: "center",
    marginBottom: 16,
  },
  confirmPreviewCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.shell,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 10,
    marginBottom: 18,
  },
  confirmPreviewImage: { width: 70, height: 70, borderRadius: 12, backgroundColor: THEME.border, marginRight: 12 },
  confirmPreviewTextBox: { flex: 1 },
  confirmPreviewTitle: { fontSize: 14, fontWeight: "900", color: THEME.text, marginBottom: 4 },
  confirmPreviewSubtitle: { fontSize: 12, color: THEME.muted, lineHeight: 17 },
  confirmActions: { flexDirection: "row", gap: 10, width: "100%" },
  confirmCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  confirmCancelText: { color: THEME.text, fontWeight: "700", fontSize: 14 },
  confirmDeleteBtn: {
    flex: 1,
    backgroundColor: THEME.danger,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  confirmDeleteText: { color: "#fff", fontWeight: "900", fontSize: 14 },
  disabledButton: { opacity: 0.7 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: THEME.shell },
  notFoundText: { fontSize: 18, fontWeight: "700", color: THEME.text },
});
