// app/_layout.tsx
import { useColorScheme } from "../hooks/use-color-scheme";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import type { Href } from "expo-router";
import { Stack, usePathname, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { auth, db } from "../src/firebase/firebaseConfig";
import {
  resolveAccountAccessDecision,
  type UserAccountStatusData,
} from "../src/utils/accountAccess";

export const unstable_settings = {
  anchor: "(tabs)/index",
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const pathname = usePathname();

  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let unsubscribeUserDoc: (() => void) | undefined;
    let isCancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
        unsubscribeUserDoc = undefined;
      }

      try {
        if (!user) {
          setChecking(false);
          return;
        }

        const userRef = doc(db, "users", user.uid);

        unsubscribeUserDoc = onSnapshot(
          userRef,
          (snap) => {
            const data = snap.exists() ? (snap.data() as UserAccountStatusData) : {};

            void (async () => {
              try {
                const decision = await resolveAccountAccessDecision({
                  db,
                  uid: user.uid,
                  userData: data,
                });

                if (isCancelled) {
                  return;
                }

                if (decision.blockType === "banned") {
                  if (pathname !== "/banned") {
                    router.replace("/banned" as Href);
                  }
                  setChecking(false);
                  return;
                }

                if (decision.blockType === "suspended") {
                  if (pathname !== "/suspended") {
                    router.replace("/suspended" as Href);
                  }
                  setChecking(false);
                  return;
                }

                if (pathname === "/banned" || pathname === "/suspended") {
                  router.replace("/home" as Href);
                }

                setChecking(false);
              } catch (error) {
                console.log("Status verification error:", error);
                if (!isCancelled) {
                  setChecking(false);
                }
              }
            })();
          },
          (error) => {
            console.log("Status check error:", error);
            setChecking(false);
          }
        );
      } catch (error) {
        console.log("Status check error:", error);
        setChecking(false);
      }
    });

    return () => {
      isCancelled = true;
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
      }
      unsubscribeAuth();
    };
  }, [pathname, router]);

  if (checking) return null;

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)/index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="addPost" />
        <Stack.Screen name="banned" />
        <Stack.Screen name="suspended" />
        <Stack.Screen name="modal" options={{ presentation: "modal" }} />
      </Stack>

      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
