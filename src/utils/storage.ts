import { ChatMessageItem, Orientation, SceneConfig, SceneLayer, SyncMessage } from "../types/scene";

export const SCENE_STORAGE_KEY_PORTRAIT = "malz_live_assistant_scene_v6_portrait";
export const SCENE_STORAGE_KEY_LANDSCAPE = "malz_live_assistant_scene_v6_landscape";
export const SCENE_STORAGE_KEY_LEGACY = "malz_live_assistant_scene_v5";
export const ACTIVE_ORIENTATION_KEY = "malz_live_assistant_active_orientation";
export const CHAT_STORAGE_KEY = "malz_live_assistant_chats_v1";
export const CHANNEL_NAME = "malz_live_assistant_channel_v1";

export const ORIENTATION_DIMENSIONS = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
} as const;

export function getSceneStorageKey(orientation: Orientation): string {
  return orientation === "landscape" ? SCENE_STORAGE_KEY_LANDSCAPE : SCENE_STORAGE_KEY_PORTRAIT;
}

export const DEFAULT_CHAT_LAYER: SceneLayer = {
  id: "layer_live_chat",
  kind: "chat",
  name: "Live Chat Overlay",
  x: 90,
  y: 780,
  width: 560,
  height: 484,
  scale: 1,
  lockAspect: true,
  opacity: 1,
  visible: true,
  locked: false,
};

export function createDefaultScene(orientation: Orientation = "portrait"): SceneConfig {
  return {
    version: 5,
    name: orientation === "landscape" ? "Landscape Live Setup" : "Portrait Live Setup",
    orientation,
    layers: [
      {
        ...DEFAULT_CHAT_LAYER,
        x: orientation === "landscape" ? 80 : 90,
        y: orientation === "landscape" ? 480 : 780,
      },
    ],
    guides: {
      platform: orientation === "landscape" ? "youtube" : "tiktok",
      showFrameBorder: true,
      showGrid: true,
      opacity: 0.9,
    },
    chatTemplate: {
      width: 560,
      height: 112,
      gap: 12,
      maxVisible: 4,
      backgroundType: "color",
      backgroundColor: "rgba(19, 12, 37, 0.84)",
      backgroundUrl: "",
      borderRadius: 14,
      elements: {
        avatar: { show: true, x: 18, y: 22, size: 64, radius: 999 },
        badge: { show: true, x: 96, y: 16, fontSize: 12, color: "#0b1120", weight: "700" },
        nickname: { show: true, x: 166, y: 14, fontSize: 18, color: "#e9d5ff", weight: "700" },
        message: {
          show: true,
          x: 96,
          y: 46,
          width: 442,
          fontSize: 17,
          color: "#f8fafc",
          weight: "500",
          maxLines: 2,
        },
      },
    },
  };
}

export const DEFAULT_SCENE: SceneConfig = createDefaultScene("portrait");

export function createSyncChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return null;
  return new BroadcastChannel(CHANNEL_NAME);
}

export function getActiveOrientation(): Orientation {
  try {
    const val = localStorage.getItem(ACTIVE_ORIENTATION_KEY);
    return val === "landscape" ? "landscape" : "portrait";
  } catch {
    return "portrait";
  }
}

export function setActiveOrientation(orientation: Orientation): void {
  try {
    localStorage.setItem(ACTIVE_ORIENTATION_KEY, orientation);
  } catch {}
}

