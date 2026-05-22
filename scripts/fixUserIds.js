// scripts/fixUsers.js
// RUN THIS ONCE

const { initializeApp } = require("firebase/app");
const {
  getFirestore,
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  query,
  where
} = require("firebase/firestore");

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_BUCKET",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function runFix() {
  console.log("🚀 Starting user ID fix...");

  const usersSnap = await getDocs(collection(db, "users"));

  for (const docSnap of usersSnap.docs) {
    const wrongId = docSnap.id; // ex: "tehh"
    const data = docSnap.data();

    const correctUid = data.uid; // ex: "xIGkZfxwFRNMlx7L4hFk2OCrRtu1"

    if (!correctUid) {
      console.log(`⚠ User '${wrongId}' has no UID field. Skipping.`);
      continue;
    }

    if (wrongId === correctUid) {
      console.log(`✓ User '${wrongId}' already correct.`);
      continue;
    }

    console.log(`🔧 Fixing user: ${wrongId} → ${correctUid}`);

    // 1. Create the corrected user doc
    await setDoc(doc(db, "users", correctUid), data);

    // 2. Fix posts
    const postsSnap = await getDocs(
      query(collection(db, "posts"), where("userId", "==", wrongId))
    );

    for (const p of postsSnap.docs) {
      console.log(` → Fixing post ${p.id}`);
      await updateDoc(doc(db, "posts", p.id), {
        userId: correctUid
      });
    }

    // 3. Fix notifications
    const notifSnap = await getDocs(
      query(collection(db, "notifications"), where("userId", "==", wrongId))
    );

    for (const n of notifSnap.docs) {
      console.log(` → Fixing notification ${n.id}`);
      await updateDoc(doc(db, "notifications", n.id), {
        userId: correctUid
      });
    }

    // 4. Fix tradeRequests
    const tradesSnap = await getDocs(collection(db, "tradeRequests"));

    for (const t of tradesSnap.docs) {
      const tr = t.data();
      let updated = false;

      if (tr.ownerId === wrongId) {
        await updateDoc(doc(db, "tradeRequests", t.id), {
          ownerId: correctUid
        });
        updated = true;
      }

      if (tr.requesterId === wrongId) {
        await updateDoc(doc(db, "tradeRequests", t.id), {
          requesterId: correctUid
        });
        updated = true;
      }

      if (updated) {
        console.log(` → Updated trade: ${t.id}`);
      }
    }

    // 5. Delete old wrong doc
    await deleteDoc(doc(db, "users", wrongId));

    console.log(`✓ User '${wrongId}' fixed.`);
  }

  console.log("✨ DONE — ALL USERS FIXED!");
}

runFix().catch(console.error);
