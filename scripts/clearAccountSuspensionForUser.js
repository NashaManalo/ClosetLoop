const { initializeApp } = require("firebase/app");
const {
  collection,
  deleteField,
  doc,
  getDocs,
  getFirestore,
  query,
  updateDoc,
  where,
} = require("firebase/firestore");

const firebaseConfig = {
  apiKey: "AIzaSyB22jajTw3kTE11nkaUsQDOXlbcbLP-FO4",
  authDomain: "closetloopapp.firebaseapp.com",
  projectId: "closetloopapp",
  storageBucket: "closetloopapp.appspot.com",
  messagingSenderId: "662092059115",
  appId: "1:662092059115:web:5bb60b4c28facec9da89ae",
  measurementId: "G-1P4D1M1XY7",
};

const targetEmail = (process.argv[2] || "").trim().toLowerCase();

if (!targetEmail) {
  console.error("Usage: node scripts/clearAccountSuspensionForUser.js <email>");
  process.exit(1);
}

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

function shouldClearAdminActionStatus(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  return (
    normalized === "suspended" ||
    normalized === "warned" ||
    normalized === "restricted" ||
    normalized === "banned"
  );
}

async function findMatchingUserDoc() {
  const exactQuery = query(
    collection(db, "users"),
    where("email", "==", targetEmail)
  );
  const exactSnapshot = await getDocs(exactQuery);

  if (!exactSnapshot.empty) {
    return exactSnapshot.docs;
  }

  const allUsersSnapshot = await getDocs(collection(db, "users"));
  return allUsersSnapshot.docs.filter((docSnap) => {
    const email = String(docSnap.data()?.email || "")
      .trim()
      .toLowerCase();
    return email === targetEmail;
  });
}

async function run() {
  console.log(`Looking up user document for ${targetEmail}...`);

  const matches = await findMatchingUserDoc();

  if (matches.length === 0) {
    console.log("No matching user document found.");
    return;
  }

  if (matches.length > 1) {
    console.log("Multiple matching user documents found. No changes applied.");
    matches.forEach((docSnap) => {
      console.log(`- users/${docSnap.id}`);
    });
    process.exitCode = 1;
    return;
  }

  const userDoc = matches[0];
  const userData = userDoc.data() || {};

  const updatePayload = {
    accountStatus: "active",
    suspendedUntil: deleteField(),
    suspensionReason: deleteField(),
  };

  if ("banReason" in userData) {
    updatePayload.banReason = deleteField();
  }

  if (shouldClearAdminActionStatus(userData.adminActionStatus)) {
    updatePayload.adminActionStatus = deleteField();
  }

  console.log(`Matched users/${userDoc.id}`);
  console.log("Applying safe account-level suspension reset...");

  await updateDoc(doc(db, "users", userDoc.id), updatePayload);

  console.log("Completed. Updated fields:");
  console.log("- accountStatus => active");
  console.log("- suspendedUntil => removed");
  console.log("- suspensionReason => removed");
  if ("banReason" in userData) {
    console.log("- banReason => removed");
  }
  if (shouldClearAdminActionStatus(userData.adminActionStatus)) {
    console.log("- adminActionStatus => removed");
  }
}

run().catch((error) => {
  console.error("Failed to clear account suspension:", error);
  process.exit(1);
});
