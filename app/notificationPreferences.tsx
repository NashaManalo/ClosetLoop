import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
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

const STORAGE_KEY = "closetloop_notification_preferences";

type PreferenceState = {
  itemUpdates: boolean;
  communityAlerts: boolean;
  eventReminders: boolean;
  meetupChanges: boolean;
  likesAndSaves: boolean;
  sound: boolean;
  vibration: boolean;
};

const DEFAULTS: PreferenceState = {
  itemUpdates: true,
  communityAlerts: true,
  eventReminders: true,
  meetupChanges: true,
  likesAndSaves: false,
  sound: true,
  vibration: true,
};

export default function NotificationPreferencesScreen() {
  const router = useRouter();
  const [prefs, setPrefs] = useState<PreferenceState>(DEFAULTS);

  useEffect(() => {
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        setPrefs({ ...DEFAULTS, ...parsed });
      } catch (error) {
        console.log("notificationPreferences load error:", error);
      }
    };

    load();
  }, []);

  const updatePref = async (key: keyof PreferenceState, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.log("notificationPreferences save error:", error);
    }
  };

  const save = () => {
    Alert.alert(
      "Saved",
      "Your notification preferences were updated on this device."
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <AppHeader
        title="Notification Preferences"
        onBackPress={() => router.back()}
        backgroundColor={THEME.background}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="notifications-outline" size={20} color={THEME.accent} />
          </View>
          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>Choose what reaches you</Text>
            <Text style={styles.heroText}>
              Keep important updates on, reduce extra alerts, and make notifications
              feel more manageable on this device.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Important Updates</Text>
        <View style={styles.card}>
          <PreferenceRow
            title="Item updates"
            description="Swap, giveaway, confirm, arrange meet up, receive, and completed updates."
            value={prefs.itemUpdates}
            onValueChange={(value) => updatePref("itemUpdates", value)}
          />
          <Divider />
          <PreferenceRow
            title="Community alerts"
            description="Admin decisions, safety notices, cancellations, and account-related alerts."
            value={prefs.communityAlerts}
            onValueChange={(value) => updatePref("communityAlerts", value)}
          />
          <Divider />
          <PreferenceRow
            title="Meetup changes"
            description="Schedule changes, meetup confirmations, and receive-stage reminders."
            value={prefs.meetupChanges}
            onValueChange={(value) => updatePref("meetupChanges", value)}
          />
        </View>

        <Text style={styles.sectionLabel}>Events & Social</Text>
        <View style={styles.card}>
          <PreferenceRow
            title="Event reminders"
            description="Joined events, reschedules, and same-day reminders."
            value={prefs.eventReminders}
            onValueChange={(value) => updatePref("eventReminders", value)}
          />
          <Divider />
          <PreferenceRow
            title="Likes and saves"
            description="Optional social notifications for likes on posts or DIY content."
            value={prefs.likesAndSaves}
            onValueChange={(value) => updatePref("likesAndSaves", value)}
          />
        </View>

        <Text style={styles.sectionLabel}>Device Behavior</Text>
        <View style={styles.card}>
          <PreferenceRow
            title="Sound"
            description="Play a sound for new notifications."
            value={prefs.sound}
            onValueChange={(value) => updatePref("sound", value)}
          />
          <Divider />
          <PreferenceRow
            title="Vibration"
            description="Vibrate when important updates arrive."
            value={prefs.vibration}
            onValueChange={(value) => updatePref("vibration", value)}
          />
        </View>

        <View style={styles.noteCard}>
          <Ionicons name="information-circle-outline" size={18} color={THEME.accent} />
          <Text style={styles.noteText}>
            Good additions for this page later: quiet hours, notification preview
            text, email alerts, and separate controls for swap vs giveaway updates.
          </Text>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={save}>
          <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
          <Text style={styles.saveText}>Save Preferences</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function PreferenceRow({
  title,
  description,
  value,
  onValueChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowTextWrap}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: "#e5e7eb", true: "#f8b4cf" }}
        thumbColor={value ? THEME.accent : "#fff"}
      />
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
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
    paddingBottom: 36,
    backgroundColor: THEME.background,
  },
  heroCard: {
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fff7fb",
    padding: 14,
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
  heroTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.text,
    marginBottom: 4,
  },
  heroText: {
    fontSize: 12.5,
    color: THEME.muted,
    lineHeight: 18,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: THEME.accent,
    marginBottom: 6,
  },
  card: {
    borderRadius: 14,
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
  },
  rowTextWrap: { flex: 1, paddingRight: 12 },
  rowTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: THEME.text,
  },
  rowDescription: {
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 18,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.border,
    marginHorizontal: 14,
  },
  noteCard: {
    marginBottom: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: "#fffafc",
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    color: THEME.muted,
    lineHeight: 18,
  },
  saveButton: {
    backgroundColor: THEME.accent,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
