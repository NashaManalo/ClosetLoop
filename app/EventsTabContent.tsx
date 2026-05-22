import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  collection,
  getDocs,
  query,
  orderBy,
  Timestamp,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../src/firebase/firebaseConfig";
import { getAuth } from "firebase/auth";

// THEME MATCHING HOME
const THEME = {
  pink: "#de638a",
  mint: "#c6e2c6",
  lightPink: "#fff0f6",
  pinkLavender: "#f3d9f3",
  green: "#4caf50",
  textDark: "#333",
  textLight: "#fff",

  background: "#fff",
  cardBackground: "#fff0f6",
  cardBorder: "#f3d9f3",
};

// DATE PARSERS
const toJsDate = (raw: any) => {
  try {
    if (!raw) return null;
    if (raw instanceof Timestamp) return raw.toDate();
    if (raw?.toDate) return raw.toDate();
    if (raw instanceof Date) return raw;

    if (typeof raw === "string") {
      const cleaned = raw.replace(" at ", " ");
      const d = new Date(cleaned);
      if (!isNaN(d.getTime())) return d;
    }

    return null;
  } catch {
    return null;
  }
};

const toReadableDate = (raw: any) => {
  try {
    if (!raw) return "";
    if (raw instanceof Timestamp) return raw.toDate().toDateString();
    if (raw?.toDate) return raw.toDate().toDateString();
    if (raw instanceof Date) return raw.toDateString();

    if (typeof raw === "string") {
      const cleaned = raw.replace(" at ", " ");
      const d = new Date(cleaned);
      return !isNaN(d.getTime()) ? d.toDateString() : "";
    }

    return "";
  } catch {
    return "";
  }
};

export default function EventsTabContent() {
  const router = useRouter();
  const user = getAuth().currentUser;

  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllPast, setShowAllPast] = useState(false); // OPTION 8

  useEffect(() => {
    fetchEvents();
  }, []);

  // FETCH EVENTS
  const fetchEvents = async () => {
    try {
      const q = query(collection(db, "events"), orderBy("date", "asc"));
      const snap = await getDocs(q);

      const arr: any[] = [];

      for (let d of snap.docs) {
        const data = d.data();
        const id = d.id;

        // check join status
        const joinRef = doc(
          db,
          "events",
          id,
          "interestedUsers",
          user!.uid
        );
        const joinSnap = await getDoc(joinRef);

        // count interested
        const interestedSnap = await getDocs(
          collection(db, "events", id, "interestedUsers")
        );

        arr.push({
          id,
          ...data,
          dateRaw: toJsDate(data.date),
          dateReadable: toReadableDate(data.date),
          joined: joinSnap.exists(),
          interestedCount: interestedSnap.size,
        });
      }

      setEvents(arr);
    } finally {
      setLoading(false);
    }
  };

  // JOIN / UNJOIN (upcoming only)
  const toggleJoin = async (eventId: string, joined: boolean, dateRaw: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // ⛔ BLOCK JOINING PAST EVENTS
    if (!dateRaw || dateRaw < today) {
      console.log("Cannot join past event");
      return;
    }

    const ref = doc(
      db,
      "events",
      eventId,
      "interestedUsers",
      user!.uid
    );

    try {
      if (joined) await deleteDoc(ref);
      else
        await setDoc(ref, {
          userId: user!.uid,
          joinedAt: new Date(),
        });
    } catch (err) {
      console.log("JOIN ERROR:", err);
    }

    fetchEvents();
  };

  if (loading)
    return (
      <ActivityIndicator
        size="large"
        color={THEME.pink}
        style={{ marginTop: 40 }}
      />
    );

  // CLASSIFY
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcoming = events.filter((e) => e.dateRaw && e.dateRaw >= today);
  const past = events.filter((e) => e.dateRaw && e.dateRaw < today);

  // HYBRID: only show last 3 unless expanded
  const pastToShow = showAllPast ? past : past.slice(0, 3);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: THEME.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 80 }}
    >
      {/* UPCOMING */}
      <Text style={styles.heading}>Upcoming Events</Text>

      {upcoming.length === 0 && (
        <Text style={styles.empty}>No upcoming events.</Text>
      )}

      {upcoming.map((item) => (
        <TouchableOpacity
          key={item.id}
          onPress={() => router.push(`/eventDetails?id=${item.id}`)}
          style={styles.card}
          activeOpacity={0.9}
        >
          <Image source={{ uri: item.imageUrl }} style={styles.image} />

          <Text style={styles.title}>{item.title}</Text>

          {item.location && (
            <Text style={styles.location}>{item.location}</Text>
          )}

          <Text style={styles.date}>📅 {item.dateReadable}</Text>

          <Text style={styles.interested}>
            👥 {item.interestedCount} interested
          </Text>

          {/* JOIN BUTTON (UPCOMING ONLY) */}
          <TouchableOpacity
            onPress={() => toggleJoin(item.id, item.joined, item.dateRaw)}
            style={[
              styles.joinBtn,
              {
                backgroundColor: item.joined
                  ? THEME.green
                  : THEME.pink,
              },
            ]}
          >
            <Text style={styles.joinText}>
              {item.joined ? "Joined" : "Join Event"}
            </Text>
          </TouchableOpacity>
        </TouchableOpacity>
      ))}

      {/* PAST EVENTS */}
      <Text style={[styles.heading, { marginTop: 30 }]}>Past Events</Text>

      {past.length === 0 && (
        <Text style={styles.empty}>No past events.</Text>
      )}

      {pastToShow.map((item) => (
        <TouchableOpacity
          key={item.id}
          onPress={() => router.push(`/eventDetails?id=${item.id}`)}
          style={styles.cardPast}
          activeOpacity={0.9}
        >
          <Image
            source={{ uri: item.imageUrl }}
            style={[styles.image, { opacity: 0.6 }]}
          />

          <Text style={styles.title}>{item.title}</Text>

          <Text style={styles.date}>📅 {item.dateReadable}</Text>

          {/* ❌ NO JOIN BUTTON — PAST EVENT */}
          <View style={styles.endedBtn}>
            <Text style={styles.endedText}>Event Ended</Text>
          </View>
        </TouchableOpacity>
      ))}

      {/* SHOW MORE / SHOW LESS */}
      {past.length > 3 && (
        <TouchableOpacity
          onPress={() => setShowAllPast(!showAllPast)}
          style={styles.toggleBtn}
        >
          <Text style={styles.toggleText}>
            {showAllPast
              ? "▲ Show Less"
              : `▼ Show All (${past.length})`}
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 14,
    color: THEME.textDark,
  },
  empty: {
    color: "#777",
    marginBottom: 10,
  },

  card: {
    backgroundColor: THEME.cardBackground,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: THEME.cardBorder,
  },

  cardPast: {
    backgroundColor: "#fafafa",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },

  image: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    backgroundColor: "#eee",
  },

  title: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: "700",
    color: THEME.textDark,
  },

  location: {
    marginTop: 4,
    color: "#555",
  },

  date: {
    marginTop: 10,
    fontWeight: "600",
    color: THEME.textDark,
  },

  interested: {
    marginTop: 6,
    color: "#444",
  },

  joinBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },

  joinText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },

  endedBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#ccc",
    alignItems: "center",
  },

  endedText: {
    color: "#555",
    fontWeight: "700",
  },

  toggleBtn: {
    marginBottom: 40,
    marginTop: -10,
    paddingVertical: 12,
    backgroundColor: THEME.lightPink,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    alignItems: "center",
  },

  toggleText: {
    color: THEME.pink,
    fontWeight: "700",
    fontSize: 15,
  },
});
