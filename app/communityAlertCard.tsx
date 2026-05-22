import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type CommunityAlert = {
  id: string;
  type: string; // "user_report" | "post_update" | "admin_notice" | "warning" | "system"
  title?: string;
  message?: string;
  category?: string;
  details?: string;
  postId?: string;
  reporterId?: string;
  reportUserId?: string;
  status?: string;
  createdAt?: any;
  isRead?: boolean;
  onMarkRead?: () => void;
};

const alertStyles: Record<string, { icon: any; color: string; title: string }> = {
  user_report: {
    icon: "warning",
    color: "#dc3545",
    title: "User Report",
  },
  post_update: {
    icon: "repeat",
    color: "#0d6efd",
    title: "Post Update Reminder",
  },
  admin_notice: {
    icon: "megaphone",
    color: "#6f42c1",
    title: "Admin Notice",
  },
  warning: {
    icon: "alert-circle",
    color: "#fd7e14",
    title: "Warning",
  },
  system: {
    icon: "information-circle",
    color: "#0dcaf0",
    title: "System Notification",
  },
};

export default function CommunityAlertCard({ item }: { item: CommunityAlert }) {
  const styleData = alertStyles[item.type] || alertStyles.system;

  const formatDate = (createdAt: any) => {
    try {
      if (!createdAt) return "";
      if (createdAt?.seconds) {
        return new Date(createdAt.seconds * 1000).toLocaleString();
      }
      if (typeof createdAt?.toDate === "function") {
        return createdAt.toDate().toLocaleString();
      }
      if (typeof createdAt === "number") {
        return new Date(createdAt).toLocaleString();
      }
      if (createdAt instanceof Date) {
        return createdAt.toLocaleString();
      }
      return "";
    } catch {
      return "";
    }
  };

  return (
    <View style={[styles.card, !item.isRead && { backgroundColor: "#eef5ff" }]}>
      <Ionicons name={styleData.icon} size={24} color={styleData.color} style={{ marginTop: 2 }} />

      <View style={{ flex: 1 }}>
        <Text style={[styles.cardTitle, { color: styleData.color }]}>
          {item.title || styleData.title}
        </Text>

        {item.message ? <Text style={styles.text}>{item.message}</Text> : null}
        {item.details ? <Text style={styles.text}>{item.details}</Text> : null}

        {item.category ? <Text style={styles.meta}>Category: {item.category}</Text> : null}
        {item.status ? <Text style={styles.meta}>Status: {item.status}</Text> : null}
        {item.postId ? <Text style={styles.meta}>Post ID: {item.postId}</Text> : null}
        {item.reporterId ? <Text style={styles.meta}>Reporter: {item.reporterId}</Text> : null}

        {!!item.createdAt && <Text style={styles.time}>{formatDate(item.createdAt)}</Text>}

        {!item.isRead && item.onMarkRead ? (
          <TouchableOpacity onPress={item.onMarkRead}>
            <Text style={styles.markRead}>Mark as Read</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  cardTitle: {
    fontWeight: "700",
    fontSize: 15,
    marginBottom: 4,
  },
  text: {
    fontSize: 14,
    color: "#444",
    marginBottom: 4,
  },
  meta: {
    fontSize: 12,
    color: "#666",
    marginTop: 1,
  },
  time: {
    marginTop: 6,
    fontSize: 11,
    color: "#999",
  },
  markRead: {
    color: "#0d6efd",
    fontSize: 12,
    marginTop: 8,
    fontWeight: "600",
  },
});