/**
 * Bridge chat TikTok LIVE -> Firestore. Jalankan di PC saat live.
 * Username diatur dari web (panel "Chat TikTok LIVE").
 */
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { doc, getFirestore, onSnapshot, setDoc } from "firebase/firestore";
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";

function readEnv(relative) {
  const url = new URL(relative, import.meta.url);
  if (!existsSync(url)) return {};
  return Object.fromEntries(
    readFileSync(url, "utf8")
      .split(/\r?\n/)
      .filter((line) => /^\s*[A-Z_]+\s*=/.test(line))
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
      })
  );
}
// Konfigurasi Firebase dibaca dari ../.env.local, bisa ditimpa oleh bridge/.env
const env = { ...readEnv("../.env.local"), ...readEnv("./.env") };

if (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID) {
  console.error("Konfigurasi Firebase tidak ditemukan. Lihat bridge/.env.example");
  process.exit(1);
}

let email = env.BRIDGE_EMAIL;
let password = env.BRIDGE_PASSWORD;
if (!email || !password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  email = email || (await rl.question("Email akun web: "));
  password = password || (await rl.question("Password: "));
  rl.close();
}

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
const db = getFirestore(app);
let uid;
try {
  uid = (await signInWithEmailAndPassword(getAuth(app), email.trim(), password)).user.uid;
} catch (err) {
  console.error("Login gagal:", err.code || err.message);
  process.exit(1);
}
const ref = (name) => doc(db, "users", uid, "chat", name);
console.log("Login berhasil. Isi username di web lalu klik Sambungkan.");

let status = { state: "idle", message: "Bridge siap" };
const sendStatus = (state = status.state, message = status.message) => {
  if (state !== status.state || message !== status.message) console.log(`[${state}] ${message}`);
  status = { state, message };
  setDoc(ref("status"), { ...status, at: Date.now() }).catch((e) => console.error("Firestore:", e.message));
};
setInterval(() => sendStatus(), 20_000);
sendStatus();

// Kirim chat paling sering tiap 2 detik supaya hemat kuota Firestore
let messages = [];
let dirty = false;
let clearedAt;
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  setDoc(ref("state"), { messages, updatedAt: Date.now(), ...(clearedAt ? { clearedAt } : {}) }).catch((e) =>
    console.error("Firestore:", e.message)
  );
}, 2000);

// Tombol "Clear Chat" di web
onSnapshot(ref("state"), (snap) => {
  const value = snap.data()?.clearedAt;
  if (value && value !== clearedAt) {
    clearedAt = value;
    messages = [];
    dirty = false;
  }
});

function toMessage(data) {
  const user = data.user ?? {};
  const identity = data.userIdentity ?? {};
  const name = user.nickname || user.displayId || user.uniqueId || "Penonton";
  return {
    id: `tt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    username: name.slice(0, 40),
    badgeText: identity.isModeratorOfAnchor ? "MOD" : identity.isSubscriberOfAnchor ? "SUB" : identity.isFollowerOfAnchor ? "FOLLOW" : "FAN",
    message: String(data.content ?? data.comment ?? "").slice(0, 300),
    avatarUrl: user.avatarThumb?.urlList?.[0] || user.profilePicture?.url?.[0] || "",
    createdAt: Date.now(),
  };
}

let connection = null;
let retryTimer = null;
let session = 0; // membatalkan percobaan lama saat username diganti

async function stop() {
  session++;
  clearTimeout(retryTimer);
  const old = connection;
  connection = null;
  if (old) await old.disconnect().catch(() => {});
}

async function start(username) {
  const mine = ++session;
  clearTimeout(retryTimer);
  const retry = (seconds, reason) => {
    if (mine !== session) return;
    session++;
    connection?.disconnect().catch(() => {});
    connection = null;
    sendStatus("error", `${reason} Coba lagi ${seconds} detik.`);
    retryTimer = setTimeout(() => start(username), seconds * 1000);
  };

  sendStatus("connecting", `Menyambung ke @${username}...`);
  try {
    const live = new TikTokLiveConnection(username, {
      processInitialData: false,
      ...(env.EULER_API_KEY ? { apiKey: env.EULER_API_KEY } : {}),
    });
    connection = live;
    live.on(WebcastEvent.CHAT, (data) => {
      if (mine !== session) return;
      const item = toMessage(data);
      if (!item.message) return;
      messages = [...messages, item].slice(-30);
      dirty = true;
      console.log(`${item.username}: ${item.message}`);
    });
    live.on(ControlEvent.DISCONNECTED, () => retry(30, "Koneksi terputus."));
    live.on(ControlEvent.ERROR, (e) => console.error("TikTok:", e?.info || e?.message || e));
    await live.connect();
    if (mine !== session) return live.disconnect().catch(() => {});
    sendStatus("connected", `Tersambung ke @${username}`);
  } catch (err) {
    console.error(err?.message || err);
    const offline = err?.constructor?.name === "UserOfflineError";
    retry(60, offline ? `@${username} belum LIVE.` : "Gagal menyambung (lihat jendela bridge).");
  }
}

let current = "";
onSnapshot(
  ref("config"),
  async (snap) => {
    const config = snap.data() ?? {};
    const next = config.enabled && config.username ? config.username : "";
    if (next === current) return;
    current = next;
    await stop();
    messages = [];
    dirty = true;
    if (next) start(next);
    else sendStatus("idle", "Bridge siap");
  },
  (err) => console.error("Gagal membaca pengaturan:", err.message)
);

process.on("SIGINT", async () => {
  await stop();
  await setDoc(ref("status"), { state: "idle", message: "Bridge dimatikan", at: 0 }).catch(() => {});
  process.exit(0);
});
