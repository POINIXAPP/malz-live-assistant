import React, { useEffect, useState } from "react";
import { ChatBubbleTemplate, ChatElementKey } from "../types/scene";
import { fileToOptimizedDataUrl } from "../utils/storage";

interface ChatBubbleBuilderProps {
  template: ChatBubbleTemplate;
  onChange: (next: ChatBubbleTemplate) => void;
  onError?: (msg: string) => void;
  /** Mode cloud: upload gambar dan kembalikan link-nya */
  onUploadImage?: (file: File) => Promise<string>;
}

const SAMPLE_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="#7c3aed"/><text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="32" font-family="sans-serif">K</text></svg>`
  );

export const ChatBubbleBuilder: React.FC<ChatBubbleBuilderProps> = ({
  template,
  onChange,
  onError,
  onUploadImage,
}) => {
  const [selectedKey, setSelectedKey] = useState<ChatElementKey>("nickname");
  const [dragKey, setDragKey] = useState<ChatElementKey | null>(null);
  const [dragOrigin, setDragOrigin] = useState({ mx: 0, my: 0, ex: 0, ey: 0 });
  const [uploading, setUploading] = useState(false);

  const previewScale = Math.min(1, 340 / Math.max(template.width, 1));

  useEffect(() => {
    if (!dragKey) return;
    const onMove = (e: PointerEvent) => {
      const dx = Math.round((e.clientX - dragOrigin.mx) / previewScale);
      const dy = Math.round((e.clientY - dragOrigin.my) / previewScale);
      const current = template.elements[dragKey];
      onChange({
        ...template,
        elements: {
          ...template.elements,
          [dragKey]: {
            ...current,
            x: Math.max(0, Math.min(template.width - 20, dragOrigin.ex + dx)),
            y: Math.max(0, Math.min(template.height - 16, dragOrigin.ey + dy)),
          },
        },
      });
    };
    const onUp = () => setDragKey(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragKey, dragOrigin, onChange, previewScale, template]);

  const activeEl = template.elements[selectedKey];
  const patchEl = (patch: Partial<ChatBubbleTemplate["elements"][ChatElementKey]>) => {
    onChange({
      ...template,
      elements: { ...template.elements, [selectedKey]: { ...activeEl, ...patch } },
    });
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = onUploadImage
        ? await onUploadImage(file)
        : await fileToOptimizedDataUrl(file, 900, 0.85);
      onChange({ ...template, backgroundType: "image", backgroundUrl: url });
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Gagal memuat gambar background bubble.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const bgStyle: React.CSSProperties =
    template.backgroundType === "image" && template.backgroundUrl
      ? { backgroundImage: `url("${template.backgroundUrl}")`, backgroundSize: "100% 100%" }
      : template.backgroundType === "color"
        ? { background: template.backgroundColor }
        : { background: "rgba(30, 20, 56, 0.35)" };

  return (
    <div>
      <div className="section-title">Mini-Canvas Bubble (Drag Elemen)</div>
      <div
        style={{
          width: template.width * previewScale,
          height: template.height * previewScale,
          position: "relative",
          border: "1px solid rgba(192,132,252,0.5)",
          borderRadius: 8,
          overflow: "hidden",
          marginBottom: 12,
        }}
      >
        <div
          style={{
            width: template.width,
            height: template.height,
            transform: `scale(${previewScale})`,
            transformOrigin: "top left",
            position: "relative",
            borderRadius: template.borderRadius,
            ...bgStyle,
          }}
        >
          {(["avatar", "badge", "nickname", "message"] as ChatElementKey[]).map((key) => {
            const el = template.elements[key];
            if (!el.show) return null;
            const isSel = selectedKey === key;
            return (
              <div
                key={key}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedKey(key);
                  setDragKey(key);
                  setDragOrigin({ mx: e.clientX, my: e.clientY, ex: el.x, ey: el.y });
                }}
                style={{
                  position: "absolute",
                  left: el.x,
                  top: el.y,
                  cursor: "grab",
                  outline: isSel ? "2px solid #f59e0b" : "1px dashed rgba(255,255,255,0.4)",
                  userSelect: "none",
                }}
              >
                {key === "avatar" && (
                  <img
                    src={SAMPLE_AVATAR}
                    alt="avatar"
                    draggable={false}
                    style={{ width: el.size ?? 60, height: el.size ?? 60, borderRadius: el.radius ?? 999, display: "block" }}
                  />
                )}
                {key === "badge" && (
                  <span style={{ fontSize: el.fontSize ?? 12, fontWeight: "700", color: el.color ?? "#0b1120", background: "#facc15", padding: "2px 7px", borderRadius: 6, display: "inline-block" }}>
                    VIP
                  </span>
                )}
                {key === "nickname" && (
                  <span style={{ fontSize: el.fontSize ?? 18, fontWeight: "700", color: el.color ?? "#e9d5ff", whiteSpace: "nowrap" }}>
                    Nickname
                  </span>
                )}
                {key === "message" && (
                  <div style={{ width: el.width ?? 360, fontSize: el.fontSize ?? 17, color: el.color ?? "#f8fafc", lineHeight: 1.25 }}>
                    Contoh komentar live chat panjang untuk cek wrap.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="row-2">
        <div className="field">
          <label>Background</label>
          <select
            value={template.backgroundType}
            onChange={(e) => onChange({ ...template, backgroundType: e.target.value as ChatBubbleTemplate["backgroundType"] })}
          >
            <option value="color">Warna</option>
            <option value="image">JPG / PNG</option>
            <option value="transparent">Transparan</option>
          </select>
        </div>
        <div className="field">
          <label>Max Chat Tampil</label>
          <input type="number" min={1} max={12} value={template.maxVisible} onChange={(e) => onChange({ ...template, maxVisible: Number(e.target.value) || 1 })} />
        </div>
      </div>

      {template.backgroundType === "color" && (
        <div className="field">
          <label>Warna Background Bubble</label>
          <input
            type="color"
            value={template.backgroundColor.startsWith("#") ? template.backgroundColor : "#130c25"}
            onChange={(e) => onChange({ ...template, backgroundColor: e.target.value })}
            style={{ width: "100%", height: 32, padding: 2 }}
          />
        </div>
      )}

      <div className="field">
        <label>Upload Frame Bubble (JPG / PNG / WebP)</label>
        <input type="file" accept="image/*,.jpg,.jpeg,.png,.webp" onChange={handleBgUpload} disabled={uploading} />
      </div>

      <div className="row-2">
        <div className="field">
          <label>Lebar Bubble</label>
          <input type="number" value={template.width} onChange={(e) => onChange({ ...template, width: Number(e.target.value) || 300 })} />
        </div>
        <div className="field">
          <label>Tinggi Bubble</label>
          <input type="number" value={template.height} onChange={(e) => onChange({ ...template, height: Number(e.target.value) || 80 })} />
        </div>
      </div>

      <div className="field">
        <label>Pilih Elemen</label>
        <select value={selectedKey} onChange={(e) => setSelectedKey(e.target.value as ChatElementKey)}>
          <option value="nickname">Nickname</option>
          <option value="message">Komentar / Message</option>
          <option value="badge">Badge</option>
          <option value="avatar">Avatar</option>
        </select>
      </div>

      <div className="row-2">
        <div className="field">
          <label>X</label>
          <input type="number" value={activeEl.x} onChange={(e) => patchEl({ x: Number(e.target.value) || 0 })} />
        </div>
        <div className="field">
          <label>Y</label>
          <input type="number" value={activeEl.y} onChange={(e) => patchEl({ y: Number(e.target.value) || 0 })} />
        </div>
      </div>
    </div>
  );
};