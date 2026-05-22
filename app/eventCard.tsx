// app/components/EventCard.tsx
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type EventCardProps = {
  item: any;
  onPress?: () => void;
  showJoinButton?: boolean;
  onJoin?: () => void;
  isPast?: boolean;
};

export default function EventCard({
  item,
  onPress,
  showJoinButton = false,
  onJoin,
  isPast = false,
}: EventCardProps) {
  return (
    <View
      style={[
        styles.card,
        isPast && { backgroundColor: "#fafafa", borderWidth: 1, borderColor: "#eee" },
      ]}
    >
      <TouchableOpacity onPress={onPress}>
        <Image
          source={{ uri: item.imageUrl }}
          style={[styles.image, isPast && { opacity: 0.7 }]}
        />

        <Text style={styles.title}>{item.title}</Text>

        {item.location && <Text style={styles.location}>{item.location}</Text>}

        <Text style={styles.date}>📅 {item.dateReadable}</Text>
      </TouchableOpacity>

      {/* interested count */}
      {item.interestedCount !== undefined && (
        <Text style={styles.interested}>👥 {item.interestedCount} interested</Text>
      )}

      {/* join button only in EventsScreen */}
      {showJoinButton && !isPast && (
        <TouchableOpacity
          onPress={onJoin}
          style={[
            styles.joinBtn,
            { backgroundColor: item.joined ? "#4CAF50" : "#000" },
          ]}
        >
          <Text style={styles.joinText}>{item.joined ? "Joined" : "Join Event"}</Text>
        </TouchableOpacity>
      )}

      {isPast && (
        <View style={[styles.joinBtn, { backgroundColor: "#ccc" }]}>
          <Text style={[styles.joinText, { color: "#555" }]}>Event Ended</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 6,
    elevation: 2,
  },
  image: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    backgroundColor: "#eee",
  },
  title: { fontSize: 18, fontWeight: "700", marginTop: 12 },
  location: { marginTop: 4, color: "#555" },
  date: { marginTop: 10, fontWeight: "600" },
  interested: { marginTop: 6, color: "#444" },
  joinBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  joinText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
});
