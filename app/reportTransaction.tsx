// app/reportTransaction.tsx

import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { addDoc, collection, doc, getDoc } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { db } from "../src/firebase/firebaseConfig";
import { submitReportToReportsCollection } from "../src/utils/reportWrites";
import {
  cancelTransactionAfterReport,
  saveTransactionReportToTrade,
} from "../src/utils/transactionReports";
import { getReportRestrictionState } from "../src/utils/transactionRules";

const THEME = {
  pink: "#de638a",
  mint: "#c6e2c6",
  lightPink: "#fff7fb",
  pinkLavender: "#f3d9f3",
  green: "#4caf50",
  textDark: "#333",
  textLight: "#fff",
  textMuted: "#6f6f6f",
  background: "#fff7f8",
  cardBackground: "#ffffff",
  cardBorder: "#f3d9f3",
  red: "#F44336",
};

const OTHER_LABEL = "Other (open text box)";

const REPORT_TRANSACTION_REASONS = [
  "No show at meet-up",
  "Harassment or Bullying",
  "Scam or Fraud Behavior",
  "Misleading item details",
  "Suspicious Activity",
  "User constantly cancels transactions",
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

type TradeRequestDoc = {
  id: string;
  ownerId: string;
  requesterId: string;
  type: string;
  status: string;
  requestedPostId: string;
  offeredPostId?: string;
};

type UserDoc = {
  username?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
};

export default function ReportTransactionScreen() {
  const router = useRouter();
  const { tradeRequestId } = useLocalSearchParams<{ tradeRequestId?: string }>();
  const uid = getAuth().currentUser?.uid;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [trade, setTrade] = useState<TradeRequestDoc | null>(null);
  const [reportedUserId, setReportedUserId] = useState<string | null>(null);
  const [reportedName, setReportedName] = useState("Unknown");

  const [showReportOptions, setShowReportOptions] = useState(true);
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<"transaction" | "user" | null>(null);
  const [showCustomReasonModal, setShowCustomReasonModal] = useState(false);
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    const load = async () => {
      if (!tradeRequestId || !uid) {
        setLoading(false);
        return;
      }

      try {
        const tradeSnap = await getDoc(doc(db, "tradeRequests", tradeRequestId));

        if (!tradeSnap.exists()) {
          Alert.alert("Not found", "Transaction not found.");
          router.back();
          return;
        }

        const t = tradeSnap.data() as any;
        const tradeData: TradeRequestDoc = {
          id: tradeSnap.id,
          ownerId: t.ownerId,
          requesterId: t.requesterId,
          type: t.type || "",
          status: t.status || "",
          requestedPostId: t.requestedPostId || "",
          offeredPostId: t.offeredPostId || "",
        };
        setTrade(tradeData);

        const otherUserId = uid === t.ownerId ? t.requesterId : t.ownerId;
        setReportedUserId(otherUserId);

        const reportedSnap = await getDoc(doc(db, "users", otherUserId));
        if (reportedSnap.exists()) {
          const d = reportedSnap.data() as UserDoc;
          setReportedName(
            d.username ||
              d.displayName ||
              `${d.firstName || ""} ${d.lastName || ""}`.trim() ||
              "Unknown"
          );
        }
      } catch (error) {
        console.log("reportTransaction load error:", error);
        Alert.alert("Error", "Failed to load report page.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [tradeRequestId, uid]);

  async function submitReport(finalReason: string) {
    if (!uid) return Alert.alert("Error", "Please login first.");
    if (!trade) return Alert.alert("Error", "Transaction not found.");
    if (!reportedUserId) return Alert.alert("Error", "Reported user not found.");
    if (!reportTarget) return Alert.alert("Error", "Select report type first.");

    try {
      setSubmitting(true);

      const now = new Date();

      const reporterSnap = await getDoc(doc(db, "users", uid));
      const reporterData = reporterSnap.exists()
        ? (reporterSnap.data() as any)
        : null;
      const reporterName = reporterData?.username || "Unknown";

      const reportRestrictionState = getReportRestrictionState(reporterData);

      if (reportRestrictionState.isRestricted) {
        Alert.alert(
          "Reporting restricted",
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
            .join("\n") || "Your reporting access is currently restricted."
        );
        return;
      }

      const reportId = `home-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const reportDocument = {
        id: reportId,
        type: "USER" as const,
        postId: null,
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
      const transactionReport = {
        ...reportDocument,
        reportType: reportTarget,
        tradeRequestId: trade.id,
      };
      const submittedReportTarget = reportTarget;

      try {
        await submitReportToReportsCollection({
          db,
          report: reportDocument,
        });
      } catch (error: any) {
        if (error?.code !== "permission-denied") {
          throw error;
        }

        const freshUserSnap = await getDoc(doc(db, "users", uid));
        const freshRestrictionState = getReportRestrictionState(
          freshUserSnap.data() as any
        );

        if (freshRestrictionState.isRestricted) {
          Alert.alert(
            "Reporting restricted",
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
          return;
        }

        await saveTransactionReportToTrade({
          db,
          tradeId: trade.id,
          report: transactionReport,
        });
      }

      if (submittedReportTarget === "transaction") {
        await cancelTransactionAfterReport({
          db,
          tradeId: trade.id,
          report: transactionReport,
          cancelledBy: uid,
          cancelledByName: reporterName,
        });
      }

      setShowReasonModal(false);
      setShowCustomReasonModal(false);
      setShowReportOptions(false);
      setCustomReason("");
      setReportTarget(null);

      Alert.alert(
        "Report submitted",
        submittedReportTarget === "transaction"
          ? "Your report has been sent for review and this transaction was moved to cancelled."
          : "Your report has been sent for review.",
        [
        {
          text: "OK",
          onPress: () =>
            submittedReportTarget === "transaction"
              ? router.replace({
                  pathname: "/cancelledTransaction",
                  params: { tradeRequestId: trade.id },
                } as any)
              : router.back(),
        },
        ]
      );
    } catch (error) {
      console.log("submitReport error:", error);
      Alert.alert("Error", "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSelectReason(reason: string) {
    if (reason === OTHER_LABEL) {
      setShowReasonModal(false);
      setShowCustomReasonModal(true);
    } else {
      submitReport(reason);
    }
  }

  if (loading) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={THEME.pink} />
        <Text style={styles.loadingText}>Loading report details...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pageHeader}>
          <TouchableOpacity onPress={() => router.back()} style={styles.pageBackButton}>
            <Ionicons name="arrow-back" size={24} color={THEME.textDark} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Report</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Reported User</Text>
          <Text style={styles.infoValue}>{reportedName}</Text>

          {!!trade && (
            <>
              <Text style={styles.infoLabel}>Transaction Type</Text>
              <Text style={styles.infoSubValue}>{trade.type || "-"}</Text>

              <Text style={styles.infoLabel}>Transaction Status</Text>
              <Text style={styles.infoSubValue}>{trade.status || "-"}</Text>
            </>
          )}
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Choose what you want to report</Text>
          <Text style={styles.infoHint}>
            Select the report type first, then choose the reason that best matches the issue.
          </Text>

          <TouchableOpacity
            style={styles.optionButton}
            onPress={() => {
              setReportTarget("transaction");
              setShowReportOptions(false);
              setShowReasonModal(true);
            }}
            disabled={submitting}
          >
            <View style={styles.optionButtonIcon}>
              <Ionicons name="swap-horizontal-outline" size={18} color={THEME.pink} />
            </View>
            <View style={styles.optionButtonContent}>
              <Text style={styles.optionButtonText}>Report Transaction</Text>
              <Text style={styles.optionButtonHint}>
                Problems with the swap, giveaway, meet-up, or transaction flow
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#999" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.optionButton}
            onPress={() => {
              setReportTarget("user");
              setShowReportOptions(false);
              setShowReasonModal(true);
            }}
            disabled={submitting}
          >
            <View style={styles.optionButtonIcon}>
              <Ionicons name="person-outline" size={18} color={THEME.pink} />
            </View>
            <View style={styles.optionButtonContent}>
              <Text style={styles.optionButtonText}>Report User</Text>
              <Text style={styles.optionButtonHint}>
                Fake account, harassment, scam behavior, or unsafe conduct
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#999" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal visible={showReasonModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                style={styles.modalHeaderButton}
                onPress={() => {
                  setShowReasonModal(false);
                  setShowReportOptions(true);
                  setReportTarget(null);
                }}
                disabled={submitting}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                {reportTarget === "user" ? "Report User" : "Report Transaction"}
              </Text>
              <TouchableOpacity
                style={styles.modalHeaderButton}
                onPress={() => {
                  setShowReasonModal(false);
                  setShowReportOptions(true);
                  setReportTarget(null);
                }}
                disabled={submitting}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Select the reason that best describes the issue.
            </Text>

            <ScrollView
              style={styles.reasonScroll}
              contentContainerStyle={styles.reasonScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {(reportTarget === "user"
                ? REPORT_USER_REASONS
                : REPORT_TRANSACTION_REASONS
              ).map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={styles.reasonBtn}
                  onPress={() => handleSelectReason(reason)}
                  disabled={submitting}
                >
                  <Text style={styles.reasonBtnText}>{reason}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.cancelModalBtn}
              onPress={() => {
                setShowReasonModal(false);
                setShowReportOptions(true);
                setReportTarget(null);
              }}
              disabled={submitting}
            >
              <Text style={styles.cancelModalBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showCustomReasonModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <TouchableOpacity
                style={styles.modalHeaderButton}
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setShowReasonModal(true);
                }}
                disabled={submitting}
              >
                <Ionicons name="arrow-back" size={20} color={THEME.textDark} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Custom Reason</Text>
              <TouchableOpacity
                style={styles.modalHeaderButton}
                onPress={() => {
                  setShowCustomReasonModal(false);
                  setCustomReason("");
                }}
                disabled={submitting}
              >
                <Ionicons name="close" size={22} color={THEME.textDark} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Add details so the admin can review the report clearly.
            </Text>

            <TextInput
              value={customReason}
              onChangeText={setCustomReason}
              placeholder="Type your report details..."
              placeholderTextColor={THEME.textMuted}
              style={styles.input}
              multiline
            />

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={() => {
                if (!customReason.trim()) {
                  Alert.alert("Missing details", "Please enter your report details.");
                  return;
                }
                submitReport(customReason.trim());
              }}
              disabled={submitting}
            >
              <Text style={styles.submitBtnText}>
                {submitting ? "Submitting..." : "Submit Report"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelModalBtn}
              onPress={() => {
                setShowCustomReasonModal(false);
                setShowReasonModal(true);
              }}
              disabled={submitting}
            >
              <Text style={styles.cancelModalBtnText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  content: { padding: 16, paddingTop: 14, paddingBottom: 32 },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.background,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: THEME.textMuted,
    fontWeight: "600",
  },

  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
    marginTop: 6,
  },
  pageBackButton: {
    marginRight: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  pageTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },

  infoCard: {
    backgroundColor: THEME.cardBackground,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: THEME.textDark,
    marginBottom: 10,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: "700",
    color: THEME.pink,
    marginBottom: 12,
  },
  infoHint: {
    marginBottom: 12,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.textMuted,
  },
  infoLabel: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 4,
  },
  infoSubValue: {
    fontSize: 14,
    color: THEME.textDark,
    fontWeight: "600",
    marginTop: 2,
  },

  optionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  optionButtonIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFE7F0",
    marginRight: 12,
  },
  optionButtonContent: {
    flex: 1,
  },
  optionButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.textDark,
  },
  optionButtonHint: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: THEME.textMuted,
  },

  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  modalHeaderButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  reasonScroll: {
    maxHeight: 260,
  },
  reasonScrollContent: {
    paddingBottom: 4,
  },
  modalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: THEME.textDark,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: THEME.textMuted,
    marginBottom: 14,
  },

  reasonBtn: {
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  reasonBtnText: {
    fontSize: 14,
    color: THEME.textDark,
    fontWeight: "600",
  },

  input: {
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 12,
    padding: 12,
    minHeight: 110,
    textAlignVertical: "top",
    fontSize: 14,
    color: THEME.textDark,
    backgroundColor: THEME.lightPink,
    marginBottom: 12,
  },

  submitBtn: {
    backgroundColor: THEME.pink,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  submitBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },

  cancelModalBtn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: THEME.cardBorder,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  cancelModalBtnText: {
    color: THEME.textDark,
    fontSize: 14,
    fontWeight: "700",
  },
});
