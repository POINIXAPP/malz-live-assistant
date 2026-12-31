import React, { useEffect, useState } from "react";
import { CanvasStage } from "../components/CanvasStage";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import { isFirebaseConfigured } from "../lib/firebase";
import { subscribeUserChats, subscribeUserScene } from "../services/cloudService";
import { ChatMessageItem, Orientation, SceneConfig, SyncMessage } from "../types/scene";
import { createDefaultScene, createSyncChannel, getSceneStorageKey, loadChats, loadScene } from "../utils/storage";

function getRenderParamsFromHash(): { orientation: Orientation; uid: string | null } {
  const hash = window.location.hash;
  const lower = hash.toLowerCase();
  const orientation: Orientation =
    lower.includes("/render/landscape") || lower.includes("mode=landscape")
      ? "landscape"
      : "portrait";
  const qIndex = hash.indexOf("?");
  const params = new URLSearchParams(qIndex >= 0 ? hash.slice(qIndex + 1) : "");
  const uid = params.get("uid");
  return { orientation, uid: uid ? uid.trim() : null };
}

export const RenderPage: React.FC = () => {
  const [params, setParams] = useState(() => getRenderParamsFromHash());
  const [scene, setScene] = useState<SceneConfig>(() =>
    params.uid ? createDefaultScene(params.orientation) : loadScene(params.orientation)
  );
  const [chats, setChats] = useState<ChatMessageItem[]>(() =>
    params.uid ? [] : loadChats()
  );

  useEffect(() => {
    document.body.classList.add("render-mode");
    return () => document.body.classList.remove("render-mode");
  }, []);

  useEffect(() => {
    const onHashChange = () => setParams(getRenderParamsFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    // Mode Cloud (Firebase) untuk TikTok LIVE Studio / OBS lintas browser
    if (params.uid && isFirebaseConfigured) {
      const unsubScene = subscribeUserScene(params.uid, params.orientation, (cloudScene) => {
        if (cloudScene) setScene(cloudScene);
      });
      const unsubChat = subscribeUserChats(params.uid, setChats);
      return () => {
        unsubScene();
        unsubChat();
      };
    }

    // Fallback Mode Lokal
    setScene(loadScene(params.orientation));
    setChats(loadChats());
    const ch = createSyncChannel();
    const onChannelMessage = (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "SCENE_UPDATE" && msg.payload.orientation === params.orientation) {
        setScene(msg.payload);
      } else if (msg.type === "CHAT_PUSH") {
        setChats((prev) => [...prev, msg.payload].slice(-30));
      } else if (msg.type === "CHAT_CLEAR") {
        setChats([]);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key === getSceneStorageKey(params.orientation)) {
        setScene(loadScene(params.orientation));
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
  }, [params.orientation, params.uid]);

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
