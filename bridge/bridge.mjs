/**
 * Bridge chat TikTok LIVE -> Firestore. Cukup SATU bridge untuk semua akun.
 * Login sebagai Owner  : melayani semua akun aktif.
 * Login sebagai streamer: hanya melayani akun sendiri.
 * Bisa dijalankan di PC (start-bridge.bat) atau di server (lihat README.md).
 * Username diatur tiap akun dari web (panel "Chat TikTok LIVE").
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createInterface } from "node:readline/promises";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getFirestore, onSnapshot, setDoc } from "firebase/firestore";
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
// Konfigurasi: ../.env.local, lalu bridge/.env, lalu environment variable server
const env = { ...readEnv("../.env.local"), ...readEnv("./.env"), ...process.env };

if (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID) {
  console.error("Konfigurasi Firebase tidak ditemukan. Lihat bridge/.env.example");
  process.exit(1);
}

// Hosting gratis (mis. Render) butuh port HTTP yang menjawab
if (env.PORT) {
  createServer((_req, res) => res.end("bridge ok")).listen(Number(env.PORT));
}

let email = env.BRIDGE_EMAIL;
let password = env.BRIDGE_PASSWORD;
if (!email || !password) {
  if (!process.stdin.isTTY) {
    console.error("Isi BRIDGE_EMAIL dan BRIDGE_PASSWORD di environment variable.");
    process.exit(1);
  }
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
let myUid;
let myProfile;
try {
  myUid = (await signInWithEmailAndPassword(getAuth(app), email.trim(), password)).user.uid;
  myProfile = (await getDoc(doc(db, "users", myUid))).data() ?? {};
} catch (err) {
  console.error("Login gagal:", err.code || err.message);
  process.exit(1);
}

// Sama dengan aturan di web: owner, lifetime, atau trial yang belum habis
const isLicensed = (p) =>
  p.active !== false &&
  (p.role === "owner" || !p.plan || p.plan === "lifetime" || (p.plan === "trial" && (p.expiresAt ?? 0) > Date.now()));

const HEARTBEAT_ACTIVE = 20_000;
const HEARTBEAT_IDLE = 300_000; // akun yang tidak live jarang ditulis supaya hemat kuota
const SEND_EVERY = 3000;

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

/** Satu "ruang" per akun web: koneksi TikTok dan chat-nya terpisah. */
function createRoom(uid, label) {
  const ref = (name) => doc(db, "users", uid, "chat", name);
  const log = (text) => console.log(`[${label}] ${text}`);
  const fail = (e) => console.error(`[${label}] Firestore:`, e.message);

  let status = { state: "idle", message: "Bridge siap" };
  let lastSent = 0;
  const sendStatus = (state = status.state, message = status.message) => {
    if (state !== status.state || message !== status.message) log(`${state}: ${message}`);
    status = { state, message };
    lastSent = Date.now();
    setDoc(ref("status"), { ...status, at: lastSent }).catch(fail);
  };

  let messages = [];
  let dirty = false;
  let clearedAt;
  let connection = null;
  let retryTimer = null;
  let session = 0; // membatalkan percobaan lama saat username diganti
  let current = "";

  const timer = setInterval(() => {
    if (Date.now() - lastSent >= (current ? HEARTBEAT_ACTIVE : HEARTBEAT_IDLE) - 500) sendStatus();
    if (!dirty) return;
    dirty = false;
    setDoc(ref("state"), { messages, updatedAt: Date.now(), ...(clearedAt ? { clearedAt } : {}) }).catch(fail);
  }, SEND_EVERY);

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
        log(`${item.username}: ${item.message}`);
      });
      live.on(ControlEvent.DISCONNECTED, () => retry(30, "Koneksi terputus."));
      live.on(ControlEvent.ERROR, (e) => console.error(`[${label}] TikTok:`, e?.info || e?.message || e));
      await live.connect();
      if (mine !== session) return live.disconnect().catch(() => {});
      sendStatus("connected", `Tersambung ke @${username}`);
    } catch (err) {
      console.error(`[${label}]`, err?.message || err);
      const offline = err?.constructor?.name === "UserOfflineError";
      retry(60, offline ? `@${username} belum LIVE.` : "Gagal menyambung (lihat log bridge).");
    }
  }

  // Tombol "Clear Chat" di web
  const unsubState = onSnapshot(
    ref("state"),
    (snap) => {
      const value = snap.data()?.clearedAt;
      if (value && value !== clearedAt) {
        clearedAt = value;
        messages = [];
        dirty = false;
      }
    },
    fail
  );

  const unsubConfig = onSnapshot(
    ref("config"),
    async (snap) => {
      const config = snap.data() ?? {};
      const next = config.enabled && config.username ? config.username : "";
      if (next === current) return;
      current = next;
      await stop();
      if (current !== next) return;
      messages = [];
      dirty = true;
      if (next) start(next);
      else sendStatus("idle", "Bridge siap");
    },
    fail
  );

  sendStatus();

  return {
    async close(message) {
      clearInterval(timer);
      unsubState();
      unsubConfig();
      await stop();
      await setDoc(ref("status"), { state: "idle", message, at: 0 }).catch(() => {});
    },
  };
}

const rooms = new Map();
let profiles = [];

function syncRooms() {
  const wanted = new Map(profiles.filter(isLicensed).map((p) => [p.uid, p.displayName || p.email || p.uid]));
  for (const [uid, label] of wanted) {
    if (!rooms.has(uid)) {
      console.log(`Melayani akun: ${label}`);
      rooms.set(uid, createRoom(uid, label));
    }
  }
  for (const [uid, room] of rooms) {
    if (!wanted.has(uid)) {
      rooms.delete(uid);
      room.close("Paket tidak aktif");
    }
  }
}

if (myProfile.role === "owner") {
  console.log("Login sebagai Owner: bridge melayani semua akun aktif.");
  onSnapshot(
    collection(db, "users"),
    (snap) => {
      profiles = snap.docs.map((d) => ({ ...d.data(), uid: d.id }));
      syncRooms();
    },
    (err) => console.error("Gagal membaca daftar akun:", err.message)
  );
} else {
  console.log("Login sebagai streamer: bridge hanya melayani akun ini.");
  onSnapshot(
    doc(db, "users", myUid),
    (snap) => {
      profiles = [{ ...snap.data(), uid: myUid }];
      syncRooms();
    },
    (err) => console.error("Gagal membaca profil:", err.message)
  );
}
setInterval(syncRooms, 30_000); // menangkap trial yang habis

async function shutdown() {
  await Promise.all([...rooms.values()].map((room) => room.close("Bridge dimatikan")));
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
