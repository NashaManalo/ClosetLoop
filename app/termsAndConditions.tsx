import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";

const THEME = {
  accent: "#de638a",
  background: "#fff",
  card: "#fff0f6",
  border: "#f3d9f3",
  text: "#333",
  muted: "#6b7280",
};

export default function TermsAndConditions() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <AppHeader
        title="Terms & Conditions"
        onBackPress={() => router.back()}
        backgroundColor={THEME.background}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="document-text-outline" size={20} color={THEME.accent} />
          </View>
          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>Simple rules for safer use</Text>
            <Text style={styles.heroText}>
              This page keeps the same meaning as the signup agreement, but presents
              it in a clearer full-page format for easier reading.
            </Text>
          </View>
        </View>

        <Text style={styles.heading}>ClosetLoop Terms & Conditions</Text>
        <Text style={styles.paragraph}>
          This page matches the signup agreement but gives it a cleaner full-page
          layout. The main idea stays the same: use ClosetLoop responsibly,
          communicate respectfully, and arrange swaps or giveaways carefully.
        </Text>

        <View style={styles.card}>
          <Text style={styles.subheading}>Account and Information</Text>
          <Text style={styles.paragraph}>
            By creating and using an account, you agree to provide true,
            accurate, and complete information and to keep your login details
            secure and confidential.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Responsible Use</Text>
          <Text style={styles.paragraph}>
            Communicate respectfully with other users. Use the platform only for
            lawful swaps, giveaways, DIY sharing, and community participation.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Transactions, Meet-ups, and Exchanges</Text>
          <Text style={styles.paragraph}>
            ClosetLoop is a platform that connects users. We do not handle
            payment, delivery protection, or item verification. All meet-ups,
            exchanges, and arrangements between users are done at your own risk.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Safety and Reporting</Text>
          <Text style={styles.paragraph}>
            Meet in safe public places, inspect items carefully, and report
            suspicious behavior, scams, or harmful content through the app so it
            can be reviewed.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Privacy and Data</Text>
          <Text style={styles.paragraph}>
            Your profile, listings, likes, saves, and transaction activity may
            be stored to support app features. You can manage profile details,
            notification settings, and account actions inside Settings.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Updates to These Terms</Text>
          <Text style={styles.paragraph}>
            These terms may be updated as features improve. The app should keep
            this page aligned with the signup agreement so users see consistent
            rules in both places.
          </Text>
        </View>

        <View style={styles.noticeCard}>
          <Ionicons name="information-circle-outline" size={18} color={THEME.accent} />
          <Text style={styles.noticeText}>
            If a policy changes in the future, this page and the signup agreement
            should stay aligned so users always see one consistent set of rules.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  header: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.background,
  },
  headerLeft: { flexDirection: "row", alignItems: "center" },
  headerTitle: {
    marginLeft: 4,
    fontSize: 16,
    fontWeight: "700",
    color: THEME.text,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 32,
    backgroundColor: THEME.background,
  },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fff7fb",
    padding: 14,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  heroIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fde7f0",
  },
  heroTextWrap: { flex: 1 },
  heroTitle: { fontSize: 14, fontWeight: "800", color: THEME.text, marginBottom: 4 },
  heroText: { fontSize: 12.5, color: THEME.muted, lineHeight: 18 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    padding: 14,
    marginTop: 12,
  },
  heading: { fontSize: 20, fontWeight: "800", color: THEME.text },
  subheading: { fontSize: 15, fontWeight: "700", color: THEME.text, marginBottom: 8 },
  paragraph: { fontSize: 14, color: THEME.muted, lineHeight: 20, marginTop: 10 },
  noticeCard: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fffafc",
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.muted,
    lineHeight: 18,
  },
});
