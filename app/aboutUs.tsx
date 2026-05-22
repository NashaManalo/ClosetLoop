import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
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

export default function AboutUsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <AppHeader
        title="About Us"
        onBackPress={() => router.back()}
        backgroundColor={THEME.background}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="heart-outline" size={20} color={THEME.accent} />
          </View>
          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>ClosetLoop</Text>
            <Text style={styles.heroText}>
              ClosetLoop is a community clothing exchange app designed to make
              swapping and giving away wearable items easier, safer, and more
              organized for students and local users.
            </Text>
          </View>
        </View>

        <Text style={styles.heading}>What The App Is About</Text>

        <View style={styles.card}>
          <Text style={styles.subheading}>Purpose</Text>
          <Text style={styles.paragraph}>
            ClosetLoop helps people extend the life of clothing through swap and
            giveaway transactions instead of letting wearable items go to waste.
            The goal is to support practical reuse, reduce textile waste, and
            encourage a more thoughtful fashion culture.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>What Users Can Do</Text>
          <Text style={styles.paragraph}>
            Users can post clothing items, request swaps or giveaways, arrange
            meet-ups or delivery, submit proof during transactions, and rate
            each other after completion. The app is built to guide users through
            each transaction stage with clearer records and safety reminders.
          </Text>
        </View>

        <Text style={styles.heading}>Project Information</Text>

        <View style={styles.card}>
          <Text style={styles.subheading}>Capstone Project</Text>
          <Text style={styles.paragraph}>
            This app was developed as a capstone project focused on sustainable
            fashion, community exchange, and more mindful clothing use.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subheading}>Developers</Text>
          <View style={styles.personRow}>
            <Ionicons name="person-outline" size={18} color={THEME.accent} />
            <Text style={styles.personText}>Nasha R. Manalo</Text>
          </View>
          <View style={styles.personRow}>
            <Ionicons name="person-outline" size={18} color={THEME.accent} />
            <Text style={styles.personText}>Thea Anne Mae E. Mallare</Text>
          </View>
          <View style={styles.personRow}>
            <Ionicons name="person-outline" size={18} color={THEME.accent} />
            <Text style={styles.personText}>Kaye Adriele S. Villanueva</Text>
          </View>
        </View>

        <View style={styles.noticeCard}>
          <Ionicons name="ribbon-outline" size={18} color={THEME.accent} />
          <Text style={styles.noticeText}>
            Thank you for using ClosetLoop and supporting a project built with creativity,
            research, and care for the community.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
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
  heroTitle: { fontSize: 16, fontWeight: "800", color: THEME.text, marginBottom: 4 },
  heroText: { fontSize: 12.5, color: THEME.muted, lineHeight: 18 },
  heading: { fontSize: 20, fontWeight: "800", color: THEME.text },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    padding: 14,
    marginTop: 12,
  },
  subheading: { fontSize: 15, fontWeight: "700", color: THEME.text, marginBottom: 8 },
  paragraph: { fontSize: 14, color: THEME.muted, lineHeight: 20 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  personText: {
    fontSize: 14,
    color: THEME.text,
    fontWeight: "700",
  },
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
