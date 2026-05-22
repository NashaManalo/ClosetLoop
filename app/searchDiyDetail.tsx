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
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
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
import { db } from "../src/firebase/firebaseConfig";
import { saveSubmittedReportToUser } from "../src/utils/submittedReports";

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
  danger: "#E25563",
  inactiveIcon: "#BDBDBD",
};

const OTHER_LABEL = "Other (open text box)";

const REPORT_DIY_REASONS = [
  "Inappropriate content",
  "Misleading DIY instructions",
  "Unsafe or harmful tutorial",
  "Spam or scam content",
  "Copied or stolen content",
  "Harassment or bullying",
  "Suspicious activity",
  OTHER_LABEL,
];

type NoticeModalState = {
  visible: boolean;
  title: string;
  message: string;
  icon: keyof typeof Ionicons.glyphMap;
};

type ConfirmModalState = {
  visible: boolean;
  reason: string;
};

function getDisplayName(user: any, fallback = "User") {
  return (
    user?.displayName ||
    user?.name ||
    `${user?.firstName || ""} ${user?.lastName || ""}`.trim() ||
    user?.username ||
    fallback
  );
}

export default function SearchDiyDetail() {
  const { diyId, id } = useLocalSearchParams<{ diyId?: string; id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const auth = getAuth();
  const currentUserId = auth.currentUser?.uid || null;

  const [tutorial, setTutorial] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [savingReport, setSavingReport] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  const [showReportMenuModal, setShowReportMenuModal] = useState(false);
  const [showReportReasonModal, setShowReportReasonModal] = useState(false);
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [customReportReason, setCustomReportReason] = useState("");
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    visible: false,
    reason: "",
  });
  const [noticeModal, setNoticeModal] = useState<NoticeModalState>({
    visible: false,
    title: "",
    message: "",
    icon: "information-circle-outline",
  });

  const scrollRef = useRef<any>(null);
  const [stepIndex, setStepIndex] = useState(0);

  const tutorialId = String(diyId || id || "");

  useEffect(() => {
    const load = async () => {
      try {
        if (!tutorialId) return;

        const ref = doc(db, "diyPosts", tutorialId);
        const snap = await getDoc(ref);

        if (snap.exists()) {
          const raw = snap.data() as any;
          const data = { id: tutorialId, ...raw } as any;

          setTutorial(data);

          const likeSnap = await getDocs(
            query(collection(db, "likes"), where("postId", "==", tutorialId))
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
            if (userSnap.exists()) {
              setUserData({ id: creatorId, ...userSnap.data() });
            }
          }
        }
      } catch (error) {
        console.log("SearchDiyDetail load error:", error);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [tutorialId]);

  const showNotice = (
    title: string,
    message: string,
    icon: keyof typeof Ionicons.glyphMap = "information-circle-outline"
  ) => {
    setNoticeModal({ visible: true, title, message, icon });
  };

  const closeAllReportModals = () => {
    setShowReportMenuModal(false);
    setShowReportReasonModal(false);
    setShowCustomReportModal(false);
    setConfirmModal({ visible: false, reason: "" });
  };

  const openReportMenu = () => {
    setCustomReportReason("");
    setShowReportMenuModal(true);
  };

  const handleSelectReportReason = (reason: string) => {
    if (reason === OTHER_LABEL) {
      setShowReportReasonModal(false);
      setShowCustomReportModal(true);
      return;
    }

    setConfirmModal({ visible: true, reason });
  };

  const handleSubmitCustomReason = () => {
    const trimmed = customReportReason.trim();

    if (!trimmed) {
      showNotice("Missing details", "Please enter your report details.", "alert-circle-outline");
      return;
    }

    setConfirmModal({ visible: true, reason: trimmed });
  };

  const submitReport = async (finalReason: string) => {
    if (!tutorial) {
      showNotice("Error", "Missing DIY post details.", "alert-circle-outline");
      return;
    }

    if (!currentUserId) {
      showNotice("Login required", "Please log in before submitting a report.", "alert-circle-outline");
      return;
    }

    try {
      setSavingReport(true);

      const creatorId = tutorial.userID || tutorial.userId || null;

      const reporterSnap = await getDoc(doc(db, "users", currentUserId));
      const reporterData = reporterSnap.exists()
        ? { id: currentUserId, ...(reporterSnap.data() as any) }
        : null;

      const reporterName = getDisplayName(reporterData, "Unknown");
      const reporterUsername =
        reporterData?.username || reporterData?.displayName || reporterName || "Unknown";

      const reportedName =
        getDisplayName(userData, tutorial.creatorUsername || "DIY Creator") ||
        tutorial.creatorUsername ||
        "DIY Creator";

      const reportedUsername =
        userData?.username ||
        userData?.displayName ||
        tutorial.creatorUsername ||
        reportedName;

      const reportPayload = {
        id: `diy-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: "DIY",
        reportType: "diy",

        diyPostId: tutorial.id || tutorialId,
        postId: tutorial.id || tutorialId,
        postTitle: tutorial.title || null,
        postThumbnail: tutorial.thumbnail || tutorial.images?.[0] || tutorial.imageUrl || null,

        reporterId: currentUserId,
        reporterName,
        reporterUsername,

        reportedUserId: creatorId,
        reportedName,
        reportedUsername,
        reportedPhotoURL: userData?.photoURL || tutorial.creatorPhotoURL || null,

        category: finalReason,
        details: finalReason,
        status: "pending",
        createdAt: new Date(),
        sourceScreen: "searchDiyDetail",
      };

      try {
        await addDoc(collection(db, "reports"), reportPayload);
      } catch (error: any) {
        if (error?.code !== "permission-denied") {
          throw error;
        }

        console.log("submit DIY report fallback: saving to submittedReports", error);
        await saveSubmittedReportToUser({
          db,
          userId: currentUserId,
          report: reportPayload,
        });
      }

      closeAllReportModals();
      setCustomReportReason("");
      showNotice(
        "Report submitted",
        "Your report has been sent to the admin for review.",
        "checkmark-circle-outline"
      );
    } catch (error) {
      console.log("submit DIY report error:", error);
      showNotice("Error", "Failed to submit report. Please try again.", "alert-circle-outline");
    } finally {
      setSavingReport(false);
    }
  };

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

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.pink} />
        <Text style={styles.loadingText}>Loading DIY guide...</Text>
      </View>
    );
  }

  if (!tutorial) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={34} color={THEME.pink} />
        <Text style={styles.notFoundText}>Tutorial not found</Text>
        <TouchableOpacity style={styles.centerBackButton} onPress={() => router.back()}>
          <Text style={styles.centerBackButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const totalSteps = tutorial.steps?.length || 0;
  const creatorId = tutorial.userID || tutorial.userId;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top * 0, 8) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={THEME.pink} />
        </TouchableOpacity>

        <Text style={styles.topTitle}>DIY Guide</Text>

        <TouchableOpacity
          onPress={openReportMenu}
          style={styles.reportHeaderButton}
          activeOpacity={0.85}
        >
          <Ionicons name="flag-outline" size={15} color={THEME.pink} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={{
            uri:
              tutorial.thumbnail ||
              tutorial.images?.[0] ||
              tutorial.imageUrl ||
              "https://via.placeholder.com/400x400",
          }}
          style={styles.heroImage}
        />

        <View style={styles.heroContent}>
          <Text style={styles.eyebrow}>Community Tutorial</Text>
          <Text style={styles.title}>{tutorial.title || "DIY Tutorial"}</Text>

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

          {(userData || tutorial.creatorUsername) && (
            <TouchableOpacity
              style={styles.creatorRow}
              activeOpacity={0.85}
              onPress={() => {
                if (!creatorId) return;

                router.push({
                  pathname: "/searchAccountProfile",
                  params: { userId: creatorId },
                } as any);
              }}
            >
              <Image
                source={{
                  uri:
                    userData?.photoURL ||
                    tutorial.creatorPhotoURL ||
                    "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                }}
                style={styles.userImage}
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.creatorLabel}>Created by</Text>
                <Text style={styles.username}>
                  {userData?.username ||
                    userData?.displayName ||
                    tutorial.creatorUsername ||
                    "DIY Creator"}
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </TouchableOpacity>
          )}

          <View style={styles.articleMetaRow}>
            <Text style={styles.articleMetaText}>
              By {userData?.username || userData?.displayName || tutorial.creatorUsername || "Community Creator"}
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
              {totalSteps ? Math.min(stepIndex + 1, totalSteps) : 0} / {totalSteps || 0}
            </Text>
          </View>

          {totalSteps > 0 ? (
            <>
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
                      {step.image ? (
                        <Image source={{ uri: step.image }} style={styles.stepImage} />
                      ) : (
                        <View style={styles.stepImagePlaceholder}>
                          <Ionicons name="image-outline" size={34} color="#bbb" />
                        </View>
                      )}

                      <View style={styles.stepTextWrap}>
                        <View style={styles.stepMetaRow}>
                          <Text style={styles.stepBadge}>Step {index + 1}</Text>
                          <Text style={styles.stepMetaText}>
                            Step {index + 1} of {totalSteps || 1}
                          </Text>
                        </View>

                        <Text style={styles.stepHeader}>Step {index + 1}</Text>
                        <Text style={styles.stepText}>{step.text || "No step details."}</Text>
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
            </>
          ) : (
            <Text style={styles.emptySectionText}>No steps listed.</Text>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={showReportMenuModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReportMenuModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.headerIconButton} />
              <Text style={styles.modalTitleCentered}>Report DIY</Text>
              <TouchableOpacity
                onPress={() => setShowReportMenuModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={THEME.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>
              Report this DIY post if it violates community guidelines or contains unsafe instructions.
            </Text>

            <TouchableOpacity
              style={styles.reportOptionCard}
              onPress={() => {
                setShowReportMenuModal(false);
                setShowReportReasonModal(true);
              }}
              activeOpacity={0.85}
            >
              <View style={styles.reportOptionIconWrap}>
                <Ionicons name="construct-outline" size={22} color={THEME.pink} />
              </View>

              <View style={styles.reportOptionTextWrap}>
                <Text style={styles.reportOptionTitle}>Report DIY Post</Text>
                <Text style={styles.reportOptionSubtitle}>
                  Choose a reason and send this DIY post to admin review.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={THEME.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => setShowReportMenuModal(false)}
            >
              <Text style={styles.secondaryModalButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showReportReasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowReportReasonModal(false);
          setShowReportMenuModal(true);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowReportReasonModal(false);
                  setShowReportMenuModal(true);
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Report DIY</Text>

              <TouchableOpacity
                onPress={() => setShowReportReasonModal(false)}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={THEME.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>Select the reason that best describes the issue.</Text>

            <ScrollView
              style={styles.reportReasonScroll}
              contentContainerStyle={styles.reportReasonScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {REPORT_DIY_REASONS.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={styles.reportReasonCard}
                  onPress={() => handleSelectReportReason(reason)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.reportReasonText}>{reason}</Text>
                  <Ionicons name="chevron-forward" size={17} color={THEME.muted} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.secondaryModalButton}
              onPress={() => {
                setShowReportReasonModal(false);
                setShowReportMenuModal(true);
              }}
            >
              <Text style={styles.secondaryModalButtonText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCustomReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowCustomReportModal(false);
          setShowReportReasonModal(true);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                onPress={() => {
                  setShowCustomReportModal(false);
                  setShowReportReasonModal(true);
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.text} />
              </TouchableOpacity>

              <Text style={styles.modalTitleCentered}>Custom Reason</Text>

              <TouchableOpacity
                onPress={() => {
                  setShowCustomReportModal(false);
                  setCustomReportReason("");
                }}
                style={styles.headerIconButton}
              >
                <Ionicons name="close" size={22} color={THEME.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.reportIntroText}>Please describe why you are reporting this DIY post.</Text>

            <TextInput
              value={customReportReason}
              onChangeText={setCustomReportReason}
              placeholder="Type your report details..."
              placeholderTextColor="#9E9E9E"
              style={[styles.input, styles.multilineInput, styles.reportInput]}
              multiline
            />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.secondaryInlineButton}
                onPress={() => {
                  setShowCustomReportModal(false);
                  setShowReportReasonModal(true);
                }}
              >
                <Text style={styles.secondaryInlineButtonText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.primaryInlineButton} onPress={handleSubmitCustomReason}>
                <Text style={styles.primaryInlineButtonText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={confirmModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmModal({ visible: false, reason: "" })}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.confirmIconWrap}>
              <Ionicons name="flag-outline" size={28} color={THEME.pink} />
            </View>

            <Text style={styles.confirmTitle}>Submit Report</Text>
            <Text style={styles.confirmText}>Are you sure you want to report this DIY post?</Text>

            <View style={styles.reasonPreviewBox}>
              <Text style={styles.reasonPreviewLabel}>Reason</Text>
              <Text style={styles.reasonPreviewText}>{confirmModal.reason}</Text>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.secondaryInlineButton}
                disabled={savingReport}
                onPress={() => setConfirmModal({ visible: false, reason: "" })}
              >
                <Text style={styles.secondaryInlineButtonText}>No</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryInlineButton, savingReport && styles.disabledButton]}
                disabled={savingReport}
                onPress={() => submitReport(confirmModal.reason)}
              >
                <Text style={styles.primaryInlineButtonText}>
                  {savingReport ? "Submitting..." : "Yes, Report"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={noticeModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setNoticeModal((prev) => ({ ...prev, visible: false }))}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.confirmIconWrap}>
              <Ionicons name={noticeModal.icon} size={30} color={THEME.pink} />
            </View>

            <Text style={styles.confirmTitle}>{noticeModal.title}</Text>
            <Text style={styles.confirmText}>{noticeModal.message}</Text>

            <TouchableOpacity
              style={[styles.primaryInlineButton, { alignSelf: "stretch", marginTop: 12 }]}
              onPress={() => setNoticeModal((prev) => ({ ...prev, visible: false }))}
            >
              <Text style={styles.primaryInlineButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.shell,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    backgroundColor: THEME.shell,
  },
  backButton: {
    width: 45,
    height: 45,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.soft,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  topTitle: {
    flex: 1,
    marginHorizontal: 8,
    height: 45,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.soft,
    textAlign: "center",
    textAlignVertical: "center",
    paddingTop: 11,
    fontSize: 15,
    fontWeight: "800",
    color: THEME.text,
  },
  reportHeaderButton: {
    minWidth: 104,
    height: 45,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.pink,
    paddingHorizontal: 10,
  },
  reportHeaderButtonText: {
    fontSize: 12,
    fontWeight: "800",
    color: THEME.pink,
  },
  heroImage: {
    width: CONTENT_WIDTH,
    height: 260,
    alignSelf: "center",
    marginTop: 14,
    borderRadius: 20,
    resizeMode: "cover",
    backgroundColor: "#eee",
  },
  heroContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },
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
  description: {
    fontSize: 16,
    lineHeight: 25,
    color: THEME.muted,
  },
  metaWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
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
  metaChipMint: {
    backgroundColor: THEME.mint,
    borderColor: "#c7e8cf",
  },
  metaChipText: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: "700",
    color: THEME.text,
  },
  metaChipMintText: {
    color: THEME.mintText,
  },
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
  username: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.text,
  },
  articleMetaRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  articleMetaText: {
    fontSize: 13,
    fontWeight: "600",
    color: THEME.muted,
  },
  articleMetaDivider: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#d9b7c9",
    marginHorizontal: 10,
  },
  likesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  section: {
    marginTop: 28,
    marginHorizontal: 16,
    paddingTop: 0,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: THEME.pink,
    marginBottom: 14,
  },
  progressText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#777",
  },
  materialsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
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
  materialDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: THEME.pink,
    marginRight: 8,
  },
  materialText: {
    fontSize: 14,
    color: THEME.text,
    fontWeight: "600",
  },
  emptySectionText: {
    fontSize: 14,
    color: THEME.muted,
  },
  stepsScroll: {
    width,
    marginLeft: -16,
  },
  slide: {
    width,
    paddingBottom: 0,
  },
  stepBody: {
    width: CONTENT_WIDTH,
    alignSelf: "center",
  },
  stepImage: {
    width: "100%",
    height: CONTENT_WIDTH * 0.92,
    borderRadius: 28,
    backgroundColor: "#eee",
  },
  stepImagePlaceholder: {
    width: "100%",
    height: CONTENT_WIDTH * 0.92,
    borderRadius: 28,
    backgroundColor: "#eee",
    alignItems: "center",
    justifyContent: "center",
  },
  stepTextWrap: {
    paddingTop: 16,
    paddingBottom: 6,
  },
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
  stepMetaText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#8d7480",
  },
  stepHeader: {
    fontSize: 20,
    fontWeight: "900",
    color: THEME.pinkDark,
    marginBottom: 8,
  },
  stepText: {
    fontSize: 15,
    lineHeight: 23,
    color: THEME.text,
  },
  controlsRow: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnDisabled: {
    opacity: 0.38,
  },
  paginationWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    flex: 1,
    marginHorizontal: 10,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ecd3df",
  },
  paginationDotActive: {
    width: 22,
    backgroundColor: THEME.pink,
  },
  controlsLabelRow: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  controlsLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.pink,
  },
  controlsLabelDisabled: {
    opacity: 0.45,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: THEME.shell,
    paddingHorizontal: 20,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "700",
    color: THEME.muted,
  },
  notFoundText: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: "800",
    color: THEME.text,
  },
  centerBackButton: {
    marginTop: 16,
    backgroundColor: THEME.pink,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  centerBackButtonText: {
    color: "#fff",
    fontWeight: "800",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: THEME.text,
  },
  reportIntroText: {
    fontSize: 13,
    color: THEME.muted,
    lineHeight: 19,
    marginBottom: 14,
  },
  reportOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: THEME.border,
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
    backgroundColor: "#FDE7F0",
    marginRight: 12,
  },
  reportOptionTextWrap: {
    flex: 1,
  },
  reportOptionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: THEME.text,
  },
  reportOptionSubtitle: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 17,
    marginTop: 3,
  },
  reportReasonScroll: {
    maxHeight: 320,
    marginBottom: 14,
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
    borderColor: THEME.border,
    marginBottom: 10,
  },
  reportReasonText: {
    flex: 1,
    fontSize: 14,
    color: THEME.text,
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    backgroundColor: "#fff",
    color: THEME.text,
  },
  multilineInput: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  reportInput: {
    backgroundColor: "#FFF8FB",
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },
  secondaryInlineButton: {
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    backgroundColor: "#FFF",
  },
  secondaryInlineButtonText: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: "700",
  },
  primaryInlineButton: {
    backgroundColor: THEME.pink,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  primaryInlineButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "800",
  },
  secondaryModalButton: {
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  secondaryModalButtonText: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: "700",
  },
  confirmIconWrap: {
    alignSelf: "center",
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FDE7F0",
    marginBottom: 12,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
    color: THEME.text,
    marginBottom: 6,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    color: THEME.muted,
  },
  reasonPreviewBox: {
    marginTop: 14,
    backgroundColor: "#FFF8FB",
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
  },
  reasonPreviewLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: THEME.pink,
    marginBottom: 5,
    textTransform: "uppercase",
  },
  reasonPreviewText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    color: THEME.text,
  },
  disabledButton: {
    opacity: 0.6,
  },
});
