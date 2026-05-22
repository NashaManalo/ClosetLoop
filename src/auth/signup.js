import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";

export const signUp = async (
  firstName,
  lastName,
  username,
  email,
  region,
  municipality,
  barangay,
  password,
  birthday,
  messengerUsername,
  messengerLink
) => {
  const cleanEmail = email.trim();

  const userCredential = await createUserWithEmailAndPassword(
    auth,
    cleanEmail,
    password
  );

  const user = userCredential.user;

  let birthdayString = null;
  if (typeof birthday === "string" && birthday.trim() !== "") {
    birthdayString = birthday;
  }

  await setDoc(doc(db, "users", user.uid), {
    firstName,
    lastName,
    username,
    messengerUsername,
    messengerLink,
    email: cleanEmail,
    location: {
      region,
      municipality,
      barangay,
    },
    birthday: birthdayString,
    uid: user.uid,
    emailVerified: false,
    averageRating: 0,
    totalRatings: 0,
    ratingSum: 0,
    reportCount: 0,
    completedTransactions: 0,
    cancelledTransactions: 0,
    trustScore: 0,
    createdAt: new Date(),
  });

  await sendEmailVerification(user);

  await signOut(auth);

  return {
    success: true,
    message: "Verification email sent.",
  };
};
