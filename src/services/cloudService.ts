import { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { createAuthUserWithoutSwitch, db, OWNER_EMAIL } from "../lib/firebase";
import { ChatMessageItem, Orientation, SceneConfig, UserProfile } from "../types/scene";
import { createDefaultScene, normalizeScene } from "../utils/storage";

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

export async function saveUserScene(uid: string, scene: SceneConfig): Promise<void> {
  if (!db) throw new Error("Firestore belum aktif.");
  const sanitized = JSON.parse(JSON.stringify(scene)) as SceneConfig;
  // Satu dokumen Firestore maksimal 1 MB
  if (new Blob([JSON.stringify(sanitized)]).size > 900_000) {
    throw new Error("Scene terlalu besar. Upload ulang gambar lama/background bubble agar tersimpan sebagai link.");
  }
  await setDoc(doc(db, "users", uid, "scenes", scene.orientation), sanitized);
}

export function subscribeUserScene(
  uid: string,
  orientation: Orientation,
  cb: (scene: SceneConfig | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, "users", uid, "scenes", orientation),
    (snap) => {
      // Cache kosong saat offline bukan berarti dokumennya tidak ada
      if (!snap.exists() && snap.metadata.fromCache) return;
      cb(snap.exists() ? normalizeScene(snap.data(), orientation) : null);
    },
    (err) => {
      console.error("Gagal membaca scene:", err);
      onError?.(err);
    }
  );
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
    clearedAt: Date.now(),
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

/* ===== Chat TikTok LIVE (diambil oleh program bridge di PC streamer) ===== */
export interface BridgeStatus {
  state: "idle" | "connecting" | "connected" | "error";
  message: string;
  at: number;
}

export function subscribeLiveChat(
  uid: string,
  onConfig: (config: { username: string; enabled: boolean }) => void,
  onStatus: (status: BridgeStatus | null) => void
): () => void {
  if (!db) return () => {};
  const unsubConfig = onSnapshot(doc(db, "users", uid, "chat", "config"), (snap) => {
    const data = snap.exists() ? snap.data() : {};
    onConfig({ username: data.username || "", enabled: Boolean(data.enabled) });
  });
  const unsubStatus = onSnapshot(doc(db, "users", uid, "chat", "status"), (snap) => {
    onStatus(snap.exists() ? (snap.data() as BridgeStatus) : null);
  });
  return () => {
    unsubConfig();
    unsubStatus();
  };
}

export async function setLiveChatConfig(uid: string, username: string, enabled: boolean): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "chat", "config"), { username, enabled, updatedAt: Date.now() });
}
