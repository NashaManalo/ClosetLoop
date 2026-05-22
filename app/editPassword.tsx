// app/editPassword.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { EmailAuthProvider, getAuth, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";

export default function EditPassword() {
  const auth = getAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleChangePassword() {
    if (!currentPassword || !newPassword) {
      Alert.alert("Missing fields", "Please fill in all fields.");
      return;
    }

    setLoading(true);

    try {
      const user = auth.currentUser;
      if (!user || !user.email) return;

      // Step 1: re-authenticate user
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword
      );

      await reauthenticateWithCredential(user, credential);

      // Step 2: update to new password
      await updatePassword(user, newPassword);

      Alert.alert("Success", "Your password has been updated.");
      router.back();
    } catch (err: any) {
      if (err.code === "auth/wrong-password") {
        Alert.alert("Incorrect password", "Your current password is wrong.");
      } else {
        Alert.alert("Error", err.message || "Failed to update password.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>

      <AppHeader
        title="Change Password"
        onBackPress={() => router.back()}
        topInset={insets.top}
        backgroundColor="#fff0f6"
        borderColor="#f3d9f3"
        containerStyle={styles.headerShell}
        showBottomBorder
      />

      {/* Current Password */}
      <Text style={styles.label}>Current Password</Text>
      <TextInput
        secureTextEntry
        style={styles.input}
        placeholder="Enter current password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />

      {/* New Password */}
      <Text style={styles.label}>New Password</Text>
      <TextInput
        secureTextEntry
        style={styles.input}
        placeholder="Enter new password"
        value={newPassword}
        onChangeText={setNewPassword}
      />

      {/* Save Button */}
      <TouchableOpacity
        style={[styles.saveBtn, loading && { opacity: 0.6 }]}
        onPress={handleChangePassword}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveBtnText}>Update Password</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

/* ------------------------- STYLES ------------------------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff0f6",
    padding: 20,
  },
  headerShell: {
    marginHorizontal: -20,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 40,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginLeft: 12,
  },
  label: {
    marginTop: 20,
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  input: {
    marginTop: 6,
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#f3d9f3",
  },
  saveBtn: {
    marginTop: 30,
    backgroundColor: "#de638a",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  saveBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
});
