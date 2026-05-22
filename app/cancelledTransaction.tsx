// app/cancelledTransaction.tsx

import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../src/firebase/firebaseConfig";
import { loadUserProfileWithRating } from "../src/utils/userProfile";

const Theme = {
  primary: "#DE638A",
  bg: "#FFF6FA",
  card: "#FFFFFF",
  border: "#F1D9E7",
  text: "#2F2F2F",
  subtext: "#6E6E6E",
  blue: "#2196F3",
  orange: "#FF9800",
  yellow: "#FFC107",
  green: "#4CAF50",
  red: "#F44336",
  muted: "#999",
  messengerBlue: "#1877F2",
};

type FulfillmentMethod = "meetup" | "delivery";
type DeliveryProvider =
  | "Grab Express"
  | "Lalamove"
  | "J&T Express"
  | "Ninja Van"
  | "Other"
  | "";

type DeliveryInfo = {
  provider?: DeliveryProvider;
  bookingLink?: string;
  notes?: string;
  customProviderName?: string;
};

type PostDoc = {
  id: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  description?: string;
  itemDescription?: string;
  itemTitle?: string;
  genderFit?: string;
  sizeDescription?: string;
  defectNotes?: string;
  extraDetails?: string;
  images?: string[];
};

type UserProfile = {
  id: string;
  displayName?: string;
  photoURL?: string;
  messengerUsername?: string;
  messengerLink?: string;
  averageRating?: number;
  totalRatings?: number;
  finalRating?: number;
};

type TradeRequestDoc = {
  id: string;
  ownerId: string;
  requesterId: string;
  requestedPostId?: string;
  offeredPostId?: string;
  type?: string;
  status?: string;

  meetPlace?: string;
  meetDate?: string;
  meetTime?: string;

  fulfillmentMethod?: FulfillmentMethod;
  delivery?: {
    owner?: DeliveryInfo;
    requester?: DeliveryInfo;
    shared?: DeliveryInfo;
  };

  cancellationReason?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancelSource?: string;
  updatedAt?: any;
};

const formatTransactionLabel = (type?: string) => {
  return type === "GIVEAWAY" ? "Give Away" : "Swap";
};

const getStatusColor = (status?: string) => {
  switch (status) {
    case "To Confirm":
      return Theme.blue;
    case "Arrange Meet Up":
      return Theme.orange;
    case "Receive":
      return Theme.yellow;
    case "Completed":
      return Theme.green;
    case "Cancelled":
      return Theme.red;
    default:
      return Theme.muted;
  }
};

const getBestItemTitle = (item: PostDoc | null) => {
  if (!item) return "Item";
  return item.itemTitle || item.description || item.clothingType || "Item";
};

const getBestDescription = (item: PostDoc | null) => {
  if (!item) return "";
  return item.description || item.itemDescription || "";
};

const formatProvider = (d?: DeliveryInfo | null) => {
  if (!d) return "Not set";
  if (d.provider === "Other") return d.customProviderName?.trim() || "Other";
  return d.provider || "Not set";
};

