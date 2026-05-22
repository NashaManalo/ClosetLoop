import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  type Firestore,
} from "firebase/firestore";
import {
  calculateAverageRating,
  calculateFinalDisplayedRating,
} from "./transactionRules";

export type PublicUserProfile = {
  id: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  photoURL?: string;
  messengerUsername?: string;
  messengerLink?: string;
  averageRating: number;
  totalRatings: number;
  finalRating: number;
};

export async function loadUserProfileWithRating({
  db,
  userId,
  fallbackName = "User",
}: {
  db: Firestore;
  userId: string;
  fallbackName?: string;
}): Promise<PublicUserProfile | null> {
  if (!userId) return null;

  const [userSnap, ownerTradeSnap, requesterTradeSnap] = await Promise.all([
    getDoc(doc(db, "users", userId)),
    getDocs(query(collection(db, "tradeRequests"), where("ownerId", "==", userId))),
    getDocs(
      query(collection(db, "tradeRequests"), where("requesterId", "==", userId))
    ),
  ]);

  if (!userSnap.exists()) return null;

  let ratingSum = 0;
  let totalRatings = 0;

  ownerTradeSnap.docs.forEach((snapshot) => {
    const trade = snapshot.data() as any;
    if (trade.status !== "Completed") return;

    const receivedRating = Number(trade.requesterRating || 0);
    if (receivedRating > 0) {
      ratingSum += receivedRating;
      totalRatings += 1;
    }
  });

  requesterTradeSnap.docs.forEach((snapshot) => {
    const trade = snapshot.data() as any;
    if (trade.status !== "Completed") return;

    const receivedRating = Number(trade.ownerRating || 0);
    if (receivedRating > 0) {
      ratingSum += receivedRating;
      totalRatings += 1;
    }
  });

  const data = userSnap.data() as any;
  const averageRating = calculateAverageRating(ratingSum, totalRatings);
  const finalRating = calculateFinalDisplayedRating({
    averageRating,
    totalRatings,
  });

  return {
    id: userId,
    displayName:
      data.displayName ||
      `${data.firstName || ""} ${data.lastName || ""}`.trim() ||
      data.name ||
      data.username ||
      fallbackName,
    firstName: data.firstName || "",
    lastName: data.lastName || "",
    username: data.username || "",
    photoURL: data.photoURL || "",
    messengerUsername: data.messengerUsername || "",
    messengerLink: data.messengerLink || "",
    averageRating,
    totalRatings,
    finalRating,
  };
}
