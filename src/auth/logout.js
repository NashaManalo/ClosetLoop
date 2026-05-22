import { signOut } from "firebase/auth";
import { BackHandler, Platform } from "react-native";
import { auth } from "../firebase/firebaseConfig";

export async function logoutAndRedirect(router) {
  try {
    await signOut(auth);
    // replace so user can't navigate back
    router.replace("/login");

    // On Android, exit the app to ensure process ends and UI resets
    if (Platform.OS === "android") {
      setTimeout(() => BackHandler.exitApp(), 300);
    }
  } catch (e) {
    console.error("Logout error:", e);
    // Still attempt to navigate to login to avoid leaving user stuck
    try {
      router.replace("/login");
    } catch {}
  }
}