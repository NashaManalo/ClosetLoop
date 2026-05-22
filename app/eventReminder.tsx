// app/eventReminder.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type EventReminder = {
  id: string;
  title: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
};

export default function EventReminderCard({ item }: { item: EventReminder }) {
  const router = useRouter();

  return (
    <TouchableOpacity
      onPress={() =>
        router.push({
          pathname: "/eventDetails",
          params: { id: item.id },
        })
      }
      style={styles.card}
    >
      <Ionicons name="calendar" size={22} color="#28a745" />

      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{item.title}</Text>

        <Text style={styles.cardText}>
          {item.eventDate} • {item.eventTime} • {item.eventLocation}
        </Text>

        <View style={styles.moreRow}>
          <Text style={styles.moreText}>View event details</Text>
          <Ionicons name="chevron-forward" size={18} color="#555" />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  cardTitle: {
    fontWeight: "700",
    fontSize: 15,
  },
  cardText: {
    fontSize: 13,
    color: "#555",
  },
  moreRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  moreText: {
    fontSize: 13,
    color: "#007bff",
  },
});
