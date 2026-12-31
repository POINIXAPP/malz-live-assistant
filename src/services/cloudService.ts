import { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { createAuthUserWithoutSwitch, db, OWNER_EMAIL, storage } from "../lib/firebase";
import { ChatMessageItem, Orientation, SceneConfig, UserProfile } from "../types/scene";
import { createDefaultScene } from "../utils/storage";

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!db) throw new Error("Firestore belum aktif.");
  const refDoc = doc(db, "users", user.uid);
  const snap = await getDoc(refDoc);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }
  const isOwner = OWNER_EMAIL && (user.email || "").toLowerCase() === OWNER_EMAIL;
  const profile: UserProfile = {
    uid: user.uid,
    email: user.email || "",
    displayName: user.displayName || (user.email || "Streamer").split("@")[0],
    role: isOwner ? "owner" : "streamer",
    active: true,
    createdAt: Date.now(),
  };
  await setDoc(refDoc, profile);
  return profile;
}

export function subscribeAllStreamers(cb: (users: UserProfile[]) => void): () => void {
  if (!db) return () => {};
  return onSnapshot(collection(db, "users"), (snap) => {
    const list: UserProfile[] = [];
    snap.forEach((d) => list.push(d.data() as UserProfile));
    list.sort((a, b) => b.createdAt - a.createdAt);
    cb(list);
  });
}

export async function createStreamerAccount(
  displayName: string,
  email: string,
  password: string
): Promise<UserProfile> {
  if (!db) throw new Error("Firestore belum aktif.");
  const created = await createAuthUserWithoutSwitch(email.trim(), password);
  const profile: UserProfile = {
    uid: created.uid,
    email: created.email,
    displayName: displayName.trim() || created.email.split("@")[0],
    role: "streamer",
    active: true,
    createdAt: Date.now(),
  };
  await setDoc(doc(db, "users", created.uid), profile);
  // Inisialisasi scene default portrait & landscape milik streamer tersebut
  await setDoc(
    doc(db, "users", created.uid, "scenes", "portrait"),
    createDefaultScene("portrait")
  );
  await setDoc(
    doc(db, "users", created.uid, "scenes", "landscape"),
    createDefaultScene("landscape")
  );
  return profile;
}

export async function setStreamerActive(uid: string, active: boolean): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, "users", uid), { active });
}

export async function uploadUserAsset(
  uid: string,
  file: File,
  folder: "images" | "videos" | "bubble"
): Promise<{ url: string; storagePath: string }> {
  if (!storage) throw new Error("Firebase Storage belum aktif.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `users/${uid}/${folder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type || undefined });
  const url = await getDownloadURL(storageRef);
  return { url, storagePath };
}

export async function deleteUserAsset(storagePath?: string): Promise<void> {
  if (!storage || !storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // abaikan jika file sudah tidak ada
  }
}

export async function saveUserScene(uid: string, scene: SceneConfig): Promise<void> {
  if (!db) return;
  const sanitized = JSON.parse(JSON.stringify(scene)) as SceneConfig;
  await setDoc(doc(db, "users", uid, "scenes", scene.orientation), sanitized);
}

export function subscribeUserScene(
  uid: string,
  orientation: Orientation,
  cb: (scene: SceneConfig | null) => void
): () => void {
  if (!db) return () => {};
  return onSnapshot(doc(db, "users", uid, "scenes", orientation), (snap) => {
    cb(snap.exists() ? (snap.data() as SceneConfig) : null);
  });
}

export async function pushUserChat(uid: string, item: ChatMessageItem): Promise<void> {
  if (!db) return;
  const refDoc = doc(db, "users", uid, "chat", "state");
  const snap = await getDoc(refDoc);
  const existing: ChatMessageItem[] = snap.exists()
    ? ((snap.data().messages as ChatMessageItem[]) || [])
    : [];
  const next = [...existing, item].slice(-30);
  await setDoc(refDoc, { messages: next, updatedAt: Date.now() });
}

export async function clearUserChat(uid: string): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "chat", "state"), {
    messages: [],
    updatedAt: Date.now(),
  });
}

export function subscribeUserChats(
  uid: string,
  cb: (messages: ChatMessageItem[]) => void
): () => void {
  if (!db) return () => {};
  return onSnapshot(doc(db, "users", uid, "chat", "state"), (snap) => {
    if (!snap.exists()) {
      cb([]);
      return;
    }
    cb((snap.data().messages as ChatMessageItem[]) || []);
  });
}
