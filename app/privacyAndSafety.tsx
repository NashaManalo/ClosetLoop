import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";

const THEME = {
  accent: "#de638a",
  background: "#fff",
  card: "#fff0f6",
  border: "#f3d9f3",
  text: "#333",
  muted: "#6b7280",
};

export default function PrivacyAndSafety() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const save = () => {
    Alert.alert(
      "Saved",
      "Your privacy preferences are stored locally. Account-wide controls will sync in a future update."
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title="Privacy & Safety"
        onBackPress={() => router.back()}
        topInset={insets.top}
        backgroundColor={THEME.background}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="shield-checkmark-outline" size={20} color={THEME.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Safety comes first</Text>
            <Text style={styles.heroText}>
              Review these reminders and privacy notes before meeting other users or
              sharing personal details.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Guides & Tips</Text>
        <View style={styles.card}>
          <View style={styles.rowAligned}>
            <Ionicons name="chatbubbles-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              Keep chats respectful. Share meet-up details only with trusted users.
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.rowAligned}>
            <Ionicons name="shield-checkmark-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              Meet in bright, public places. Bring a friend when possible.
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.rowAligned}>
            <Ionicons name="flag-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              Report suspicious behavior to support so we can investigate.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Data & Permissions</Text>
        <View style={styles.card}>
          <View style={styles.rowAligned}>
            <Ionicons name="person-circle-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              Your profile shows name, username, and items you list. Toggle privacy to reduce visibility.
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.rowAligned}>
            <Ionicons name="lock-closed-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              Location is stored for matching and can be hidden from others by enabling Hide location.
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.rowAligned}>
            <Ionicons name="trash-outline" size={20} color={THEME.text} />
            <Text style={styles.bodyText}>
              You can delete your account anytime from Account Settings to remove your data.
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={save}>
          <Text style={styles.saveText}>Save preferences</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background, paddingTop: 0 },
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
  heroCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fff7fb",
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
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 32,
    backgroundColor: THEME.background,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: THEME.muted,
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
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLeft: { flexDirection: "row", alignItems: "center", columnGap: 8 },
  rowText: { fontSize: 14, color: THEME.text },
  rowAligned: {
    flexDirection: "row",
    alignItems: "flex-start",
    columnGap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  bodyText: { flex: 1, fontSize: 14, color: THEME.text, lineHeight: 20 },
  divider: { height: 1, backgroundColor: THEME.border, marginHorizontal: 12 },
  footerNote: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 6,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  footerText: { fontSize: 12, color: THEME.muted, flex: 1 },
  saveButton: {
    backgroundColor: THEME.accent,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
