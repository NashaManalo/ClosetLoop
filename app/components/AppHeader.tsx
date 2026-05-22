import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";

const THEME = {
  background: "#FFF7F8",
  border: "#E9E9E9",
  buttonBackground: "#FFF0F6",
  buttonBorder: "#F9DDE2",
  text: "#2C2C2C",
  muted: "#6F6F6F",
};

const HEADER_BUTTON_SIZE = 42;

export function getMainScreenTopPadding(topInset: number, extra = 12) {
  return Math.max(topInset, 16) + extra;
}

type AppHeaderProps = {
  title: string;
  subtitle?: string;
  onBackPress?: () => void;
  rightSlot?: React.ReactNode;
  topInset?: number;
  backgroundColor?: string;
  borderColor?: string;
  titleColor?: string;
  subtitleColor?: string;
  containerStyle?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>;
  showBottomBorder?: boolean;
};

export default function AppHeader({
  title,
  subtitle,
  onBackPress,
  rightSlot,
  topInset = 0,
  backgroundColor = THEME.background,
  borderColor = THEME.border,
  titleColor = THEME.text,
  subtitleColor = THEME.muted,
  containerStyle,
  titleStyle,
  subtitleStyle,
  showBottomBorder = false,
}: AppHeaderProps) {
  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: topInset + 10,
          backgroundColor,
          borderBottomWidth: showBottomBorder ? 1 : 0,
          borderBottomColor: borderColor,
        },
        containerStyle,
      ]}
    >
      <View style={styles.content}>
        <View style={styles.leftSlot}>
          {onBackPress ? (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.backButton}
              onPress={onBackPress}
            >
              <Ionicons name="chevron-back" size={24} color={titleColor} />
            </TouchableOpacity>
          ) : (
            <View style={styles.placeholderButton} />
          )}
        </View>

        <View style={styles.centerSlot}>
          <Text
            numberOfLines={1}
            style={[styles.title, { color: titleColor }, titleStyle]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[styles.subtitle, { color: subtitleColor }, subtitleStyle]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.rightSlot}>
          {rightSlot ?? <View style={styles.placeholderButton} />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  content: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  leftSlot: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  rightSlot: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    minWidth: HEADER_BUTTON_SIZE,
  },
  centerSlot: {
    width: "100%",
    maxWidth: "70%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  backButton: {
    width: HEADER_BUTTON_SIZE,
    height: HEADER_BUTTON_SIZE,
    borderRadius: HEADER_BUTTON_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.buttonBackground,
    borderWidth: 1,
    borderColor: THEME.buttonBorder,
  },
  placeholderButton: {
    width: HEADER_BUTTON_SIZE,
    height: HEADER_BUTTON_SIZE,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
});