const ItemSection = ({
  title,
  item,
}: {
  title: string;
  item: PostDoc | null;
}) => {
  const [expanded, setExpanded] = useState(false);

  const itemTitle = getBestItemTitle(item);
  const itemDescription = getBestDescription(item);
  const hasMoreDetails =
    !!item?.clothingType ||
    !!item?.size ||
    !!item?.condition ||
    !!item?.genderFit ||
    !!item?.sizeDescription ||
    !!item?.defectNotes ||
    !!item?.extraDetails ||
    !!itemDescription;

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>

      <View style={styles.itemRow}>
        {item?.images?.[0] ? (
          <Image source={{ uri: item.images[0] }} style={styles.itemImage} />
        ) : (
          <View style={styles.placeholderImage}>
            <Ionicons name="image-outline" size={22} color="#999" />
          </View>
        )}

        <View style={{ flex: 1 }}>
          <Text style={styles.itemName}>{itemTitle}</Text>
          <Text style={styles.itemMeta}>Description: {itemDescription || "-"}</Text>
          <Text style={styles.itemMeta}>Size: {item?.size || "-"}</Text>

          {hasMoreDetails && (
            <>
              <TouchableOpacity onPress={() => setExpanded(!expanded)}>
                <Text style={styles.seeMoreText}>
                  {expanded ? "See Less" : "See More"}
                </Text>
              </TouchableOpacity>

              {expanded && (
                <View style={{ marginTop: 6 }}>
                  {!!item?.clothingType && (
                    <Text style={styles.extraText}>Type: {item.clothingType}</Text>
                  )}
                  {!!item?.condition && (
                    <Text style={styles.extraText}>Condition: {item.condition}</Text>
                  )}
                  {!!item?.genderFit && (
                    <Text style={styles.extraText}>Fit: {item.genderFit}</Text>
                  )}
                  {!!item?.sizeDescription && (
                    <Text style={styles.extraText}>
                      Measurements: {item.sizeDescription}
                    </Text>
                  )}
                  {!!item?.defectNotes && (
                    <Text style={styles.extraText}>Defects: {item.defectNotes}</Text>
                  )}
                  {!!item?.extraDetails && (
                    <Text style={styles.extraText}>
                      Extra Details: {item.extraDetails}
                    </Text>
                  )}
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </View>
  );
};

export default function CancelledTransactionScreen() {
  const { tradeRequestId } =
    useLocalSearchParams<{ tradeRequestId?: string }>();

  const router = useRouter();
  const currentUserId = getAuth().currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [trade, setTrade] = useState<TradeRequestDoc | null>(null);
  const [mainPost, setMainPost] = useState<PostDoc | null>(null);
  const [offerPost, setOfferPost] = useState<PostDoc | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<UserProfile | null>(null);
  const [requesterProfile, setRequesterProfile] =
    useState<UserProfile | null>(null);

  useEffect(() => {
    const loadAll = async () => {
      if (!tradeRequestId) return;

      try {
        setLoading(true);

        const ref = doc(db, "tradeRequests", tradeRequestId);
        const snap = await getDoc(ref);

        if (!snap.exists()) {
          Alert.alert("Not found", "This transaction does not exist.");
          return;
        }

        const data = snap.data() as any;

        setTrade({
          id: snap.id,
          ...data,
        });

        if (data.requestedPostId) {
          const p = await getDoc(doc(db, "posts", data.requestedPostId));
          if (p.exists()) setMainPost({ id: p.id, ...(p.data() as any) });
        }

        if (data.offeredPostId) {
          const p = await getDoc(doc(db, "posts", data.offeredPostId));
          if (p.exists()) setOfferPost({ id: p.id, ...(p.data() as any) });
        }

        const loadUser = async (uid: string, fallbackName: string) =>
          loadUserProfileWithRating({
            db,
            userId: uid,
            fallbackName,
          });

        setOwnerProfile(await loadUser(data.ownerId, "Owner"));
        setRequesterProfile(await loadUser(data.requesterId, "Requester"));
      } catch (e) {
        Alert.alert("Error", "Failed to load data.");
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, [tradeRequestId]);

  const isOwner = !!trade && currentUserId === trade.ownerId;
  const isRequester = !!trade && currentUserId === trade.requesterId;

  const otherProfile = useMemo(() => {
    if (!trade) return null;
    return isOwner ? requesterProfile : isRequester ? ownerProfile : requesterProfile;
  }, [trade, isOwner, isRequester, ownerProfile, requesterProfile]);

  const transactionType = formatTransactionLabel(trade?.type);
  const openOtherUserProfile = () => {
    if (!otherProfile?.id || !trade?.id) return;

    router.push({
      pathname: "/otherUserProfile",
      params: {
        userId: otherProfile.id,
        returnTo: "cancelledTransaction",
        tradeRequestId: trade.id,
      },
    } as any);
  };

  const cancellationReason = useMemo(() => {
    const raw = trade?.cancellationReason?.trim();
    if (raw) return raw;
    return "This transaction was cancelled.";
  }, [trade]);

  if (loading || !trade) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={Theme.primary} />
      </View>
    );
  }

  const cancelledByText =
  trade.cancelledBy === currentUserId
    ? "You"
    : trade.cancelledByName?.trim() ||
      (trade.cancelledBy === trade.ownerId
        ? ownerProfile?.displayName || ownerProfile?.id || "Owner"
        : trade.cancelledBy === trade.requesterId
        ? requesterProfile?.displayName || requesterProfile?.id || "Requester"
        : "Not specified");

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[styles.pageHeader, { paddingTop: Math.max(insets.top, 16) + 4 }]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.pageBackButton}>
            <Ionicons name="arrow-back" size={24} color={Theme.text} />
          </TouchableOpacity>

          <Text style={styles.pageTitle}>Cancelled Transaction</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.topStatusRow}>
            <View style={styles.swapWrap}>
              <Ionicons
                name={trade.type === "GIVEAWAY" ? "gift-outline" : "swap-horizontal"}
                size={20}
                color={Theme.primary}
              />
              <Text style={styles.swapText}>{transactionType}</Text>
            </View>

            <View
              style={[
                styles.mainStatusPill,
                {
                  backgroundColor: `${getStatusColor("Cancelled")}15`,
                  borderColor: `${getStatusColor("Cancelled")}55`,
                },
              ]}
            >
              <Text
                style={[
                  styles.mainStatusText,
                  { color: getStatusColor("Cancelled") },
                ]}
              >
                Cancelled
              </Text>
            </View>
          </View>

          <Text style={styles.summaryText}>
            This transaction was cancelled and did not proceed further.
          </Text>
        </View>

        <View style={styles.stepCard}>
          <View style={styles.stepIconWrap}>
            <Ionicons name="close-circle-outline" size={18} color={Theme.red} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>Transaction stopped</Text>
            <Text style={styles.stepText}>
              This request is no longer active. You can review the cancellation reason
              and the last saved transaction details below.
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Cancellation Reason</Text>

          <View style={styles.reasonBox}>
            <Ionicons name="alert-circle-outline" size={20} color={Theme.red} />
            <View style={{ flex: 1 }}>
              <Text style={styles.reasonTitle}>Reason</Text>
              <Text style={styles.reasonText}>{cancellationReason}</Text>

              <Text style={styles.reasonMeta}>
                Cancelled by: {cancelledByText}
              </Text>

              {!!trade.cancelSource && (
                <Text style={styles.reasonMeta}>Stage: {trade.cancelSource}</Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.referenceCard}>
          <Ionicons name="information-circle-outline" size={18} color={Theme.primary} />
          <Text style={styles.referenceText}>
            If you still want this item, you will need to start a new request instead of
            continuing this cancelled transaction.
          </Text>
        </View>

        <ItemSection title="Requested item" item={mainPost} />
        <ItemSection
          title="Offered item"
          item={
            offerPost ||
            (trade?.type === "GIVEAWAY"
              ? {
                  id: "giveaway-placeholder",
                  itemTitle: "Giveaway (no offered item)",
                  description: "No item is required from the receiver.",
                  images: [],
                }
              : null)
          }
        />

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {trade.fulfillmentMethod === "delivery"
              ? "Arrangement Details Before Cancel"
              : "Meet Up Details Before Cancel"}
          </Text>

          <View style={styles.arrangementSummaryCard}>
            {trade.fulfillmentMethod === "delivery" ? (
              trade.delivery?.shared ? (
                <>
                  <Text style={styles.arrangementLabel}>
                    Provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery.shared)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.shared?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.shared?.bookingLink}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.shared?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery?.shared?.notes}
                      </Text>
                    </Text>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.arrangementLabel}>
                    Owner provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery?.owner)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.owner?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Owner link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery.owner.bookingLink}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.owner?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Owner notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery.owner.notes}
                      </Text>
                    </Text>
                  )}

                  <Text style={[styles.arrangementLabel, { marginTop: 8 }]}>
                    Requester provider:{" "}
                    <Text style={styles.arrangementValue}>
                      {formatProvider(trade.delivery?.requester)}
                    </Text>
                  </Text>
                  {!!trade.delivery?.requester?.bookingLink && (
                    <Text style={styles.arrangementLabel}>
                      Requester link:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery.requester.bookingLink}
                      </Text>
                    </Text>
                  )}
                  {!!trade.delivery?.requester?.notes && (
                    <Text style={styles.arrangementLabel}>
                      Requester notes:{" "}
                      <Text style={styles.arrangementValue}>
                        {trade.delivery.requester.notes}
                      </Text>
                    </Text>
                  )}
                </>
              )
            ) : (
              <>
                <Text style={styles.arrangementLabel}>
                  Place:{" "}
                  <Text style={styles.arrangementValue}>
                    {trade.meetPlace || "N/A"}
                  </Text>
                </Text>
                <Text style={styles.arrangementLabel}>
                  Date:{" "}
                  <Text style={styles.arrangementValue}>
                    {trade.meetDate || "N/A"}
                  </Text>
                </Text>
                <Text style={styles.arrangementLabel}>
                  Time:{" "}
                  <Text style={styles.arrangementValue}>
                    {trade.meetTime || "N/A"}
                  </Text>
                </Text>
              </>
            )}
          </View>
        </View>

        {otherProfile && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Other User Contact</Text>

            <TouchableOpacity
              style={styles.userRow}
              activeOpacity={0.85}
              onPress={openOtherUserProfile}
            >
              {otherProfile.photoURL ? (
                <Image
                  source={{ uri: otherProfile.photoURL }}
                  style={styles.avatar}
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Ionicons name="person" size={22} color="#777" />
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>
                  {otherProfile.displayName || "User"}
                </Text>

                <Text style={styles.usernameText}>
                  {otherProfile.messengerUsername
                    ? `Messenger: @${otherProfile.messengerUsername}`
                    : "Messenger: Not provided"}
                </Text>
                <Text style={styles.usernameText}>
                  Rating: {Number(otherProfile.finalRating ?? otherProfile.averageRating ?? 0).toFixed(1)} stars
                  {` (${Number(otherProfile.totalRatings || 0)} ratings)`}
                </Text>
              </View>
            </TouchableOpacity>

            {!!otherProfile.messengerUsername && (
              <TouchableOpacity
                style={styles.messengerButton}
                onPress={() =>
                  Linking.openURL(`https://m.me/${otherProfile.messengerUsername}`)
                }
              >
                <Ionicons
                  name="logo-facebook"
                  size={20}
                  color={Theme.messengerBlue}
                />
                <Text style={styles.messengerButtonText}>Chat on Messenger</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bg,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 14,
    paddingBottom: 42,
  },
  centerWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Theme.bg,
    paddingHorizontal: 20,
  },

  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
    marginTop: 8,
  },
  pageBackButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Theme.border,
  },
  pageTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: Theme.text,
    marginLeft: 10,
  },

  card: {
    backgroundColor: Theme.card,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },

  topStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  swapWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  swapText: {
    marginLeft: 8,
    fontSize: 17,
    fontWeight: "800",
    color: Theme.primary,
  },
  mainStatusPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  mainStatusText: {
    fontSize: 13,
    fontWeight: "800",
  },
  summaryText: {
    marginTop: 12,
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
  },

  stepCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#FFF4F6",
    borderWidth: 1,
    borderColor: "#F8B4C0",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  stepIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFE6EB",
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 3,
  },
  stepText: {
    fontSize: 12,
    color: Theme.subtext,
    lineHeight: 17,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 14,
  },

  reasonBox: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#FFF4F6",
    borderWidth: 1,
    borderColor: "#F8B4C0",
    borderRadius: 14,
    padding: 12,
  },
  reasonTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: Theme.red,
    marginBottom: 4,
  },
  reasonText: {
    fontSize: 13,
    lineHeight: 18,
    color: Theme.text,
  },
  reasonMeta: {
    marginTop: 6,
    fontSize: 12,
    color: Theme.subtext,
  },

  referenceCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  referenceText: {
    flex: 1,
    fontSize: 12,
    color: Theme.subtext,
    lineHeight: 17,
  },

  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  itemImage: {
    width: 82,
    height: 82,
    borderRadius: 14,
    backgroundColor: "#EEE",
    marginRight: 14,
  },
  placeholderImage: {
    width: 82,
    height: 82,
    borderRadius: 14,
    backgroundColor: "#EEE",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  itemName: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 6,
  },
  itemMeta: {
    fontSize: 12.5,
    color: Theme.subtext,
    lineHeight: 18,
    marginBottom: 2,
  },
  seeMoreText: {
    marginTop: 6,
    fontSize: 12,
    color: Theme.primary,
    fontWeight: "700",
  },
  extraText: {
    fontSize: 12,
    color: Theme.subtext,
    marginTop: 4,
    lineHeight: 17,
  },

  arrangementSummaryCard: {
    backgroundColor: "#FFF7FB",
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 14,
    padding: 12,
  },
  arrangementLabel: {
    fontSize: 12.5,
    color: Theme.subtext,
    marginBottom: 6,
    lineHeight: 18,
  },
  arrangementValue: {
    color: Theme.text,
    fontWeight: "700",
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#EEE",
    marginRight: 14,
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#EEE",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  userName: {
    fontSize: 15,
    fontWeight: "800",
    color: Theme.text,
    marginBottom: 4,
  },
  usernameText: {
    fontSize: 12.5,
    color: Theme.subtext,
  },

  messengerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#B9D6FF",
    backgroundColor: "#EAF3FF",
    borderRadius: 14,
    paddingVertical: 14,
  },
  messengerButtonText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "800",
    color: Theme.messengerBlue,
  },
});
