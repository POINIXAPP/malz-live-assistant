import { getApp, getApps, initializeApp, deleteApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth, signOut } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL || "").trim().toLowerCase();

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.storageBucket &&
    firebaseConfig.appId
);

export const app = isFirebaseConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;

/**
 * Membuat akun Streamer baru dari panel Owner TANPA me-logout sesi Owner saat ini.
 * Menggunakan secondary Firebase App instance.
 */
export async function createAuthUserWithoutSwitch(
  email: string,
  password: string
): Promise<{ uid: string; email: string }> {
  if (!isFirebaseConfigured) {
    throw new Error("Firebase belum dikonfigurasi (.env.local).");
  }
  const secondaryName = `owner-create-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user.uid;
    const userEmail = cred.user.email || email;
    await signOut(secondaryAuth);
    return { uid, email: userEmail };
  } finally {
    await deleteApp(secondaryApp);
  }
}
