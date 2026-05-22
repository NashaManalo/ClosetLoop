import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import { auth, db } from "../src/firebase/firebaseConfig";

const THEME = {
  accent: "#de638a",
  background: "#fff",
  card: "#fff0f6",
  border: "#f3d9f3",
  text: "#333",
  muted: "#6b7280",
};

export default function EditMessengerLink() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const uid = auth.currentUser?.uid;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [messengerUsername, setMessengerUsername] = useState("");
  const [messengerLink, setMessengerLink] = useState("");

  useEffect(() => {
    const load = async () => {
      if (!uid) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          const data = snap.data() as any;
          setMessengerUsername(data.messengerUsername || "");
          setMessengerLink(data.messengerLink || "");
        }
      } catch (e) {
        console.error("Messenger load error", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [uid]);

  const save = async () => {
    if (!uid) {
      return Alert.alert("Not signed in", "Please log in again to continue.");
    }
    if (!messengerUsername.trim()) {
      return Alert.alert("Required", "Messenger username cannot be empty.");
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", uid), {
        messengerUsername: messengerUsername.trim(),
        messengerLink: messengerLink.trim(),
      });
      Alert.alert("Saved", "Messenger details updated.");
      router.back();
    } catch (e) {
      console.error("Save messenger error", e);
      Alert.alert("Error", "Could not update Messenger details.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#007bff" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <AppHeader
        title="Messenger Settings"
        onBackPress={() => router.back()}
        topInset={insets.top}
        backgroundColor={THEME.background}
        borderColor={THEME.border}
        showBottomBorder
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>Messenger Username</Text>
        <TextInput
          value={messengerUsername}
          onChangeText={setMessengerUsername}
          style={styles.input}
          placeholder="@username"
          autoCapitalize="none"
        />

        <Text style={styles.label}>Messenger Link</Text>
        <TextInput
          value={messengerLink}
          onChangeText={setMessengerLink}
          style={styles.input}
          placeholder="https://m.me/yourname"
          autoCapitalize="none"
        />

        <TouchableOpacity
          style={[styles.saveButton, saving && { opacity: 0.7 }]}
          onPress={save}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>Save changes</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background, paddingTop: 0 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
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
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: THEME.text,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
    backgroundColor: THEME.card,
  },
  saveButton: {
    backgroundColor: THEME.accent,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
