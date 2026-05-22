import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth, db } from "../src/firebase/firebaseConfig";

const PRIMARY = "#de638a";

type UserStatusDoc = {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  username?: string;
  email?: string;
  accountStatus?: string;
  banReason?: string;
  bannedReason?: string;
  restrictionReason?: string;
  banDetails?: string;
  bannedDetails?: string;
  restrictionDetails?: string;
  banMessage?: string;
  bannedMessage?: string;
  restrictionMessage?: string;
};

export default function Banned() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("Current User");
  const [email, setEmail] = useState(
    auth.currentUser?.email || "No email available"
  );
  const [banReason, setBanReason] = useState(
    "Repeated verified violations of community guidelines."
  );
  const [banDetails, setBanDetails] = useState(
    "Your account has been permanently restricted due to repeated verified violations of ClosetLoop community guidelines."
  );
  const [banMessage, setBanMessage] = useState(
    "This restriction is final. You can log out and contact support through the official admin channel if you need clarification."
  );

  useEffect(() => {
    const loadBanDetails = async () => {
      try {
        const user = auth.currentUser;
        if (!user) {
          setLoading(false);
          return;
        }

        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (userSnap.exists()) {
          const data = userSnap.data() as UserStatusDoc;
          const resolvedName =
            data.displayName ||
            [data.firstName, data.lastName].filter(Boolean).join(" ").trim() ||
            data.username ||
            "Current User";

          const reason =
            data.banReason ||
            data.bannedReason ||
            data.restrictionReason ||
            "";
          const details =
            data.banDetails ||
            data.bannedDetails ||
            data.restrictionDetails ||
            "";
          const message =
            data.banMessage ||
            data.bannedMessage ||
            data.restrictionMessage ||
            "";

          setDisplayName(resolvedName);
          setEmail(data.email || user.email || "No email available");

          if (reason.trim()) {
            setBanReason(reason.trim());
          }

          if (details.trim()) {
            setBanDetails(details.trim());
          }

          if (message.trim()) {
            setBanMessage(message.trim());
          }
        }
      } catch (error) {
        console.log("Fetch ban details error:", error);
      } finally {
        setLoading(false);
      }
    };

    loadBanDetails();
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      return;
    }

    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (!snap.exists()) {
        router.replace("/home" as Href);
        return;
      }

      const data = snap.data() as UserStatusDoc;
      const normalizedStatus = (data.accountStatus || "").trim().toLowerCase();
      const isPermanentBan =
        normalizedStatus === "banned" ||
        normalizedStatus === "permanently banned" ||
        normalizedStatus === "permanent ban" ||
        normalizedStatus === "permanently_banned" ||
        normalizedStatus === "permanent_ban" ||
        normalizedStatus === "permanently restricted";

      if (!isPermanentBan) {
        router.replace("/home" as Href);
      }
    });

    return unsubscribe;
  }, [router]);

  const handleBackToLogin = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.log("Logout error:", error);
    } finally {
      router.replace("/login" as Href);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.topBar} />

          <View style={styles.iconWrap}>
            <Text style={styles.iconText}>!</Text>
          </View>

          <Text style={styles.eyebrow}>ClosetLoop Account Status</Text>

          <Text style={styles.title}>Account Banned</Text>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={PRIMARY} />
              <Text style={styles.loadingText}>Loading account status...</Text>
            </View>
          ) : (
            <>
              <View style={styles.infoBoxGray}>
                <Text style={styles.infoLabel}>User</Text>
                <Text style={styles.infoValue}>{displayName}</Text>
                <Text style={styles.infoSubValue}>{email}</Text>
              </View>

              <Text style={styles.subtitle}>{banDetails}</Text>

              <View style={styles.infoBoxPink}>
                <Text style={styles.infoLabel}>Reason</Text>
                <Text style={styles.infoValue}>{banReason}</Text>
              </View>

              <View style={styles.infoBoxGray}>
                <Text style={styles.infoLabel}>Status</Text>
                <Text style={styles.infoValue}>Permanently Restricted</Text>
              </View>

              <View style={styles.noteBox}>
                <Text style={styles.noteText}>{banMessage}</Text>
              </View>
            </>
          )}

          <Pressable style={styles.primaryButton} onPress={handleBackToLogin}>
            <Text style={styles.primaryButtonText}>Log Out</Text>
          </Pressable>
        </View>
      </ScrollView>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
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
  infoSubValue: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: "#6b7280",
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
  primaryButton: {
    marginTop: 22,
    backgroundColor: "#111827",
    minHeight: 46,
    borderRadius: 999,
    width: "100%",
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
