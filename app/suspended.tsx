// app/suspended.tsx
import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import {
  doc,
  onSnapshot,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { auth, db } from "../src/firebase/firebaseConfig";
import {
  resolveAccountAccessDecision,
  toMillis,
  type UserAccountStatusData,
} from "../src/utils/accountAccess";

type AlertData = {
  category?: string;
  details?: string;
  message?: string;
  suspendedUntil?: UserAccountStatusData["suspendedUntil"];
};

const PRIMARY = "#de638a";

export default function SuspendedScreen() {
  const router = useRouter();
  const user = auth.currentUser;

  const [alertData, setAlertData] = useState<AlertData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeLeftMs, setTimeLeftMs] = useState(0);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    let isCancelled = false;

    const unsubscribe = onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        const userData = snap.exists() ? (snap.data() as UserAccountStatusData) : null;

        void (async () => {
          try {
            const decision = await resolveAccountAccessDecision({
              db,
              uid: user.uid,
              userData,
            });

            if (isCancelled) {
              return;
            }

            if (decision.blockType !== "suspended") {
              setLoading(false);
              router.replace("/home" as Href);
              return;
            }

            setAlertData({
              category:
                userData?.suspensionReason ||
                userData?.restrictionReason ||
                "Verified community violation",
              details:
                userData?.details ||
                "Your account has been temporarily restricted after a verified admin action.",
              message:
                userData?.message ||
                "Please wait until your suspension period ends.",
              suspendedUntil: userData?.suspendedUntil || null,
            });
            setLoading(false);
          } catch (error) {
            console.log("Fetch suspension status error:", error);
            if (!isCancelled) {
              setLoading(false);
            }
          }
        })();
      },
      (error) => {
        console.log("Suspension status listener error:", error);
        setLoading(false);
      }
    );

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [router, user]);

  useEffect(() => {
    const suspendedUntilMs = toMillis(alertData?.suspendedUntil);

    if (!suspendedUntilMs) {
      setTimeLeftMs(0);
      return;
    }

    const updateTimeLeft = () => {
      setTimeLeftMs(Math.max(suspendedUntilMs - Date.now(), 0));
    };

    updateTimeLeft();

    const interval = setInterval(updateTimeLeft, 60 * 1000);
    return () => clearInterval(interval);
  }, [alertData]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace("/login" as Href);
    } catch (error) {
      console.log("Logout error:", error);
    }
  };

  const suspendedUntilMs = toMillis(alertData?.suspendedUntil);

  const suspendedUntilText = suspendedUntilMs
    ? new Date(suspendedUntilMs).toLocaleString()
    : "Not available";

  const timeLeftText = useMemo(() => {
    if (!suspendedUntilMs) return "Not available";
    if (timeLeftMs <= 0) return "Suspension period has ended";

    const totalHours = Math.ceil(timeLeftMs / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;

    if (days > 0 && hours > 0) {
      return `${days} day${days === 1 ? "" : "s"} ${hours} hour${
        hours === 1 ? "" : "s"
      } left`;
    }

    if (days > 0) {
      return `${days} day${days === 1 ? "" : "s"} left`;
    }

    const remainingHours = Math.max(hours, 1);
    return `${remainingHours} hour${remainingHours === 1 ? "" : "s"} left`;
  }, [suspendedUntilMs, timeLeftMs]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.topBar} />

          <View style={styles.iconWrap}>
            <Text style={styles.iconText}>!</Text>
          </View>

          <Text style={styles.eyebrow}>ClosetLoop Account Status</Text>
          <Text style={styles.title}>Account Suspended</Text>
          <Text style={styles.subtitle}>
            Your account is temporarily restricted after a verified admin action.
          </Text>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={PRIMARY} />
              <Text style={styles.loadingText}>Loading suspension details...</Text>
            </View>
          ) : (
            <>
              <View style={styles.infoBoxPink}>
                <Text style={styles.infoLabel}>Reason</Text>
                <Text style={styles.infoValue}>
                  {alertData?.category || "Community violation"}
                </Text>
              </View>

              <View style={styles.infoBoxGray}>
                <Text style={styles.infoLabel}>Status</Text>
                <Text style={styles.infoValue}>Temporarily Restricted</Text>
              </View>

              <View style={styles.infoBoxGray}>
                <Text style={styles.infoLabel}>Time Remaining</Text>
                <Text style={styles.infoValue}>{timeLeftText}</Text>
              </View>

              <View style={styles.infoBoxGray}>
                <Text style={styles.infoLabel}>Suspended Until</Text>
                <Text style={styles.infoValue}>{suspendedUntilText}</Text>
              </View>

              <View style={styles.noteBox}>
                <Text style={styles.noteText}>
                  {alertData?.details ||
                    "Your account has been flagged after admin review."}
                </Text>
                <Text style={styles.noteTextSecondary}>
                  {alertData?.message ||
                    "Please wait until your suspension period ends."}
                </Text>
              </View>
            </>
          )}

          <Pressable style={styles.primaryButton} onPress={handleLogout}>
            <Text style={styles.primaryButtonText}>Log Out</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f5f6fa",
  },
  container: {
    flex: 1,
    backgroundColor: "#f5f6fa",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#ffffff",
    borderRadius: 22,
    overflow: "hidden",
    padding: 22,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
    borderWidth: 1,
    borderColor: "#f2d9e3",
  },
  topBar: {
    height: 6,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    marginBottom: 20,
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  iconText: {
    color: "#ffffff",
    fontSize: 30,
    fontWeight: "800",
    lineHeight: 34,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    color: PRIMARY,
    marginBottom: 8,
  },
  title: {
    fontSize: 30,
    fontWeight: "800",
    color: "#111827",
    lineHeight: 34,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 22,
    color: "#4b5563",
  },
  loadingWrap: {
    marginTop: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: "#6b7280",
  },
  infoBoxPink: {
    marginTop: 18,
    backgroundColor: "#fff7fa",
    borderWidth: 1,
    borderColor: "#f4d4df",
    borderRadius: 16,
    padding: 14,
  },
  infoBoxGray: {
    marginTop: 12,
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 16,
    padding: 14,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#9ca3af",
    marginBottom: 6,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
    color: "#111827",
  },
  noteBox: {
    marginTop: 16,
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 16,
    padding: 14,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 19,
    color: "#6b7280",
  },
  noteTextSecondary: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 19,
    color: "#6b7280",
  },
  primaryButton: {
    marginTop: 22,
    backgroundColor: PRIMARY,
    minHeight: 46,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "700",
  },
});
