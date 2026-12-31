export type Orientation = "portrait" | "landscape";
export type PlatformSafeZone = "none" | "tiktok" | "youtube" | "both";
export type EditorTab = "setup" | "chat";
export type ChatElementKey = "avatar" | "badge" | "nickname" | "message";
export type LayerKind = "image" | "video" | "embed" | "text" | "chat";

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export interface ChromaKeyConfig {
  enabled: boolean;
  color: string; // hex e.g. "#00ff00"
  similarity: number; // 0..1
  smoothness: number; // 0..1
}

export interface SceneLayer {
  id: string;
  kind: LayerKind;
  name: string;
  src?: string; // image / video
  url?: string; // embed iframe url
  text?: string; // text source
  textColor?: string;
  textSize?: number;
  loop?: boolean;
  muted?: boolean;
  volume?: number; // 0..1
  chromaKey?: ChromaKeyConfig;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number; // skala tambahan ala editing (default 1)
  lockAspect: boolean;
  opacity: number;
  visible: boolean;
  locked: boolean;
}

export interface ChatElementStyle {
  show: boolean;
  x: number;
  y: number;
  width?: number;
  size?: number;
  radius?: number;
  fontSize?: number;
  color?: string;
  weight?: string;
  maxLines?: number;
}

export interface ChatBubbleTemplate {
  width: number;
  height: number;
  gap: number;
  maxVisible: number;
  backgroundType: "transparent" | "color" | "image";
  backgroundColor: string;
  backgroundUrl: string;
  borderRadius: number;
  elements: Record<ChatElementKey, ChatElementStyle>;
}

export interface GuideSettings {
  platform: PlatformSafeZone;
  showFrameBorder: boolean;
  showGrid: boolean;
  opacity: number;
}

export interface SceneConfig {
  version: 5;
  name: string;
  orientation: Orientation;
  layers: SceneLayer[];
  chatTemplate: ChatBubbleTemplate;
  guides: GuideSettings;
}

export interface ChatMessageItem {
  id: string;
  username: string;
  badgeText: string;
  message: string;
  avatarUrl: string;
  isGift?: boolean;
  createdAt: number;
}

export type SyncMessage =
  | { type: "SCENE_UPDATE"; payload: SceneConfig }
  | { type: "CHAT_PUSH"; payload: ChatMessageItem }
  | { type: "CHAT_CLEAR" };
