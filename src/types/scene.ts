export type Orientation = "portrait" | "landscape";
export type PlatformSafeZone = "none" | "tiktok" | "youtube" | "both";
export type EditorTab = "setup" | "chat";
export type ChatElementKey = "avatar" | "badge" | "nickname" | "message";
export type LayerKind = "image" | "video" | "embed" | "text" | "chat";
export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type UserRole = "owner" | "streamer";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: number;
  plan?: "trial" | "lifetime" | "pending";
  expiresAt?: number;
}

export interface ChromaKeyConfig {
  enabled: boolean;
  color: string;
  similarity: number;
  smoothness: number;
}

export interface SceneLayer {
  id: string;
  kind: LayerKind;
  name: string;
  src?: string;
  storagePath?: string; // Path di Firebase Storage: users/{uid}/...
  url?: string;
  text?: string;
  textColor?: string;
  textSize?: number;
  loop?: boolean;
  muted?: boolean;
  volume?: number;
  chromaKey?: ChromaKeyConfig;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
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
  version: 6;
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
