import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

export interface SoundItem {
  id: string;
  name: string;
  /** Suara bawaan (dibuat langsung di browser) atau file yang diupload */
  preset?: string;
  url?: string;
  /** Pintasan keyboard, mis. "Control+Alt+1" */
  key: string;
  volume: number;
}

export const DEFAULT_SOUNDS: SoundItem[] = [
  ["ding", "Ding"],
  ["coin", "Koin"],
  ["airhorn", "Klakson"],
  ["drum", "Ba dum tss"],
  ["fail", "Gagal"],
  ["levelup", "Level Up"],
].map(([preset, name], i) => ({ id: preset, preset, name, key: `Control+Alt+${i + 1}`, volume: 0.8 }));

// Disimpan di subkoleksi chat supaya rules Firestore yang ada sudah berlaku
export function subscribeSounds(uid: string, cb: (items: SoundItem[]) => void, onError?: (e: Error) => void) {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, "users", uid, "chat", "sounds"),
    (snap) => cb(snap.exists() ? ((snap.data().items as SoundItem[]) ?? []) : DEFAULT_SOUNDS),
    onError
  );
}

export async function saveSounds(uid: string, items: SoundItem[]): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "chat", "sounds"), { items: JSON.parse(JSON.stringify(items)) });
}

/** soundId "stop" menghentikan semua suara */
export async function triggerSound(uid: string, soundId: string): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "chat", "soundplay"), {
    soundId,
    nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  });
}

export function subscribeSoundPlay(uid: string, cb: (soundId: string) => void) {
  if (!db) return () => {};
  let last: string | null | undefined;
  return onSnapshot(doc(db, "users", uid, "chat", "soundplay"), (snap) => {
    const data = snap.exists() ? snap.data() : null;
    const nonce: string | null = data?.nonce ?? null;
    // Pemicu lama (saat halaman baru dibuka) tidak diputar
    const fresh = last !== undefined && nonce !== last;
    last = nonce;
    if (fresh && data) cb(data.soundId as string);
  });
}
