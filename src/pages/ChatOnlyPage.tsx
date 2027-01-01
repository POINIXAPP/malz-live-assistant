import React, { useEffect, useState } from "react";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import { isFirebaseConfigured } from "../lib/firebase";
import { subscribeUserChats, subscribeUserScene } from "../services/cloudService";
import { ChatMessageItem, SceneConfig, SyncMessage } from "../types/scene";
import { useLicense } from "../utils/useLicense";
import { createDefaultScene, createSyncChannel, loadChats, loadScene } from "../utils/storage";

function getUidFromHash(): string | null {
  const hash = window.location.hash;
  const qIndex = hash.indexOf("?");
  if (qIndex < 0) return null;
  const uid = new URLSearchParams(hash.slice(qIndex + 1)).get("uid");
  return uid ? uid.trim() : null;
}

export const ChatOnlyPage: React.FC = () => {
  const [uid, setUid] = useState<string | null>(() => getUidFromHash());
  const [scene, setScene] = useState<SceneConfig>(() =>
    uid ? createDefaultScene("portrait") : loadScene()
  );
  const [chats, setChats] = useState<ChatMessageItem[]>(() => (uid ? [] : loadChats()));

  // Aplikasi overlay PC menampilkan contoh bubble saat posisinya sedang diatur
  const [arranging, setArranging] = useState(false);
  useEffect(() => {
    const onArrange = (e: Event) => setArranging(Boolean((e as CustomEvent).detail));
    window.addEventListener("overlay-editing", onArrange);
    return () => window.removeEventListener("overlay-editing", onArrange);
  }, []);

  const license = useLicense(isFirebaseConfigured ? uid : null);

  useEffect(() => {
    document.documentElement.classList.add("render-mode");
    document.body.classList.add("render-mode");
    const onHash = () => setUid(getUidFromHash());
    window.addEventListener("hashchange", onHash);
    return () => {
      document.documentElement.classList.remove("render-mode");
      document.body.classList.remove("render-mode");
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    if (uid && isFirebaseConfigured) {
      if (!license.ok) {
        setChats([]);
        return;
      }
      const unsubScene = subscribeUserScene(uid, "portrait", (s) => {
        if (s) setScene(s);
      });
      const unsubChat = subscribeUserChats(uid, setChats);
      return () => {
        unsubScene();
        unsubChat();
      };
    }

    const ch = createSyncChannel();
    const onChannelMessage = (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "SCENE_UPDATE") setScene(msg.payload);
      else if (msg.type === "CHAT_PUSH") setChats((prev) => [...prev, msg.payload].slice(-30));
      else if (msg.type === "CHAT_CLEAR") setChats([]);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key) {
        setScene(loadScene());
        setChats(loadChats());
      }
    };
    ch?.addEventListener("message", onChannelMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      ch?.removeEventListener("message", onChannelMessage);
      window.removeEventListener("storage", onStorage);
      ch?.close();
    };
  }, [uid, license.ok]);

  return (
    <div style={{ padding: 12, background: "transparent", overflow: "hidden" }}>
      <ChatStreamOverlay template={scene.chatTemplate} messages={chats} showSample={arranging} />
    </div>
  );
};
