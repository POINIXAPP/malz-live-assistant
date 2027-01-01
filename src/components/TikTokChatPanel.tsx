import React, { useEffect, useState } from "react";
import { BridgeStatus, setLiveChatConfig, subscribeLiveChat } from "../services/cloudService";
import { Icon } from "./Icons";

const cleanUsername = (value: string) =>
  value.trim().replace(/^.*tiktok\.com\//i, "").replace(/^@/, "").split(/[/?]/)[0];

export const TikTokChatPanel: React.FC<{ uid: string; onError: (msg: string) => void }> = ({ uid, onError }) => {
  const [username, setUsername] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);

  useEffect(
    () =>
      subscribeLiveChat(
        uid,
        (config) => {
          if (config.username) setUsername(config.username);
          setEnabled(config.enabled);
        },
        setStatus
      ),
    [uid]
  );

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  // Detak bridge: tiap 20 detik saat tersambung, tiap 5 menit saat akun ini tidak dipakai
  const alive = Boolean(status && now - status.at < (status.state === "idle" ? 360_000 : 60_000));
  const tone = !alive ? "offline" : status!.state === "connected" ? "ok" : status!.state === "error" ? "error" : "busy";
  const label = !alive ? "Bridge belum jalan" : status!.message;

  const save = (next: boolean) => {
    const name = cleanUsername(username);
    if (next && !name) return onError("Isi username TikTok dulu.");
    setUsername(name);
    setLiveChatConfig(uid, name, next).catch((err) => onError(err.message));
  };

  const overlayLink = `${window.location.origin}${window.location.pathname}#/chat?uid=${uid}`;

  return (
    <div>
      <div className="panel-title"><Icon name="chat" /> Chat TikTok LIVE</div>
      <div className="link-box" style={{ marginBottom: 8 }}>
        <span style={{ color: "#a78bfa" }}>@</span>
        <input value={username} placeholder="username" onChange={(e) => setUsername(e.target.value)} />
        <button className={`btn ${enabled ? "btn-danger" : "btn-primary"}`} onClick={() => save(!enabled)}>
          {enabled ? "Putuskan" : "Sambungkan"}
        </button>
      </div>
      <span className={`sync-pill ${tone}`} style={{ fontSize: 12 }}>{label}</span>
      <button
        type="button"
        className="btn"
        style={{ width: "100%", marginTop: 8 }}
        onClick={() => window.open(`#/reader?uid=${uid}`, "malz-reader", "popup,width=420,height=720")}
      >
        <Icon name="eye" /> Baca chat di layar sendiri
      </button>
      <button
        type="button"
        className="btn btn-primary"
        style={{ width: "100%", marginTop: 8 }}
        onClick={() => {
          window.location.href = `malzchat://open?link=${encodeURIComponent(overlayLink)}`;
        }}
      >
        Tampilkan bubble chat di layar saya
      </button>
      {import.meta.env.VITE_OVERLAY_DOWNLOAD_URL && (
        <a
          className="btn"
          style={{ display: "block", textAlign: "center", textDecoration: "none", marginTop: 8 }}
          href={import.meta.env.VITE_OVERLAY_DOWNLOAD_URL}
          target="_blank"
          rel="noreferrer"
        >
          Download aplikasi overlay
        </a>
      )}
      <div className="hint" style={{ marginTop: 4 }}>
        Khusus PC Windows. Jalankan MalzChatOverlay.exe sekali dulu, sesudah itu tombol ini bisa membukanya.
      </div>
      <button
        type="button"
        className="btn"
        style={{ width: "100%", marginTop: 8 }}
        onClick={() =>
          navigator.clipboard
            .writeText(overlayLink)
            .then(() => setCopied(true))
            .catch(() => onError("Gagal menyalin link."))
        }
      >
        {copied ? "Link tersalin" : "Salin link overlay"}
      </button>
    </div>
  );
};
