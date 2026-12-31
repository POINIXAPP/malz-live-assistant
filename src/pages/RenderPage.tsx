import React, { useEffect, useState } from "react";
import { CanvasStage } from "../components/CanvasStage";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import { ChatMessageItem, Orientation, SceneConfig, SyncMessage } from "../types/scene";
import { createSyncChannel, getSceneStorageKey, loadChats, loadScene } from "../utils/storage";

function getRenderOrientationFromHash(): Orientation | undefined {
  const hash = window.location.hash.toLowerCase();
  if (hash.includes("/render/landscape") || hash.includes("mode=landscape")) return "landscape";
  if (hash.includes("/render/portrait") || hash.includes("mode=portrait")) return "portrait";
  return undefined;
}

export const RenderPage: React.FC = () => {
  const [targetOrientation, setTargetOrientation] = useState<Orientation | undefined>(() =>
    getRenderOrientationFromHash()
  );
  const [scene, setScene] = useState<SceneConfig>(() => loadScene(getRenderOrientationFromHash()));
  const [chats, setChats] = useState<ChatMessageItem[]>(() => loadChats());

  useEffect(() => {
    document.body.classList.add("render-mode");
    return () => document.body.classList.remove("render-mode");
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextOri = getRenderOrientationFromHash();
      setTargetOrientation(nextOri);
      setScene(loadScene(nextOri));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const ch = createSyncChannel();
    const onChannelMessage = (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "SCENE_UPDATE") {
        if (!targetOrientation || msg.payload.orientation === targetOrientation) {
          setScene(msg.payload);
        }
      } else if (msg.type === "CHAT_PUSH") {
        setChats((prev) => [...prev, msg.payload].slice(-30));
      } else if (msg.type === "CHAT_CLEAR") {
        setChats([]);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      const expectedKey = targetOrientation ? getSceneStorageKey(targetOrientation) : null;
      if (!expectedKey || e.key === expectedKey) {
        setScene(loadScene(targetOrientation));
      }
      setChats(loadChats());
    };
    ch?.addEventListener("message", onChannelMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      ch?.removeEventListener("message", onChannelMessage);
      window.removeEventListener("storage", onStorage);
      ch?.close();
    };
  }, [targetOrientation]);

  return (
    <div style={{ width: "100vw", height: "100vh", background: "transparent", overflow: "hidden" }}>
      <CanvasStage
        scene={scene}
        selectedLayerId={null}
        interactive={false}
        showGuides={false}
        renderChatOverlay={() => <ChatStreamOverlay template={scene.chatTemplate} messages={chats} />}
      />
    </div>
  );
};
