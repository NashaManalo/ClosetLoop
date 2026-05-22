// app/profile/accountSettings.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { deleteUser } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import { logoutAndRedirect } from "../src/auth/logout";
import { auth, db } from "../src/firebase/firebaseConfig";

const THEME = {
  accent: "#de638a",
  background: "#fff",
  card: "#fff0f6",
  border: "#f3d9f3",
  text: "#333",
  muted: "#6b7280",
};

type UserProfile = {
  username?: string;
  firstName?: string;
  lastName?: string;
  photoURL?: string;
  email?: string;
};

// 🔹 CHANGE THIS to your actual login / landing screen
// I’m matching your other logout (Profile) which uses "/home"
const LOGIN_ROUTE = "/login";

export default function AccountSettingsScreen() {
  const router = useRouter();
  const user = auth.currentUser;
  const uid = user?.uid || null;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [themeChoice, setThemeChoice] = useState<"white" | "pink">("pink");
  const [monthlyLimit, setMonthlyLimit] = useState(2);
  const accentColor = THEME.accent;
  const cardTint = THEME.card;
  const borderTint = THEME.border;

  useEffect(() => {
    const loadProfile = async () => {
      if (!uid) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          const data = snap.data() as any;
          setProfile({
            username: data.username,
            firstName: data.firstName,
            lastName: data.lastName,
            photoURL: data.photoURL,
            email: data.email,
          });
        }
      } catch (e) {
        console.error("AccountSettings load error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [uid]);

  // 🔹 Log out → confirm → signOut → go to LOGIN_ROUTE (no back)
  const handleLogout = () => {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          try {
            await logoutAndRedirect(router);
          } catch (e) {
            console.error("Logout error:", e);
            Alert.alert("Error", "Failed to log out. Please try again.");
          }
        },
      },
    ]);
  };

  const handleDeleteAccount = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    try {
      // Optional: delete user doc etc.
      // await deleteDoc(doc(db, "users", currentUser.uid));

      await deleteUser(currentUser);
      Alert.alert("Account deleted", "Your account has been deleted.");
      router.replace(LOGIN_ROUTE);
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
    Alert.alert(
      "Delete account",
      "Are you sure you want to delete this account?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: handleDeleteAccount,
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#007bff" />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: THEME.background }]}>
      <AppHeader
        title="Account Settings"
        onBackPress={() => router.back()}
        backgroundColor={THEME.card}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="settings-outline" size={20} color={THEME.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Manage your account</Text>
            <Text style={styles.heroText}>
              Update your profile, review privacy options, and handle account actions
              from one place.
            </Text>
          </View>
        </View>

        {/* Profile summary */}
        <View style={styles.profileCard}>
          {profile?.photoURL ? (
            <Image source={{ uri: profile.photoURL }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="person" size={30} color="#777" />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>
              {profile?.firstName || profile?.lastName
                ? `${profile?.firstName || ""} ${profile?.lastName || ""}`
                : "User"}
            </Text>
            <Text style={styles.profileUsername}>
              @{profile?.username || "username"}
            </Text>
            <Text style={styles.profileEmail}>
              {profile?.email || user?.email || "No email"}
            </Text>
          </View>
        </View>

        {/* Account section */}
        <Text style={styles.sectionLabel}>Account</Text>
        <View style={[styles.card, { backgroundColor: cardTint, borderColor: borderTint }]}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/profile/editProfile")}
          >
            <View style={styles.rowLeft}>
              <Ionicons
                name="person-circle-outline"
                size={22}
                color="#111827"
              />
              <Text style={styles.rowText}>Edit profile</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/editMessengerLink")}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="chatbox-ellipses-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>Edit Messenger username</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/editMessengerLink")}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="share-social-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>Edit Messenger link</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/editPassword")}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="lock-closed-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>Edit password</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>
        </View>

        <View style={styles.helperCard}>
          <Ionicons name="information-circle-outline" size={18} color={accentColor} />
          <Text style={styles.helperText}>
            Keep your profile, Messenger details, and password updated so other users
            can coordinate with you more smoothly during swaps and meetups.
          </Text>
        </View>

        {/* Security / privacy */}
        <Text style={styles.sectionLabel}>Security & Privacy</Text>
        <View style={[styles.card, { backgroundColor: cardTint, borderColor: borderTint }]}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/privacyAndSafety")}
          >
            <View style={styles.rowLeft}>
              <Ionicons
                name="shield-checkmark-outline"
                size={22}
                color="#111827"
              />
              <Text style={styles.rowText}>Privacy & safety</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/termsAndConditions")}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="document-text-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>Terms & Conditions</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push("/aboutUs")}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="people-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>About Us</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

        </View>

        {/* Preferences */}
        <Text style={styles.sectionLabel}>Preferences</Text>
        <View style={[styles.card, { backgroundColor: cardTint, borderColor: borderTint }]}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons
                name={themeChoice === "pink" ? "color-filter" : "sunny-outline"}
                size={22}
                color={accentColor}
              />
              <Text style={[styles.rowText, { color: "#111827" }]}>
                Change theme (White / Pink)
              </Text>
            </View>
            <View style={styles.themeToggle}>
              <TouchableOpacity
                style={[
                  styles.themeChip,
                  themeChoice === "white" && { backgroundColor: accentColor },
                ]}
                onPress={() => setThemeChoice("white")}
              >
                <Text
                  style={[
                    styles.themeChipText,
                    themeChoice === "white" && { color: "#fff" },
                  ]}
                >
                  White
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.themeChip,
                  themeChoice === "pink" && { backgroundColor: accentColor },
                ]}
                onPress={() => setThemeChoice("pink")}
              >
                <Text
                  style={[
                    styles.themeChipText,
                    themeChoice === "pink" && { color: "#fff" },
                  ]}
                >
                  Pink
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="calendar-outline" size={22} color="#111827" />
              <Text style={styles.rowText}>Limit every month</Text>
            </View>
            <View style={styles.limitControl}>
              <TouchableOpacity
                style={styles.limitButton}
                onPress={() => setMonthlyLimit(Math.max(0, monthlyLimit - 1))}
              >
                <Ionicons name="remove" size={18} color="#111827" />
              </TouchableOpacity>
              <Text style={styles.limitValue}>{monthlyLimit}</Text>
              <TouchableOpacity
                style={styles.limitButton}
                onPress={() => setMonthlyLimit(monthlyLimit + 1)}
              >
                <Ionicons name="add" size={18} color="#111827" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Danger zone */}
        <Text style={[styles.sectionLabel, { color: "#b91c1c" }]}>
          Danger zone
        </Text>
        <View style={[styles.card, { backgroundColor: cardTint, borderColor: borderTint }]}>
          <View style={styles.dangerIntro}>
            <Ionicons name="warning-outline" size={18} color="#b91c1c" />
            <Text style={styles.dangerIntroText}>
              These actions affect your current session or account access. Review
              them carefully before continuing.
            </Text>
          </View>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.centeredDangerAction} onPress={handleLogout}>
            <View style={styles.centeredDangerContent}>
              <Ionicons name="log-out-outline" size={22} color="#b91c1c" />
              <Text style={styles.centeredDangerText}>Log out</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.centeredDangerAction}
            onPress={confirmDeleteAccount}
          >
            <View style={styles.centeredDangerContent}>
              <Ionicons name="trash-outline" size={22} color="#b91c1c" />
              <Text style={styles.centeredDangerText}>Delete account</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background, paddingTop: 0 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },

  header: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#fff7fb",
    borderWidth: 1,
    borderColor: THEME.border,
    marginBottom: 16,
  },
  heroIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fde7f0",
  },
  heroTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.text,
    marginBottom: 3,
  },
  heroText: {
    fontSize: 12.5,
    color: THEME.muted,
    lineHeight: 18,
  },
  headerTitle: {
    marginLeft: 4,
    fontSize: 16,
    fontWeight: "700",
    color: THEME.text,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 80,
  },

  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    marginBottom: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginRight: 10,
  },
  avatarPlaceholder: {
    backgroundColor: "#e5e7eb",
    justifyContent: "center",
    alignItems: "center",
  },
  profileName: { fontSize: 16, fontWeight: "700", color: THEME.text },
  profileUsername: { fontSize: 13, color: THEME.muted },
  profileEmail: { fontSize: 12, color: THEME.muted },

  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: THEME.accent,
    marginBottom: 6,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    marginBottom: 16,
    overflow: "hidden",
  },
  row: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 8,
  },
  centeredDangerAction: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  centeredDangerContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 8,
  },
  centeredDangerText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#b91c1c",
  },
  rowText: { fontSize: 14, color: THEME.text },
  divider: {
    height: 1,
    backgroundColor: "#e5e7eb",
    marginHorizontal: 12,
  },
  helperCard: {
    marginTop: -2,
    marginBottom: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fffafc",
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  helperText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.muted,
    lineHeight: 18,
  },
  dangerIntro: {
    flexDirection: "row",
    alignItems: "flex-start",
    columnGap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dangerIntroText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#991b1b",
  },

  themeToggle: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 8,
  },
  themeChip: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },
  themeChipText: {
    fontSize: 12,
    color: "#111827",
    fontWeight: "600",
  },
  limitControl: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 8,
  },
  limitButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
  },
  limitValue: {
    fontSize: 14,
    fontWeight: "700",
    width: 28,
    textAlign: "center",
  },
});
