import React, { useEffect, useState } from "react";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import { ChatMessageItem, SceneConfig, SyncMessage } from "../types/scene";
import { createSyncChannel, loadChats, loadScene } from "../utils/storage";

export const ChatOnlyPage: React.FC = () => {
  const [scene, setScene] = useState<SceneConfig>(() => loadScene());
  const [chats, setChats] = useState<ChatMessageItem[]>(() => loadChats());

  useEffect(() => {
    document.body.classList.add("render-mode");
    return () => document.body.classList.remove("render-mode");
  }, []);

  useEffect(() => {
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
  }, []);

  return (
    <div style={{ padding: 12, background: "transparent", overflow: "hidden" }}>
      <ChatStreamOverlay template={scene.chatTemplate} messages={chats} />
    </div>
  );
};
