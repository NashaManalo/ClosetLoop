import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";

import {
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth } from "../src/firebase/firebaseConfig";

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  const [showResend, setShowResend] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // ✅ NEW: track failed attempts
  const [failedAttempts, setFailedAttempts] = useState(0);

  /* ---------------- SHOW MESSAGE ---------------- */
  const showToast = (msg: string, type: "success" | "error") => {
    setMessage(msg);
    setMessageType(type);

    if (type === "success") {
      setShowSuccessModal(true);

      setTimeout(() => {
        setShowSuccessModal(false);
        setMessage("");
      }, 1500);
    } else {
      setTimeout(() => setMessage(""), 3000);
    }
  };

  /* ---------------- LOGIN ---------------- */
  const handleLogin = async () => {
    Keyboard.dismiss();

    if (!email || !password) {
      showToast("Please enter email and password.", "error");
      return;
    }

    setLoading(true);

    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      const user = userCredential.user;

      // ✅ RESET attempts on success
      setFailedAttempts(0);

      if (!user.emailVerified) {
        await signOut(auth);
        setShowResend(true);
        showToast("Please verify your email first.", "error");
        return;
      }

      showToast("Login successful!", "success");

      setTimeout(() => {
        router.replace("/home");
      }, 1600);

    } catch (e: any) {
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);

      if (newAttempts >= 3) {
        showToast(
          "Too many failed attempts.\nPlease use 'Forgot Password'.",
          "error"
        );
      } else {
        showToast("Incorrect email or password.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  /* ---------------- FORGOT PASSWORD ---------------- */
  const handleForgotPassword = async () => {
    Keyboard.dismiss();

    if (!email) {
      showToast("Enter your email first.", "error");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email.trim());
      showToast("Reset link sent! Check your email.", "success");
    } catch (e: any) {
      showToast(e.message || "Failed to send reset link.", "error");
    }
  };

  /* ---------------- RESEND EMAIL ---------------- */
  const handleResendVerification = async () => {
    Keyboard.dismiss();

    if (!email || !password) {
      showToast("Enter email and password first.", "error");
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      await sendEmailVerification(userCredential.user);
      await signOut(auth);

      showToast("Verification email sent again!", "success");
    } catch (e: any) {
      showToast(e.message || "Failed to resend email.", "error");
    }
  };

  return (
    <>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
          {/* ERROR MESSAGE */}
          {message !== "" && messageType === "error" && (
            <View style={styles.errorToast}>
              <Text style={styles.errorText}>{message}</Text>
            </View>
          )}

          <Text style={styles.title}>Login</Text>

          {/* EMAIL */}
          <View style={styles.inputBox}>
            <Ionicons name="mail" size={20} color="#db2777" />
            <TextInput
              placeholder="Email"
              placeholderTextColor="#9d5c76"
              value={email}
              onChangeText={setEmail}
              style={styles.input}
              keyboardType="email-address"
              autoCapitalize="none"
              returnKeyType="next"
              cursorColor="#db2777"
              selectionColor="#f9a8d4"
            />
          </View>

          {/* PASSWORD */}
          <View style={styles.inputBox}>
            <Ionicons name="lock-closed" size={20} color="#db2777" />
            <TextInput
              placeholder="Password"
              placeholderTextColor="#9d5c76"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
              cursorColor="#db2777"
              selectionColor="#f9a8d4"
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <Ionicons
                name={showPassword ? "eye" : "eye-off"}
                size={22}
                color="#db2777"
              />
            </TouchableOpacity>
          </View>

          {/* FORGOT PASSWORD */}
          <TouchableOpacity onPress={handleForgotPassword}>
            <Text style={styles.linkRight}>Forgot Password?</Text>
          </TouchableOpacity>

          {/* RESEND EMAIL */}
          {showResend && (
            <TouchableOpacity onPress={handleResendVerification}>
              <Text style={styles.resend}>Resend verification email</Text>
            </TouchableOpacity>
          )}

          {/* LOGIN BUTTON */}
          <TouchableOpacity
            style={styles.loginBtn}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.loginText}>Login</Text>
            )}
          </TouchableOpacity>

          {/* SIGNUP */}
          <TouchableOpacity onPress={() => router.push("/signup")}>
            <Text style={styles.signup}>
              Don’t have an account?{" "}
              <Text style={{ color: "#db2777", fontWeight: "700" }}>
                Sign Up
              </Text>
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableWithoutFeedback>

      {/* SUCCESS MODAL */}
      <Modal visible={showSuccessModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <BlurView intensity={35} tint="light" style={StyleSheet.absoluteFill} />
          <View style={styles.overlay} />

          <View style={styles.card}>
            <Ionicons name="checkmark-circle" size={60} color="#db2777" />
            <Text style={styles.successTitle}>Login Successful</Text>
            <Text style={styles.successMsg}>
              Welcome back!
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

/* ---------------- STYLES ---------------- */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 25,
    backgroundColor: "#fff",
  },

  title: {
    fontSize: 28,
    fontWeight: "800",
    textAlign: "center",
    color: "#db2777",
    marginBottom: 25,
  },

  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff0f6",
    borderWidth: 1,
    borderColor: "#fbcfe8",
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },

  input: {
    flex: 1,
    marginLeft: 8,
    color: "#333",
    fontSize: 15,
  },

  linkRight: {
    textAlign: "right",
    color: "#db2777",
    marginBottom: 10,
  },

  resend: {
    textAlign: "center",
    color: "#be185d",
    fontWeight: "600",
    marginBottom: 10,
  },

  loginBtn: {
    backgroundColor: "#db2777",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
  },

  loginText: {
    color: "#fff",
    fontWeight: "700",
  },

  signup: {
    marginTop: 15,
    textAlign: "center",
  },

  errorToast: {
    position: "absolute",
    top: 60,
    left: 20,
    right: 20,
    backgroundColor: "#ef4444",
    padding: 12,
    borderRadius: 10,
  },

  errorText: {
    color: "#fff",
    textAlign: "center",
  },

  modalContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.15)",
  },

  card: {
    width: "80%",
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 20,
    padding: 25,
    alignItems: "center",
    elevation: 10,
  },

  successTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginTop: 10,
    color: "#be185d",
  },

  successMsg: {
    marginTop: 6,
    color: "#6b7280",
    textAlign: "center",
  },
});