export function loadScene(orientation?: Orientation): SceneConfig {
  const target: Orientation = orientation || getActiveOrientation();
  const baseDefault = createDefaultScene(target);
  try {
    const key = getSceneStorageKey(target);
    const raw =
      localStorage.getItem(key) ||
      (target === "portrait"
        ? localStorage.getItem(SCENE_STORAGE_KEY_LEGACY) ||
          localStorage.getItem("malz_live_assistant_scene_v3") ||
          localStorage.getItem("malz_live_assistant_scene_v1")
        : null);
    if (!raw) return baseDefault;
    const parsed = JSON.parse(raw) as any;

    const layers: SceneLayer[] = Array.isArray(parsed.layers)
      ? parsed.layers.map((l: any, idx: number) => ({
          id: l.id || `layer_${idx}`,
          kind: ["image", "video", "embed", "text", "chat"].includes(l.kind) ? l.kind : "image",
          name: l.name || `Layer ${idx + 1}`,
          src: l.src,
          url: l.url,
          text: l.text,
          textColor: l.textColor || "#ffffff",
          textSize: Number(l.textSize) || 36,
          loop: l.loop ?? true,
          muted: l.muted ?? true,
          volume: typeof l.volume === "number" ? Math.max(0, Math.min(1, l.volume)) : 1,
          chromaKey: l.chromaKey
            ? {
                enabled: Boolean(l.chromaKey.enabled),
                color: l.chromaKey.color || "#00ff00",
                similarity: typeof l.chromaKey.similarity === "number" ? l.chromaKey.similarity : 0.35,
                smoothness: typeof l.chromaKey.smoothness === "number" ? l.chromaKey.smoothness : 0.12,
              }
            : { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 },
          x: Number(l.x) || 0,
          y: Number(l.y) || 0,
          width: Number(l.width) || 400,
          height: Number(l.height) || 240,
          scale: typeof l.scale === "number" && l.scale > 0 ? l.scale : 1,
          lockAspect: typeof l.lockAspect === "boolean" ? l.lockAspect : l.kind === "image" || l.kind === "video",
          opacity: typeof l.opacity === "number" ? l.opacity : 1,
          visible: typeof l.visible === "boolean" ? l.visible : true,
          locked: Boolean(l.locked),
        }))
      : [];

    if (!layers.some((l) => l.kind === "chat")) {
      layers.push(DEFAULT_CHAT_LAYER);
    }

    return {
      ...baseDefault,
      ...parsed,
      orientation: target,
      version: 5,
      layers,
      guides: { ...baseDefault.guides, ...parsed.guides },
      chatTemplate: {
        ...baseDefault.chatTemplate,
        ...parsed.chatTemplate,
        elements: {
          ...baseDefault.chatTemplate.elements,
          ...parsed.chatTemplate?.elements,
        },
      },
    };
  } catch {
    return baseDefault;
  }
}

export function saveScene(
  scene: SceneConfig,
  channel?: BroadcastChannel | null
): { ok: boolean; error?: string } {
  try {
    // Pertahankan idb:// untuk video lokal agar bisa dibaca di tab /#/render
    const sanitized: SceneConfig = {
      ...scene,
      layers: scene.layers.map((l) => ({
        ...l,
        src: l.kind === "video" && l.src?.startsWith("blob:") ? undefined : l.src,
      })),
    };
    localStorage.setItem(getSceneStorageKey(scene.orientation), JSON.stringify(sanitized));
    setActiveOrientation(scene.orientation);
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "QuotaExceededError"
        ? "Memori localStorage penuh (~5MB). Gunakan gambar lebih kecil atau hapus layer lama."
        : "Gagal menyimpan perubahan ke localStorage.";
    return { ok: false, error: msg };
  }

  try {
    const msg: SyncMessage = { type: "SCENE_UPDATE", payload: scene };
    channel?.postMessage(msg);
  } catch {
    // ignore
  }
  return { ok: true };
}

export function loadChats(): ChatMessageItem[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ChatMessageItem[];
  } catch {
    return [];
  }
}

export function pushChatMessage(
  item: ChatMessageItem,
  maxKeep = 30,
  channel?: BroadcastChannel | null
): ChatMessageItem[] {
  const next = [...loadChats(), item].slice(-maxKeep);
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  try {
    channel?.postMessage({ type: "CHAT_PUSH", payload: item } as SyncMessage);
  } catch {}
  return next;
}

export function clearChatMessages(channel?: BroadcastChannel | null): void {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify([]));
  } catch {}
  try {
    channel?.postMessage({ type: "CHAT_CLEAR" } as SyncMessage);
  } catch {}
}

export function resetAllStorage(): void {
  try {
    localStorage.removeItem(SCENE_STORAGE_KEY_PORTRAIT);
    localStorage.removeItem(SCENE_STORAGE_KEY_LANDSCAPE);
    localStorage.removeItem(SCENE_STORAGE_KEY_LEGACY);
    localStorage.removeItem(ACTIVE_ORIENTATION_KEY);
    localStorage.removeItem("malz_live_assistant_scene_v3");
    localStorage.removeItem("malz_live_assistant_scene_v1");
    localStorage.removeItem(CHAT_STORAGE_KEY);
  } catch {}
}

export function fileToOptimizedDataUrl(
  file: File,
  maxDim = 1080,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const keepAlpha = file.type === "image/png" || file.type === "image/webp";
        const outType = keepAlpha ? "image/webp" : "image/jpeg";
        try {
          const compressed = canvas.toDataURL(outType, quality);
          resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
