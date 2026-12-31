import React, { useEffect, useRef, useState } from "react";
import { ResizeHandle, SceneConfig, SceneLayer } from "../types/scene";
import { getSafeZones } from "../utils/safezones";
import { ORIENTATION_DIMENSIONS } from "../utils/storage";
import { getVideoBlob } from "../utils/videoDb";
import { ChromaMedia } from "./ChromaMedia";

interface CanvasStageProps {
  scene: SceneConfig;
  selectedLayerId: string | null;
  interactive?: boolean;
  showGuides?: boolean;
  magnetEnabled?: boolean;
  onSelectLayer?: (id: string | null) => void;
  onUpdateLayer?: (id: string, patch: Partial<SceneLayer>) => void;
  renderChatOverlay: () => React.ReactNode;
}

const SNAP_THRESHOLD = 18; // px dalam koordinat kanvas 1080x1920 / 1920x1080

const VideoLayerMedia: React.FC<{ layer: SceneLayer }> = ({ layer }) => {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!layer.src) return null;
    if (layer.src.startsWith("idb://")) return null;
    return layer.src;
  });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (!layer.src) {
      setResolvedSrc(null);
      return;
    }

    if (layer.src.startsWith("idb://")) {
      const id = layer.src.slice(6);
      getVideoBlob(id)
        .then((blob) => {
          if (cancelled || !blob) return;
          objectUrl = URL.createObjectURL(blob);
          setResolvedSrc(objectUrl);
        })
        .catch(() => {
          if (!cancelled) setResolvedSrc(null);
        });
    } else {
      setResolvedSrc(layer.src);
    }

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [layer.src]);

  if (!resolvedSrc) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "rgba(30, 27, 75, 0.85)",
          border: "2px dashed #a855f7",
          display: "grid",
          placeItems: "center",
          color: "#e9d5ff",
          fontSize: 22,
          textAlign: "center",
          padding: 16,
        }}
      >
        {layer.src?.startsWith("idb://")
          ? "Memuat Video Lokal..."
          : "Upload Video MP4/WebM di Inspector"}
      </div>
    );
  }

  return (
    <ChromaMedia
      kind="video"
      src={resolvedSrc}
      loop={layer.loop ?? true}
      muted={layer.muted ?? true}
      volume={layer.volume ?? 1}
      chromaKey={layer.chromaKey}
    />
  );
};

type InteractionState =
  | {
      mode: "move";
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      mode: "resize";
      id: string;
      handle: ResizeHandle;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      lockAspect: boolean;
    }
  | null;

const HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export const CanvasStage: React.FC<CanvasStageProps> = ({
  scene,
  selectedLayerId,
  interactive = false,
  showGuides = false,
  magnetEnabled = true,
  onSelectLayer,
  onUpdateLayer,
  renderChatOverlay,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(0.35);
  const [zoomMultiplier, setZoomMultiplier] = useState(1);
  const [interaction, setInteraction] = useState<InteractionState>(null);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);

  const dim = ORIENTATION_DIMENSIONS[scene.orientation];
  const safeZones = showGuides ? getSafeZones(scene.orientation, scene.guides.platform) : [];
  const scale = showGuides ? Math.max(0.1, fitScale * zoomMultiplier) : fitScale;

  useEffect(() => {
    const updateScale = () => {
      if (!viewportRef.current) return;
      const rect = viewportRef.current.getBoundingClientRect();
      const pad = showGuides ? 56 : 0;
      const sx = (rect.width - pad) / dim.width;
      const sy = (rect.height - pad) / dim.height;
      setFitScale(Math.max(0.1, Math.min(sx, sy, 1)));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [dim.width, dim.height, showGuides]);

  useEffect(() => {
    if (!interactive || !interaction) return;

    const onPointerMove = (e: PointerEvent) => {
      const dx = (e.clientX - interaction.startX) / scale;
      const dy = (e.clientY - interaction.startY) / scale;

      if (interaction.mode === "move") {
        let nextX = interaction.origX + dx;
        let nextY = interaction.origY + dy;
        let gx: number | null = null;
        let gy: number | null = null;

        const maxX = Math.max(0, dim.width - interaction.origW);
        const maxY = Math.max(0, dim.height - interaction.origH);
        const centerX = maxX / 2;
        const centerY = maxY / 2;

        if (magnetEnabled) {
          // Magnet tepi kiri / kanan / tengah horizontal
          if (Math.abs(nextX) <= SNAP_THRESHOLD) {
            nextX = 0;
            gx = 0;
          } else if (Math.abs(nextX - maxX) <= SNAP_THRESHOLD) {
            nextX = maxX;
            gx = dim.width;
          } else if (Math.abs(nextX - centerX) <= SNAP_THRESHOLD) {
            nextX = centerX;
            gx = dim.width / 2;
          }

          // Magnet tepi atas / bawah / tengah vertikal
          if (Math.abs(nextY) <= SNAP_THRESHOLD) {
            nextY = 0;
            gy = 0;
          } else if (Math.abs(nextY - maxY) <= SNAP_THRESHOLD) {
            nextY = maxY;
            gy = dim.height;
          } else if (Math.abs(nextY - centerY) <= SNAP_THRESHOLD) {
            nextY = centerY;
            gy = dim.height / 2;
          }

          // Clamp ketat agar media tidak pernah keluar dari kanvas
          nextX = Math.max(0, Math.min(maxX, nextX));
          nextY = Math.max(0, Math.min(maxY, nextY));
        }

        setSnapGuideX(gx);
        setSnapGuideY(gy);
        onUpdateLayer?.(interaction.id, {
          x: Math.round(nextX),
          y: Math.round(nextY),
        });
        return;
      }

      const keepRatio = interaction.lockAspect || e.shiftKey;
      const ratio = interaction.origW / Math.max(1, interaction.origH);
      let nextX = interaction.origX;
      let nextY = interaction.origY;
      let nextW = interaction.origW;
      let nextH = interaction.origH;

      const h = interaction.handle;
      if (h.includes("e")) nextW = Math.max(40, interaction.origW + dx);
      if (h.includes("s")) nextH = Math.max(40, interaction.origH + dy);
      if (h.includes("w")) {
        const delta = Math.min(dx, interaction.origW - 40);
        nextX = interaction.origX + delta;
        nextW = interaction.origW - delta;
      }
      if (h.includes("n")) {
        const delta = Math.min(dy, interaction.origH - 40);
        nextY = interaction.origY + delta;
        nextH = interaction.origH - delta;
      }

      if (keepRatio && (h === "nw" || h === "ne" || h === "sw" || h === "se")) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          nextH = Math.max(40, nextW / ratio);
          if (h.includes("n")) nextY = interaction.origY + (interaction.origH - nextH);
        } else {
          nextW = Math.max(40, nextH * ratio);
          if (h.includes("w")) nextX = interaction.origX + (interaction.origW - nextW);
        }
      }

      if (magnetEnabled) {
        if (nextX < 0) {
          nextW += nextX;
          nextX = 0;
        }
        if (nextY < 0) {
          nextH += nextY;
          nextY = 0;
        }
        if (nextX + nextW > dim.width) nextW = dim.width - nextX;
        if (nextY + nextH > dim.height) nextH = dim.height - nextY;
        nextW = Math.max(40, nextW);
        nextH = Math.max(40, nextH);
      }

      onUpdateLayer?.(interaction.id, {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
    };

    const onPointerUp = () => {
      setInteraction(null);
      setSnapGuideX(null);
      setSnapGuideY(null);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [dim.height, dim.width, interaction, interactive, magnetEnabled, onUpdateLayer, scale]);

  const renderLayerContent = (layer: SceneLayer) => {
    if (layer.kind === "image") {
      return layer.src ? (
        <ChromaMedia kind="image" src={layer.src} alt={layer.name} chromaKey={layer.chromaKey} />
      ) : null;
    }
    if (layer.kind === "video") {
      return <VideoLayerMedia layer={layer} />;
    }
    if (layer.kind === "embed") {
      return layer.url ? (
        <iframe
          src={layer.url}
          title={layer.name}
          style={{
            width: "100%",
            height: "100%",
            border: "none",
            pointerEvents: interactive ? "none" : "auto",
          }}
        />
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            background: "rgba(49, 46, 129, 0.65)",
            border: "2px dashed #c084fc",
            display: "grid",
            placeItems: "center",
            color: "#f3e8ff",
            fontSize: 20,
          }}
        >
          Masukkan URL Embed di Inspector
        </div>
      );
    }
    if (layer.kind === "text") {
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            color: layer.textColor || "#ffffff",
            fontSize: layer.textSize || 40,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            textShadow: "0 2px 10px rgba(0,0,0,0.85)",
            whiteSpace: "pre-wrap",
          }}
        >
          {layer.text || "Teks Overlay"}
        </div>
      );
    }
    return renderChatOverlay();
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
      {showGuides && (
        <div
          style={{
            position: "absolute",
            right: 12,
            bottom: 12,
            zIndex: 1050,
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: "rgba(18, 11, 36, 0.9)",
            border: "1px solid rgba(168, 85, 247, 0.45)",
            borderRadius: 10,
            padding: "5px 8px",
            boxShadow: "0 6px 20px rgba(0,0,0,0.45)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" className="btn" style={{ padding: "3px 9px", fontSize: 13 }} onClick={() => setZoomMultiplier((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>−</button>
          <span style={{ fontSize: 12, color: "#e9d5ff", minWidth: 44, textAlign: "center", fontWeight: 700 }}>{Math.round(zoomMultiplier * 100)}%</span>
          <button type="button" className="btn" style={{ padding: "3px 9px", fontSize: 13 }} onClick={() => setZoomMultiplier((z) => Math.min(3, +(z + 0.25).toFixed(2)))}>+</button>
          <button type="button" className="btn" style={{ padding: "3px 8px", fontSize: 11 }} onClick={() => setZoomMultiplier(1)}>Fit</button>
        </div>
      )}

      <div
        ref={viewportRef}
        className="stage-viewport"
        style={{
          overflow: showGuides ? "auto" : "hidden",
          alignItems: zoomMultiplier > 1 ? "flex-start" : "center",
          justifyContent: zoomMultiplier > 1 ? "flex-start" : "center",
          padding: showGuides ? 32 : 0,
        }}
        onClick={() => onSelectLayer?.(null)}
      >
        <div
          style={{
            width: dim.width * scale,
            height: dim.height * scale,
            position: "relative",
            flexShrink: 0,
            margin: zoomMultiplier > 1 ? "auto" : 0,
          }}
        >
          {showGuides && scene.guides.showFrameBorder && (
            <div
              style={{
                position: "absolute",
                top: -24,
                left: 0,
                right: 0,
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                color: "#d8b4fe",
                pointerEvents: "none",
              }}
            >
              <span>{scene.orientation === "portrait" ? "PORTRAIT FRAME" : "LANDSCAPE FRAME"} ({dim.width}×{dim.height})</span>
              <span>Magnet: {magnetEnabled ? "ON" : "OFF"} • SafeZone: {scene.guides.platform.toUpperCase()}</span>
            </div>
          )}

          <div
            style={{
              width: dim.width,
              height: dim.height,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              position: "relative",
              background: showGuides
                ? "repeating-conic-gradient(#1a122e 0% 25%, #0e091b 0% 50%) 50% / 48px 48px"
                : "transparent",
              border: showGuides && scene.guides.showFrameBorder ? "3px solid #a855f7" : "none",
              boxShadow: showGuides ? "0 0 40px rgba(139, 92, 246, 0.25)" : "none",
              overflow: "hidden",
            }}
          >
            {showGuides && scene.guides.showGrid && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  zIndex: 1,
                  backgroundImage:
                    "linear-gradient(to right, rgba(192,132,252,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(192,132,252,0.16) 1px, transparent 1px)",
                  backgroundSize: `${dim.width / 3}px ${dim.height / 3}px`,
                }}
              />
            )}

            {/* Garis panduan magnet saat snap aktif */}
            {interactive && snapGuideX !== null && (
              <div
                style={{
                  position: "absolute",
                  left: Math.min(dim.width - 3, Math.max(0, snapGuideX - 1.5)),
                  top: 0,
                  bottom: 0,
                  width: 3,
                  background: "#22d3ee",
                  boxShadow: "0 0 12px #22d3ee",
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              />
            )}
            {interactive && snapGuideY !== null && (
              <div
                style={{
                  position: "absolute",
                  top: Math.min(dim.height - 3, Math.max(0, snapGuideY - 1.5)),
                  left: 0,
                  right: 0,
                  height: 3,
                  background: "#22d3ee",
                  boxShadow: "0 0 12px #22d3ee",
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              />
            )}

            {scene.layers.map((layer, index) => {
              if (!layer.visible) return null;
              const isSelected = interactive && selectedLayerId === layer.id;
              const zIndex = 10 + index;
              const layerScale = layer.scale || 1;

              return (
                <div
                  key={layer.id}
                  onPointerDown={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    onSelectLayer?.(layer.id);
                    if (layer.locked) return;
                    setInteraction({
                      mode: "move",
                      id: layer.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: layer.x,
                      origY: layer.y,
                      origW: layer.width,
                      origH: layer.height,
                    });
                  }}
                  style={{
                    position: "absolute",
                    left: layer.x,
                    top: layer.y,
                    width: layer.width,
                    height: layer.height,
                    opacity: layer.opacity,
                    zIndex,
                    cursor: interactive ? (layer.locked ? "not-allowed" : "grab") : "default",
                    outline: isSelected
                      ? "3px solid #c084fc"
                      : interactive && layer.kind === "chat"
                        ? "2px dashed rgba(192,132,252,0.55)"
                        : "none",
                    userSelect: "none",
                  }}
                >
                  <div
                    style={{
                      width: `${100 / layerScale}%`,
                      height: `${100 / layerScale}%`,
                      transform: `scale(${layerScale})`,
                      transformOrigin: "top left",
                    }}
                  >
                    {renderLayerContent(layer)}
                  </div>

                  {isSelected && !layer.locked && (
                    <>
                      {HANDLES.map((handle) => (
                        <div
                          key={handle}
                          className={`resize-handle handle-${handle}`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setInteraction({
                              mode: "resize",
                              id: layer.id,
                              handle,
                              startX: e.clientX,
                              startY: e.clientY,
                              origX: layer.x,
                              origY: layer.y,
                              origW: layer.width,
                              origH: layer.height,
                              lockAspect: layer.lockAspect,
                            });
                          }}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}

            {showGuides &&
              safeZones.map((zone) => (
                <div
                  key={zone.id}
                  style={{
                    position: "absolute",
                    left: zone.x,
                    top: zone.y,
                    width: zone.width,
                    height: zone.height,
                    background: zone.color,
                    opacity: scene.guides.opacity,
                    border:
                      zone.kind === "danger"
                        ? "2px dashed rgba(248, 113, 113, 0.85)"
                        : "2px solid rgba(74, 222, 128, 0.55)",
                    pointerEvents: "none",
                    zIndex: 999,
                    display: "flex",
                    alignItems: zone.kind === "danger" ? "flex-start" : "flex-end",
                    justifyContent: "flex-start",
                    padding: 10,
                  }}
                >
                  <span
                    style={{
                      background: "rgba(9, 6, 20, 0.86)",
                      color: zone.kind === "danger" ? "#fca5a5" : "#86efac",
                      border: "1px solid rgba(255,255,255,0.16)",
                      borderRadius: 6,
                      padding: "4px 8px",
                      fontSize: 18,
                      fontWeight: 700,
                    }}
                  >
                    {zone.label}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
