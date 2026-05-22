// ============================================
// ITEM UPDATE CARD — THEME MATCHED TO HOME
// ============================================

import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

/* ─────────────────────────────
   THEME (MATCHES HOME + NOTIFICATIONS)
───────────────────────────── */
const THEME = {
  pink: "#de638a",
  lightPink: "#fff0f6",
  pinkLavender: "#f3d9f3",
  textDark: "#333",
};

/* ─────────────────────────────
   TYPES
───────────────────────────── */

export type ItemUpdateStatus =
  | "To Confirm"
  | "Arrange Meet Up"
  | "Receive"
  | "Return"
  | "Completed"
  | "Cancelled";

export type ItemUpdateTransactionType = "Swap" | "Give Away";

export type ItemUpdate = {
  id: string;
  transactionType: ItemUpdateTransactionType;
  status: ItemUpdateStatus;

  postId?: string;
  requestedPostId?: string;
  offeredPostId?: string;

  isIncoming?: boolean;
  requesterId?: string;
  ownerId?: string;

  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;

  createdAt?: any;
};

/* ─────────────────────────────
   PROPS
───────────────────────────── */

type ItemUpdateCardProps = {
  item: ItemUpdate;
};

/* ─────────────────────────────
   STATUS META (COLOR CODING SOURCE OF TRUTH)
───────────────────────────── */
const STATUS_META: Record<
  ItemUpdateStatus,
  {
    label: string;
    bg: string;
    color: string;
    accent: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  "To Confirm": {
    label: "Waiting for confirmation",
    bg: "#fef9c3",
    color: "#854d0e",
    accent: "#facc15", // yellow
    icon: "time-outline",
  },
  "Arrange Meet Up": {
    label: "Arrange meet-up",
    bg: "#e0f2fe",
    color: "#0369a1",
    accent: "#38bdf8", // blue
    icon: "calendar-outline",
  },
  Receive: {
    label: "Item to be received",
    bg: "#fff7ed",
    color: "#9a3412",
    accent: "#fb923c", // orange
    icon: "download-outline",
  },
  Return: {
    label: "Item to be returned",
    bg: "#fff7ed",
    color: "#9a3412",
    accent: "#fb923c", // orange
    icon: "return-down-back-outline",
  },
  Completed: {
    label: "Transaction completed",
    bg: "#d4edda",
    color: "#155724",
    accent: "#22c55e", // green
    icon: "checkmark-circle-outline",
  },
  Cancelled: {
    label: "Transaction cancelled",
    bg: "#f8d7da",
    color: "#721c24",
    accent: "#ef4444", // red
    icon: "close-circle-outline",
  },
};

/* ─────────────────────────────
   COMPONENT
───────────────────────────── */

const ItemUpdateCard: React.FC<ItemUpdateCardProps> = ({ item }) => {
  const router = useRouter();
  const meta = STATUS_META[item.status];

  const directionText = item.isIncoming
    ? "Someone requested your item"
    : "You requested this item";

  const goToTransaction = () => {
    if (item.status === "Completed") {
      router.push({
        pathname: "/completedTransaction",
        params: { tradeRequestId: item.id },
      });
      return;
    }

    if (item.status === "Cancelled") {
      router.push({
        pathname: "/cancelledTransaction",
        params: { tradeRequestId: item.id },
      });
      return;
    }

    router.push({
      pathname: "/confirmTransaction",
      params: { tradeRequestId: item.id },
    });
  };

  const renderStatusBadge = () => (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Ionicons
        name={meta.icon}
        size={12}
        color={meta.color}
        style={{ marginRight: 4 }}
      />
      <Text style={[styles.badgeText, { color: meta.color }]}>
        {meta.label}
      </Text>
    </View>
  );

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: THEME.lightPink,
          borderColor: THEME.pinkLavender,
        },
      ]}
      activeOpacity={0.9}
      onPress={goToTransaction}
    >
      {/* STATUS COLOR STRIP */}
      <View
        style={[
          styles.statusStrip,
          { backgroundColor: meta.accent },
        ]}
      />

      {/* HEADER ROW */}
      <View style={styles.headerRow}>
        <View style={styles.leftHeader}>
          <Ionicons
            name={item.transactionType === "Swap" ? "swap-horizontal" : "gift"}
            size={18}
            color={THEME.pink}
          />
          <Text style={styles.typeText}>{item.transactionType}</Text>
        </View>

        {renderStatusBadge()}
      </View>

      {/* DIRECTION */}
      <Text style={styles.directionText}>{directionText}</Text>

      {/* MEETUP INFO */}
      {(item.meetPlace || item.meetDate || item.meetTime) && (
        <View style={styles.meetBox}>
          <Text style={styles.meetTitle}>Meet-up details</Text>
          {item.meetPlace && (
            <Text style={styles.meetText}>Place: {item.meetPlace}</Text>
          )}
          {item.meetDate && (
            <Text style={styles.meetText}>Date: {item.meetDate}</Text>
          )}
          {item.meetTime && (
            <Text style={styles.meetText}>Time: {item.meetTime}</Text>
          )}
        </View>
      )}

      {/* FOOTER */}
      <View style={styles.footerRow}>
        <Text style={styles.footerNote} numberOfLines={2}>
          Tap to view full transaction, confirm, arrange meet-up, or cancel.
        </Text>
        <Ionicons name="chevron-forward" size={18} color="#6b7280" />
      </View>
    </TouchableOpacity>
  );
};

export default ItemUpdateCard;

/* ─────────────────────────────
   STYLES
───────────────────────────── */

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 12,
    marginVertical: 10,
    padding: 14,
    paddingLeft: 18,
    borderRadius: 12,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    overflow: "hidden",
  },

  statusStrip: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  },

  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  leftHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  typeText: {
    fontSize: 14,
    fontWeight: "700",
    color: THEME.pink,
    marginLeft: 6,
  },

  directionText: {
    fontSize: 12,
    color: "#6b7280",
    marginTop: 4,
    marginBottom: 8,
  },

  meetBox: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },

  meetTitle: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 4,
    color: THEME.textDark,
  },

  meetText: {
    fontSize: 11,
    color: "#555",
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },

  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },

  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  footerNote: {
    flex: 1,
    fontSize: 11,
    color: "#6b7280",
    marginRight: 6,
  },
});
