import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { db } from "../src/firebase/firebaseConfig";

const THEME = {
  pink: "#de638a",
  lightPink: "#fff0f6",
  pinkLavender: "#f3d9f3",
  green: "#4caf50",
  background: "#fff",
  textDark: "#333",
};

export default function EventDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const user = getAuth().currentUser;

  const [event, setEvent] = useState<any>(null);
  const [joined, setJoined] = useState(false);
  const [interestedCount, setInterestedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPastEvent, setIsPastEvent] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  const toJsDate = (raw: any) => {
    try {
      if (!raw) return null;
      if (raw instanceof Timestamp) return raw.toDate();
      if (raw?.toDate) return raw.toDate();
      if (raw instanceof Date) return raw;

      if (typeof raw === "string") {
        const cleaned = raw.replace(" at ", " ");
        const d = new Date(cleaned);
        return !isNaN(d.getTime()) ? d : null;
      }

      return null;
    } catch {
      return null;
    }
  };

  const toReadableDate = (raw: any) => {
    const d = toJsDate(raw);
    if (!d) return "Date not available";

    return d.toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  useEffect(() => {
    (async () => {
      await fetchEvent();
      await checkJoinStatus();
      await countInterestedUsers();
      setLoading(false);
    })();
  }, [id]);

  const fetchEvent = async () => {
    try {
      const snap = await getDoc(doc(db, "events", String(id)));
      if (!snap.exists()) return;

      const data = snap.data();
      const eventDateJS = toJsDate(data.date);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      setIsPastEvent(eventDateJS ? eventDateJS < today : false);

      setEvent({
        id: snap.id,
        ...data,
        dateReadable: toReadableDate(data.date),
      });
    } catch (err) {
      console.log("EVENT LOAD ERROR:", err);
    }
  };

  const checkJoinStatus = async () => {
    if (!user) return;

    const ref = doc(db, "events", String(id), "interestedUsers", user.uid);
    const snap = await getDoc(ref);

    setJoined(snap.exists());
  };

  const countInterestedUsers = async () => {
    const snap = await getDocs(
      collection(db, "events", String(id), "interestedUsers")
    );

    setInterestedCount(snap.size);
  };

  const toggleJoin = async () => {
    if (!user || isPastEvent) return;

    const ref = doc(db, "events", String(id), "interestedUsers", user.uid);
    const wasJoined = joined;

    setJoined(!joined);
    setInterestedCount((prev) => prev + (wasJoined ? -1 : 1));

    try {
      if (wasJoined) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          userId: user.uid,
          joinedAt: new Date(),
        });

        await addDoc(collection(db, "notifications"), {
          userId: user.uid,
          eventId: id,
          title: `Joined ${event?.title || "Event"}`,
          message: "You will be notified about this event.",
          createdAt: new Date(),
          read: false,
          isRead: false,
        });

        setModalVisible(true);
      }
    } catch (err) {
      console.log("JOIN ERROR:", err);
      setJoined(wasJoined);
      setInterestedCount((prev) => prev + (wasJoined ? 1 : -1));
    }
  };

  const openLocation = () => {
    if (!event?.location) return;

    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      event.location
    )}`;

    Linking.openURL(url);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.pink} />
      </View>
    );
  }

  if (!event) {
    return (
      <View style={styles.center}>
        <Ionicons name="calendar-outline" size={50} color={THEME.pink} />
        <Text style={styles.emptyTitle}>No event found</Text>
      </View>
    );
  }

  return (
    <>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color={THEME.pink} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Event Details</Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <Image
            source={{
              uri:
                event.imageUrl ||
                "https://via.placeholder.com/600x400.png?text=Event",
            }}
            style={styles.eventImage}
          />

          <View style={styles.card}>
            <View style={styles.titleRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="calendar" size={22} color={THEME.pink} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.eventTitle}>{event.title || "Community Event"}</Text>
                <Text style={styles.eventSubtitle}>
                  {isPastEvent ? "This event has ended" : "Upcoming community event"}
                </Text>
              </View>
            </View>

            <View style={styles.infoBox}>
              <Ionicons name="calendar-outline" size={20} color={THEME.pink} />
              <View style={styles.infoTextWrap}>
                <Text style={styles.infoLabel}>Date</Text>
                <Text style={styles.infoValue}>{event.dateReadable}</Text>
              </View>
            </View>

            {!!event.location && (
              <TouchableOpacity
                style={styles.infoBox}
                onPress={openLocation}
                activeOpacity={0.8}
              >
                <Ionicons name="location-outline" size={20} color={THEME.pink} />
                <View style={styles.infoTextWrap}>
                  <Text style={styles.infoLabel}>Location</Text>
                  <Text style={styles.locationText}>{event.location}</Text>
                </View>
                <Ionicons name="open-outline" size={18} color="#999" />
              </TouchableOpacity>
            )}

            <View style={styles.interestedBox}>
              <Ionicons name="people-outline" size={22} color={THEME.pink} />
              <Text style={styles.interestedText}>
                {interestedCount} people are interested
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>About this event</Text>
            <Text style={styles.description}>
              {event.description || "No description provided."}
            </Text>
          </View>

          {isPastEvent ? (
            <View style={styles.endedButton}>
              <Text style={styles.endedButtonText}>Event Ended</Text>
            </View>
          ) : (
            <TouchableOpacity
              onPress={toggleJoin}
              style={[
                styles.joinButton,
                { backgroundColor: joined ? THEME.green : THEME.pink },
              ]}
              activeOpacity={0.85}
            >
              <Ionicons
                name={joined ? "checkmark-circle" : "add-circle-outline"}
                size={22}
                color="#fff"
              />
              <Text style={styles.joinButtonText}>
                {joined ? "Joined" : "Join Event"}
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Ionicons name="checkmark-circle" size={70} color={THEME.green} />

            <Text style={styles.modalTitle}>Joined Successfully!</Text>

            <Text style={styles.modalText}>
              You will receive event updates.
            </Text>

            <TouchableOpacity
              onPress={() => setModalVisible(false)}
              style={styles.modalButton}
            >
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.background,
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 17,
    fontWeight: "800",
    color: THEME.textDark,
  },
  header: {
    paddingTop: 50,
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: THEME.pinkLavender,
  },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: THEME.lightPink,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    marginBottom: 12,
  },
  backText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: "800",
    color: THEME.pink,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: THEME.textDark,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  eventImage: {
    width: "100%",
    height: 245,
    borderRadius: 22,
    backgroundColor: "#eee",
  },
  card: {
    marginTop: 16,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: THEME.lightPink,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  eventTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: THEME.pink,
  },
  eventSubtitle: {
    marginTop: 3,
    fontSize: 13,
    color: "#777",
    fontWeight: "600",
  },
  infoBox: {
    marginTop: 10,
    padding: 13,
    borderRadius: 15,
    backgroundColor: "#fffafc",
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    flexDirection: "row",
    alignItems: "center",
  },
  infoTextWrap: {
    flex: 1,
    marginLeft: 10,
  },
  infoLabel: {
    fontSize: 12,
    color: "#777",
    fontWeight: "800",
    textTransform: "uppercase",
  },
  infoValue: {
    marginTop: 2,
    fontSize: 15,
    color: THEME.textDark,
    fontWeight: "700",
  },
  locationText: {
    marginTop: 2,
    fontSize: 15,
    color: THEME.pink,
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  interestedBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 15,
    backgroundColor: THEME.lightPink,
    borderWidth: 1,
    borderColor: THEME.pinkLavender,
    flexDirection: "row",
    alignItems: "center",
  },
  interestedText: {
    marginLeft: 10,
    fontSize: 15,
    fontWeight: "800",
    color: THEME.textDark,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: THEME.textDark,
    marginBottom: 8,
  },
  description: {
    fontSize: 15,
    color: "#555",
    lineHeight: 23,
  },
  joinButton: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  joinButtonText: {
    fontSize: 17,
    color: "#fff",
    fontWeight: "900",
  },
  endedButton: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ddd",
  },
  endedButtonText: {
    fontSize: 17,
    fontWeight: "900",
    color: "#666",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
  },
  modalCard: {
    backgroundColor: "#fff",
    padding: 24,
    borderRadius: 22,
    width: "100%",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "900",
    marginTop: 10,
    color: THEME.textDark,
  },
  modalText: {
    marginTop: 10,
    fontSize: 16,
    color: "#555",
    textAlign: "center",
  },
  modalButton: {
    marginTop: 24,
    backgroundColor: THEME.pink,
    paddingHorizontal: 34,
    paddingVertical: 12,
    borderRadius: 14,
  },
  modalButtonText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 16,
  },
});