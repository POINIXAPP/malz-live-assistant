import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isFirebaseConfigured } from "../lib/firebase";
import { subscribeUserChats } from "../services/cloudService";
import { ChatMessageItem } from "../types/scene";
import { createSyncChannel, loadChats } from "../utils/storage";
import { useLicense } from "../utils/useLicense";

/** Halaman untuk streamer membaca chat di layar sendiri (bukan untuk ditayangkan). */
export const ReaderPage: React.FC = () => {
  const uid = new URLSearchParams(window.location.hash.split("?")[1] || "").get("uid");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [fontSize, setFontSize] = useState(() => {
    try {
      return Number(localStorage.getItem("malz_reader_font")) || 18;
    } catch {
      return 18;
    }
  });
  const [stick, setStick] = useState(true);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const license = useLicense(isFirebaseConfigured ? uid : null);

  useEffect(() => {
    // Riwayat dikumpulkan di halaman ini, lebih panjang dari yang tampil di overlay
    const merge = (incoming: ChatMessageItem[]) =>
      setMessages((prev) => {
        if (incoming.length === 0) return [];
        const seen = new Set(prev.map((m) => m.id));
        const fresh = incoming.filter((m) => !seen.has(m.id));
        return fresh.length ? [...prev, ...fresh].slice(-300) : prev;
      });

    if (uid && isFirebaseConfigured) return license.ok ? subscribeUserChats(uid, merge) : undefined;

    merge(loadChats());
    const ch = createSyncChannel();
    if (ch) ch.onmessage = () => merge(loadChats());
    return () => ch?.close();
  }, [uid, license.ok]);

  useEffect(() => {
    try {
      localStorage.setItem("malz_reader_font", String(fontSize));
    } catch {}
  }, [fontSize]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick) el.scrollTop = el.scrollHeight;
  }, [messages, fontSize, stick, pipWindow]);

  useEffect(() => () => pipWindow?.close(), [pipWindow]);

  // Jendela kecil yang selalu di atas aplikasi lain (Chrome / Edge)
  const openFloating = async () => {
    const api = (window as any).documentPictureInPicture;
    const win: Window = await api.requestWindow({ width: 380, height: 560 });
    document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) =>
      win.document.head.appendChild(node.cloneNode(true))
    );
    win.addEventListener("pagehide", () => setPipWindow(null));
    setPipWindow(win);
  };

  const view = (
    <div className="reader">
      <div className="reader-bar">
        <strong>Chat LIVE</strong>
        <span style={{ flex: 1 }} />
        <button className="btn" onClick={() => setFontSize((s) => Math.max(12, s - 2))}>A−</button>
        <button className="btn" onClick={() => setFontSize((s) => Math.min(40, s + 2))}>A+</button>
        {!pipWindow && "documentPictureInPicture" in window && (
          <button className="btn btn-primary" onClick={() => openFloating().catch(() => {})}>Melayang</button>
        )}
      </div>
      <div
        ref={listRef}
        className="reader-list"
        style={{ fontSize }}
        onScroll={(e) => {
          const el = e.currentTarget;
          setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 60);
        }}
      >
        {messages.length === 0 && <div className="hint">{license.ready && !license.ok ? "Paket tidak aktif / trial habis." : "Menunggu komentar masuk..."}</div>}
        {messages.map((m) => (
          <div key={m.id} className="reader-item">
            {m.avatarUrl && (
              <img
                src={m.avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={(e) => (e.currentTarget.style.visibility = "hidden")}
              />
            )}
            <div>
              <span className="reader-name">{m.username}</span>
              {m.badgeText && <span className="reader-badge">{m.badgeText}</span>}
              <div className="reader-text">{m.message}</div>
            </div>
          </div>
        ))}
      </div>
      {!stick && (
        <button className="btn btn-primary reader-jump" onClick={() => setStick(true)}>
          Ke chat terbaru
        </button>
      )}
    </div>
  );

  if (!pipWindow) return view;
  return (
    <>
      <div className="reader" style={{ placeContent: "center", textAlign: "center", padding: 24 }}>
        Chat sedang tampil di jendela melayang. Biarkan tab ini tetap terbuka.
      </div>
      {createPortal(view, pipWindow.document.body)}
    </>
  );
};
