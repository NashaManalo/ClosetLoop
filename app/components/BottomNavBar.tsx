import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const THEME = {
  pink: "#D95C74",
  background: "#FFF7F8",
  cardBorder: "#E9E9E9",
  textDark: "#2C2C2C",
  inactiveIcon: "#BDBDBD",
};

interface BottomNavBarProps {
  activeTab?: "home" | "diy" | "add" | "notifications" | "profile" | null;
  homeRoute?: string;
  diyRoute?: string;
  addRoute?: string;
  notificationsRoute?: string;
  profileRoute?: string;
  absolute?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function BottomNavBar({
  activeTab = null,
  homeRoute = "/home",
  diyRoute = "/diy",
  addRoute = "/addPost",
  notificationsRoute = "/notifications",
  profileRoute = "/profile/",
  absolute = false,
  style,
}: BottomNavBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = getAuth().currentUser;

  const getIconColor = (
    tab: NonNullable<BottomNavBarProps["activeTab"]>
  ) => (activeTab === tab ? THEME.pink : THEME.inactiveIcon);

  const getLabelColor = (
    tab: NonNullable<BottomNavBarProps["activeTab"]>
  ) => (activeTab === tab ? THEME.pink : THEME.textDark);

  return (
    <View
      style={[
        styles.navBar,
        absolute && styles.navBarAbsolute,
        {
          paddingBottom: Math.max(insets.bottom, 10),
          height: 70 + Math.max(insets.bottom, 10),
        },
        style,
      ]}
    >
      <TouchableOpacity
        style={styles.navItem}
        onPress={() => router.push(homeRoute as any)}
      >
        <Ionicons
          name="home"
          size={28}
          color={getIconColor("home")}
        />
        <Text
          style={[
            styles.navText,
            { color: getLabelColor("home") },
          ]}
        >
          Home
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.navItem}
        onPress={() => router.push(diyRoute as any)}
      >
        <Ionicons
          name="construct"
          size={28}
          color={getIconColor("diy")}
        />
        <Text
          style={[
            styles.navText,
            { color: getLabelColor("diy") },
          ]}
        >
          DIY
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.navItem}
        onPress={() => router.push(addRoute as any)}
      >
        <Ionicons
          name="add-circle"
          size={28}
          color={getIconColor("add")}
        />
        <Text
          style={[
            styles.navText,
            { color: getLabelColor("add") },
          ]}
        >
          Add
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.navItem}
        onPress={() => router.push(notificationsRoute as any)}
      >
        <Ionicons
          name="notifications"
          size={28}
          color={getIconColor("notifications")}
        />
        <Text
          style={[
            styles.navText,
            { color: getLabelColor("notifications") },
          ]}
        >
          Notifications
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.navItem}
        onPress={() => user && router.push(profileRoute as any)}
      >
        <Ionicons
          name="person"
          size={28}
          color={getIconColor("profile")}
        />
        <Text
          style={[
            styles.navText,
            { color: getLabelColor("profile") },
          ]}
        >
          Profile
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderColor: THEME.cardBorder,
    backgroundColor: THEME.background,
    paddingHorizontal: 10,
  },
  navBarAbsolute: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },

  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  navText: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "600",
  },
});
