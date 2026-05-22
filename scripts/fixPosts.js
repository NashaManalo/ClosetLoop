// scripts/fixPosts.js
// Cleans posts and fixes userId field

const { initializeApp } = require("firebase/app");
const {
  getFirestore,
  getDocs,
  collection,
  updateDoc,
  doc,
} = require("firebase/firestore");

// 🔥 ADD YOUR FIREBASE CONFIG
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_BUCKET",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function fixPosts() {
  console.log("🚀 Starting to fix post userId fields...");

  const postsSnap = await getDocs(collection(db, "posts"));

  for (const p of postsSnap.docs) {
    const data = p.data();
    const postId = p.id;

    const uid = data.uid; // THIS IS WHERE YOUR CORRECT UID IS STORED

    if (!uid) {
      console.log(`⚠️ Post ${postId} has no UID. Skipping.`);
      continue;
    }

    console.log(`🔧 Fixing post ${postId}: setting userId = ${uid}`);

    // Update the post
    await updateDoc(doc(db, "posts", postId), {
      userId: uid,

      // OPTIONAL: remove wrong fields inside posts
      email: deleteField,
      firstName: deleteField,
      lastName: deleteField,
      username: deleteField,
      uid: deleteField, // we no longer need uid inside posts
    });
  }

  console.log("🎉 DONE — All post userId fields fixed.");
}

fixPosts().catch(console.error);
