import React from "react";
import { ChatBubbleTemplate, ChatMessageItem } from "../types/scene";

interface ChatStreamOverlayProps {
  template: ChatBubbleTemplate;
  messages: ChatMessageItem[];
  maxVisibleOverride?: number;
  /** Contoh chat hanya untuk editor, tidak boleh tayang di live */
  showSample?: boolean;
}

const SAMPLE_MSG: ChatMessageItem = {
  id: "preview",
  username: "Raka_PB",
  badgeText: "VIP",
  message: "Bang overlay-nya bersih banget, lanjut push rank!",
  avatarUrl:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="#7c3aed"/><text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="32" font-family="sans-serif">M</text></svg>`
    ),
  createdAt: Date.now(),
};

export const ChatStreamOverlay: React.FC<ChatStreamOverlayProps> = ({
  template,
  messages,
  maxVisibleOverride,
  showSample = true,
}) => {
  const limit = maxVisibleOverride ?? template.maxVisible;
  const list = messages.length > 0 ? messages.slice(-limit) : showSample ? [SAMPLE_MSG] : [];
  const { elements } = template;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: template.gap }}>
      {list.map((msg) => {
        const bgStyle: React.CSSProperties =
          template.backgroundType === "transparent"
            ? { background: "transparent" }
            : template.backgroundType === "color"
              ? { background: template.backgroundColor }
              : {
                  backgroundImage: template.backgroundUrl
                    ? `url("${template.backgroundUrl}")`
                    : "none",
                  backgroundSize: "100% 100%",
                  backgroundRepeat: "no-repeat",
                };

        return (
          <div
            key={msg.id}
            style={{
              position: "relative",
              width: template.width,
              height: template.height,
              borderRadius: template.borderRadius,
              overflow: "hidden",
              ...bgStyle,
            }}
          >
            {elements.avatar.show && (
              <img
                src={msg.avatarUrl || SAMPLE_MSG.avatarUrl}
                alt={msg.username}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = SAMPLE_MSG.avatarUrl;
                }}
                style={{
                  position: "absolute",
                  left: elements.avatar.x,
                  top: elements.avatar.y,
                  width: elements.avatar.size ?? 60,
                  height: elements.avatar.size ?? 60,
                  borderRadius: elements.avatar.radius ?? 999,
                  objectFit: "cover",
                }}
              />
            )}

            {elements.badge.show && (
              <span
                style={{
                  position: "absolute",
                  left: elements.badge.x,
                  top: elements.badge.y,
                  fontSize: elements.badge.fontSize ?? 12,
                  fontWeight: elements.badge.weight ?? "700",
                  color: elements.badge.color ?? "#0b1120",
                  background: "#facc15",
                  padding: "2px 7px",
                  borderRadius: 6,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                {msg.badgeText || "FAN"}
              </span>
            )}

            {elements.nickname.show && (
              <div
                style={{
                  position: "absolute",
                  left: elements.nickname.x,
                  top: elements.nickname.y,
                  fontSize: elements.nickname.fontSize ?? 18,
                  fontWeight: elements.nickname.weight ?? "700",
                  color: elements.nickname.color ?? "#e9d5ff",
                  whiteSpace: "nowrap",
                  textShadow: "0 1px 4px rgba(0,0,0,0.8)",
                }}
              >
                {msg.username}
              </div>
            )}

            {elements.message.show && (
              <div
                style={{
                  position: "absolute",
                  left: elements.message.x,
                  top: elements.message.y,
                  width: elements.message.width ?? template.width - elements.message.x - 16,
                  fontSize: elements.message.fontSize ?? 17,
                  fontWeight: elements.message.weight ?? "500",
                  color: elements.message.color ?? "#f8fafc",
                  lineHeight: 1.25,
                  display: "-webkit-box",
                  WebkitLineClamp: elements.message.maxLines ?? 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  textShadow: "0 1px 4px rgba(0,0,0,0.85)",
                }}
              >
                {msg.message}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
