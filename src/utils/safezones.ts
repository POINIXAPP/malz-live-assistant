import { Orientation, PlatformSafeZone } from "../types/scene";

export interface SafeZoneRect {
  id: string;
  platform: "tiktok" | "youtube";
  label: string;
  kind: "danger" | "safe";
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export function getSafeZones(
  orientation: Orientation,
  platform: PlatformSafeZone
): SafeZoneRect[] {
  if (platform === "none") return [];

  const includeTikTok = platform === "tiktok" || platform === "both";
  const includeYouTube = platform === "youtube" || platform === "both";
  const zones: SafeZoneRect[] = [];

  if (orientation === "portrait") {
    const w = 1080;
    if (includeTikTok) {
      zones.push(
        { id: "tt-top", platform: "tiktok", label: "TikTok Top Bar / Viewer", kind: "danger", x: 0, y: 0, width: w, height: 220, color: "rgba(239, 68, 68, 0.22)" },
        { id: "tt-right", platform: "tiktok", label: "TikTok Action Buttons", kind: "danger", x: 890, y: 920, width: 190, height: 620, color: "rgba(244, 63, 94, 0.24)" },
        { id: "tt-bottom", platform: "tiktok", label: "TikTok Native Chat", kind: "danger", x: 0, y: 1440, width: 890, height: 480, color: "rgba(251, 113, 133, 0.22)" },
        { id: "tt-safe", platform: "tiktok", label: "TikTok Safe Zone", kind: "safe", x: 64, y: 250, width: 790, height: 1140, color: "rgba(34, 197, 94, 0.10)" }
      );
    }
    if (includeYouTube) {
      zones.push(
        { id: "yt-top", platform: "youtube", label: "YT Header & Title", kind: "danger", x: 0, y: 0, width: w, height: 195, color: "rgba(245, 158, 11, 0.22)" },
        { id: "yt-right", platform: "youtube", label: "YT Action Rail", kind: "danger", x: 910, y: 1020, width: 170, height: 610, color: "rgba(234, 179, 8, 0.24)" },
        { id: "yt-bottom", platform: "youtube", label: "YT Channel & Chat", kind: "danger", x: 0, y: 1560, width: w, height: 360, color: "rgba(217, 119, 6, 0.22)" },
        { id: "yt-safe", platform: "youtube", label: "YT Safe Zone", kind: "safe", x: 60, y: 230, width: 820, height: 1280, color: "rgba(56, 189, 248, 0.10)" }
      );
    }
  } else {
    const w = 1920;
    if (includeTikTok) {
      zones.push(
        { id: "tt-ls-top", platform: "tiktok", label: "TikTok Top HUD", kind: "danger", x: 0, y: 0, width: w, height: 120, color: "rgba(239, 68, 68, 0.20)" },
        { id: "tt-ls-bottom", platform: "tiktok", label: "TikTok Chat & Controls", kind: "danger", x: 0, y: 860, width: w, height: 220, color: "rgba(244, 63, 94, 0.20)" }
      );
    }
    if (includeYouTube) {
      zones.push(
        { id: "yt-ls-top", platform: "youtube", label: "YT Top Bar", kind: "danger", x: 0, y: 0, width: w, height: 110, color: "rgba(245, 158, 11, 0.20)" },
        { id: "yt-ls-bottom", platform: "youtube", label: "YT Controls", kind: "danger", x: 0, y: 930, width: w, height: 150, color: "rgba(217, 119, 6, 0.20)" },
        { id: "yt-ls-safe", platform: "youtube", label: "YT Safe Area", kind: "safe", x: 96, y: 130, width: 1728, height: 780, color: "rgba(56, 189, 248, 0.08)" }
      );
    }
  }

  return zones;
}
