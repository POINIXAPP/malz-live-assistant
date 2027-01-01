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
import { License, Plan } from "../utils/license";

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
    // Daftar sendiri (bukan dibuat Owner) belum bisa dipakai sampai diaktifkan
    plan: "pending",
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
  password: string,
  trialDays: number | null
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
    ...planFields(trialDays),
  };
  await setDoc(doc(db, "users", created.uid), profile);
  await writeLicense(profile);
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

const planFields = (trialDays: number | null): { plan: Plan; expiresAt: number } =>
  trialDays === null
    ? { plan: "lifetime", expiresAt: 0 }
    : { plan: "trial", expiresAt: Date.now() + trialDays * 86_400_000 };

/** Salinan status paket yang boleh dibaca halaman render tanpa login */
async function writeLicense(p: UserProfile): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", p.uid, "public", "license"), {
    active: p.active,
    role: p.role,
    plan: p.plan ?? "lifetime",
    expiresAt: p.expiresAt ?? 0,
  });
}

export async function setStreamerActive(user: UserProfile, active: boolean): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, "users", user.uid), { active });
  await writeLicense({ ...user, active });
}

/** trialDays null = lifetime */
export async function setStreamerPlan(user: UserProfile, trialDays: number | null): Promise<void> {
  if (!db) return;
  const fields = { ...planFields(trialDays), active: true };
  await updateDoc(doc(db, "users", user.uid), fields);
  await writeLicense({ ...user, ...fields });
}

export function subscribeLicense(uid: string, cb: (license: License | null) => void): () => void {
  if (!db) {
    cb(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, "users", uid, "public", "license"),
    (snap) => cb(snap.exists() ? (snap.data() as License) : null),
    // Penguncian sebenarnya ada di Firestore Rules
    () => cb(null)
  );
}

export function subscribeProfile(uid: string, cb: (profile: UserProfile) => void): () => void {
  if (!db) return () => {};
  return onSnapshot(doc(db, "users", uid), (snap) => {
    if (snap.exists()) cb(snap.data() as UserProfile);
  });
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
