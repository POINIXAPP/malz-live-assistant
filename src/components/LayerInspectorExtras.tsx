import React from "react";
import { ChatBubbleTemplate, ChromaKeyConfig, SceneLayer } from "../types/scene";

interface Props {
  layer: SceneLayer;
  template: ChatBubbleTemplate;
  canvas: { width: number; height: number };
  onPatch: (patch: Partial<SceneLayer>) => void;
}

const DEFAULT_CHROMA: ChromaKeyConfig = { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 };

/** Tinggi asli tumpukan bubble chat (sebelum diskalakan) */
export const chatStackHeight = (t: ChatBubbleTemplate) =>
  t.maxVisible * t.height + Math.max(0, t.maxVisible - 1) * t.gap;

function readNaturalSize(layer: SceneLayer): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    if (!layer.src) return reject();
    if (layer.kind === "image") {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = layer.src;
    } else {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolve({ w: v.videoWidth, h: v.videoHeight });
      v.onerror = reject;
      v.src = layer.src;
    }
  });
}

export const LayerInspectorExtras: React.FC<Props> = ({ layer, template, canvas, onPatch }) => {
  const isChat = layer.kind === "chat";
  const isMedia = layer.kind === "image" || layer.kind === "video";
  const chroma = layer.chromaKey ?? DEFAULT_CHROMA;
  const patchChroma = (patch: Partial<ChromaKeyConfig>) => onPatch({ chromaKey: { ...chroma, ...patch } });
  const percent = Math.round((layer.width / (isChat ? template.width : canvas.width)) * 100);

  const setScale = (value: number) => {
    if (isChat) {
      const k = value / 100;
      onPatch({ width: Math.round(template.width * k), height: Math.round(chatStackHeight(template) * k), scale: 1 });
      return;
    }
    const width = Math.round((canvas.width * value) / 100);
    const height = layer.lockAspect ? Math.round((width * layer.height) / Math.max(1, layer.width)) : layer.height;
    onPatch({ width, height });
  };

  const pickColor = async () => {
    try {
      const result = await new (window as any).EyeDropper().open();
      patchChroma({ color: result.sRGBHex });
    } catch {}
  };

  return (
    <>
      <div className="field">
        <label>{isChat ? "Skala komentar" : "Skala (lebar terhadap kanvas)"}: {percent}%</label>
        <input type="range" min={isChat ? 25 : 5} max={isChat ? 300 : 100} value={percent} onChange={(e) => setScale(Number(e.target.value))} />
      </div>

      {!isChat && (
        <label className="check">
          <input type="checkbox" checked={layer.lockAspect} onChange={(e) => onPatch({ lockAspect: e.target.checked })} />
          Kunci rasio saat ubah ukuran
        </label>
      )}

      {isMedia && (
        <button
          type="button"
          className="btn"
          style={{ width: "100%", marginBottom: 10 }}
          onClick={() =>
            readNaturalSize(layer)
              .then(({ w, h }) => {
                if (w && h) onPatch({ height: Math.round((layer.width * h) / w), lockAspect: true });
              })
              .catch(() => {})
          }
        >
          Kembalikan rasio asli
        </button>
      )}

      {layer.kind === "video" && (
        <>
          <label className="check">
            <input type="checkbox" checked={layer.loop ?? true} onChange={(e) => onPatch({ loop: e.target.checked })} />
            Ulang terus (loop)
          </label>
          <label className="check">
            <input type="checkbox" checked={layer.muted ?? true} onChange={(e) => onPatch({ muted: e.target.checked })} />
            Bisukan
          </label>
          {!(layer.muted ?? true) && (
            <div className="field">
              <label>Volume ({Math.round((layer.volume ?? 1) * 100)}%)</label>
              <input type="range" min={0} max={1} step={0.05} value={layer.volume ?? 1} onChange={(e) => onPatch({ volume: Number(e.target.value) })} />
            </div>
          )}
        </>
      )}

      {layer.kind === "text" && (
        <div className="row-2">
          <div className="field">
            <label>Ukuran teks</label>
            <input type="number" min={8} value={layer.textSize ?? 42} onChange={(e) => onPatch({ textSize: Number(e.target.value) || 8 })} />
          </div>
          <div className="field">
            <label>Warna teks</label>
            <input type="color" value={layer.textColor ?? "#ffffff"} onChange={(e) => onPatch({ textColor: e.target.value })} />
          </div>
        </div>
      )}

      {isMedia && (
        <div className="control-card">
          <label className="check">
            <input type="checkbox" checked={chroma.enabled} onChange={(e) => patchChroma({ enabled: e.target.checked })} />
            <strong>Chroma Key</strong>
          </label>
          {chroma.enabled && (
            <>
              <div className="field">
                <label>Warna yang dihapus</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input type="color" value={chroma.color} onChange={(e) => patchChroma({ color: e.target.value })} />
                  {"EyeDropper" in window && (
                    <button type="button" className="btn" onClick={pickColor}>Pipet</button>
                  )}
                </div>
              </div>
              <div className="field">
                <label>Toleransi ({Math.round(chroma.similarity * 100)}%)</label>
                <input type="range" min={0.05} max={0.8} step={0.01} value={chroma.similarity} onChange={(e) => patchChroma({ similarity: Number(e.target.value) })} />
              </div>
              <div className="field">
                <label>Kehalusan tepi ({Math.round(chroma.smoothness * 100)}%)</label>
                <input type="range" min={0.01} max={0.4} step={0.01} value={chroma.smoothness} onChange={(e) => patchChroma({ smoothness: Number(e.target.value) })} />
              </div>
            </>
          )}
        </div>
      )}

      {layer.kind === "embed" && (
        <div className="field">
          <label>Zoom isi ({Math.round((layer.scale || 1) * 100)}%)</label>
          <input type="range" min={0.25} max={3} step={0.05} value={layer.scale || 1} onChange={(e) => onPatch({ scale: Number(e.target.value) })} />
        </div>
      )}
    </>
  );
};
