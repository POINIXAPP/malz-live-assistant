import React, { useEffect, useMemo, useRef, useState } from "react";
import { CanvasStage } from "../components/CanvasStage";
import { ChatBubbleBuilder } from "../components/ChatBubbleBuilder";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import {
  ChatMessageItem,
  EditorTab,
  Orientation,
  PlatformSafeZone,
  SceneConfig,
  SceneLayer,
  SyncMessage,
} from "../types/scene";
import {
  clearChatMessages,
  createSyncChannel,
  DEFAULT_CHAT_LAYER,
  fileToOptimizedDataUrl,
  loadChats,
  loadScene,
  pushChatMessage,
  resetAllStorage,
  saveScene,
} from "../utils/storage";
import { deleteVideoBlob, saveVideoBlob } from "../utils/videoDb";

const DUMMY_USERS = [
  { username: "MalzFan_01", badge: "TOP", text: "Gas terus bang, overlay-nya rapi!" },
  { username: "Asel_SF", badge: "MOD", text: "Cek posisi chat jangan nutupin killfeed." },
  { username: "Nadia_Grt", badge: "VIP", text: "Komentar panjang nih buat ngetes wrap bubble di canvas live." },
];

export const EditorPage: React.FC = () => {
  const channelRef = useRef<BroadcastChannel | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<EditorTab>("setup");
  const [scene, setScene] = useState<SceneConfig>(() => loadScene());
  const [chats, setChats] = useState<ChatMessageItem[]>(() => loadChats());
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [simIndex, setSimIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<"portrait" | "landscape" | "chat" | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sourceModal, setSourceModal] = useState<null | "video" | "embed" | "text">(null);
  const [modalTitle, setModalTitle] = useState("");
  const [modalValue, setModalValue] = useState("");

  useEffect(() => {
    const ch = createSyncChannel();
    channelRef.current = ch;
    if (!ch) return;
    const onMsg = (ev: MessageEvent<SyncMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "CHAT_PUSH") setChats((prev) => [...prev, msg.payload].slice(-30));
      else if (msg.type === "CHAT_CLEAR") setChats([]);
    };
    ch.addEventListener("message", onMsg);
    return () => {
      ch.removeEventListener("message", onMsg);
      ch.close();
    };
  }, []);

  const commitScene = (next: SceneConfig) => {
    const normalized: SceneConfig = { ...next, version: 6 };
    setScene(normalized);
    const res = saveScene(normalized, channelRef.current);
    setStatusError(!res.ok && res.error ? res.error : null);
  };

  const patchLayer = (id: string, patch: Partial<SceneLayer>) => {
    commitScene({
      ...scene,
      layers: scene.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const selectedLayer = useMemo(
    () => scene.layers.find((l) => l.id === selectedLayerId) ?? null,
    [scene.layers, selectedLayerId]
  );

  const layersTopDown = useMemo(
    () => scene.layers.map((layer, idx) => ({ layer, idx })).reverse(),
    [scene.layers]
  );

  const moveLayerOrder = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index + 1 : index - 1;
    if (target < 0 || target >= scene.layers.length) return;
    const nextLayers = [...scene.layers];
    [nextLayers[index], nextLayers[target]] = [nextLayers[target], nextLayers[index]];
    commitScene({ ...scene, layers: nextLayers });
  };

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    let working = scene;
    for (const file of files) {
      try {
        const src = await fileToOptimizedDataUrl(file, 1080, 0.85);
        const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        working = {
          ...working,
          layers: [
            ...working.layers,
            {
              id,
              kind: "image",
              name: file.name,
              src,
              x: 90,
              y: 280,
              width: 380,
              height: 220,
              scale: 1,
              lockAspect: true,
              chromaKey: { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 },
              opacity: 1,
              visible: true,
              locked: false,
            },
          ],
        };
        setSelectedLayerId(id);
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : "Gagal upload gambar.");
      }
    }
    commitScene(working);
    e.target.value = "";
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `vid_${Date.now()}`;
    try {
      await saveVideoBlob(id, file);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Gagal menyimpan video ke IndexedDB.");
      e.target.value = "";
      return;
    }
    commitScene({
      ...scene,
      layers: [
        ...scene.layers,
        {
          id,
          kind: "video",
          name: file.name,
          src: `idb://${id}`,
          loop: true,
          muted: true,
          volume: 1,
          chromaKey: { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 },
          x: 90,
          y: 320,
          width: 640,
          height: 360,
          scale: 1,
          lockAspect: true,
          opacity: 1,
          visible: true,
          locked: false,
        },
      ],
    });
    setSelectedLayerId(id);
    e.target.value = "";
  };

  const submitSourceModal = () => {
    if (!sourceModal) return;
    const id = `${sourceModal}_${Date.now()}`;
    if (sourceModal === "embed") {
      commitScene({
        ...scene,
        layers: [
          ...scene.layers,
          {
            id,
            kind: "embed",
            name: modalTitle.trim() || "Browser Link",
            url: modalValue.trim() || "https://example.com",
            x: 100,
            y: 320,
            width: 600,
            height: 340,
            scale: 1,
            lockAspect: false,
            opacity: 1,
            visible: true,
            locked: false,
          },
        ],
      });
    } else if (sourceModal === "text") {
      commitScene({
        ...scene,
        layers: [
          ...scene.layers,
          {
            id,
            kind: "text",
            name: modalTitle.trim() || "Banner Teks",
            text: modalValue || "LIVE NOW",
            textColor: "#faf5ff",
            textSize: 42,
            x: 100,
            y: 260,
            width: 520,
            height: 90,
            scale: 1,
            lockAspect: false,
            opacity: 1,
            visible: true,
            locked: false,
          },
        ],
      });
    } else if (sourceModal === "video") {
      const cleanUrl = modalValue.trim();
      if (!cleanUrl || cleanUrl === "https://") {
        setStatusError("Masukkan URL video (.mp4 / .webm) yang valid.");
        return;
      }
      commitScene({
        ...scene,
        layers: [
          ...scene.layers,
          {
            id,
            kind: "video",
            name: modalTitle.trim() || "Video URL",
            src: cleanUrl,
            loop: true,
            muted: true,
            x: 90,
            y: 320,
            width: 640,
            height: 360,
            scale: 1,
            lockAspect: true,
            opacity: 1,
            visible: true,
            locked: false,
          },
        ],
      });
    }
    setSelectedLayerId(id);
    setSourceModal(null);
    setModalTitle("");
    setModalValue("");
  };

  const handleSimulateChat = () => {
    const sample = DUMMY_USERS[simIndex % DUMMY_USERS.length];
    setSimIndex((i) => i + 1);
    const item: ChatMessageItem = {
      id: `msg_${Date.now()}`,
      username: sample.username,
      badgeText: sample.badge,
      message: sample.text,
      avatarUrl:
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="#7c3aed"/><text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="32" font-family="sans-serif">${sample.username[0]}</text></svg>`
        ),
      createdAt: Date.now(),
    };
    setChats(pushChatMessage(item, 30, channelRef.current));
  };

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const portraitRenderUrl = `${baseUrl}#/render/portrait`;
  const landscapeRenderUrl = `${baseUrl}#/render/landscape`;
  const activeRenderHref = `#/render/${scene.orientation}`;
  const chatUrl = `${baseUrl}#/chat`;

  const copyLink = async (url: string, key: "portrait" | "landscape" | "chat") => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {}
  };

  const badgeClass = (kind: SceneLayer["kind"]) => {
    if (kind === "chat") return "badge-kind chat";
    if (kind === "video") return "badge-kind video";
    if (kind === "embed") return "badge-kind embed";
    return "badge-kind";
  };

  return (
    <div className="app-frame">
      <header className="global-header">
        <div className="brand-wrap">
          <img src="./assets/logo-mz-symbol.png" alt="MZ" className="brand-logo-img" />
          <div>
            <div className="brand-title">MalzLiveAssistant</div>
            <div className="brand-sub">Save Once. Stream Anywhere.</div>
          </div>
        </div>

        <div className="mode-tabs">
          <button className={`mode-tab ${activeTab === "setup" ? "active" : ""}`} onClick={() => setActiveTab("setup")}>
            Setup Live (OBS Mode)
          </button>
          <button className={`mode-tab ${activeTab === "chat" ? "active" : ""}`} onClick={() => setActiveTab("chat")}>
            Editor Live Chat
          </button>
        </div>

        <div className="header-actions">
          <select
            value={scene.orientation}
            onChange={(e) => {
              const nextOri = e.target.value as Orientation;
              const nextScene = loadScene(nextOri);
              setSelectedLayerId(null);
              commitScene(nextScene);
            }}
            style={{ background: "#120b24", color: "#f3e8ff", border: "1px solid rgba(168,85,247,0.35)", borderRadius: 7, padding: "6px 8px", fontSize: 12 }}
          >
            <option value="portrait">Portrait (1080×1920)</option>
            <option value="landscape">Landscape (1920×1080)</option>
          </select>
          <button className="btn" onClick={handleSimulateChat}>Simulasi Chat</button>
          <button className="btn" onClick={() => { clearChatMessages(channelRef.current); setChats([]); }}>Clear Chat</button>
          <button
            className="btn"
            onClick={() => {
              const blob = new Blob([JSON.stringify(scene, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "malz-scene.json";
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export
          </button>
          <button className="btn" onClick={() => importInputRef.current?.click()}>Import</button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const parsed = JSON.parse(await file.text()) as Partial<SceneConfig>;
                commitScene({
                  ...scene,
                  ...parsed,
                  orientation: parsed.orientation === "landscape" ? "landscape" : scene.orientation,
                  version: 6,
                  layers: Array.isArray(parsed.layers) ? parsed.layers : scene.layers,
                  guides: { ...scene.guides, ...parsed.guides },
                  chatTemplate: {
                    ...scene.chatTemplate,
                    ...parsed.chatTemplate,
                    elements: {
                      ...scene.chatTemplate.elements,
                      ...parsed.chatTemplate?.elements,
                    },
                  },
                });
              } catch {
                setStatusError("File JSON tidak valid.");
              }
              e.target.value = "";
            }}
          />
          <a className="btn btn-primary" href={activeRenderHref} target="_blank" rel="noreferrer">Buka Render {scene.orientation === "landscape" ? "Landscape" : "Portrait"}</a>
        </div>
      </header>

      {statusError && (
        <div className="status-banner">
          <span>{statusError}</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="btn btn-danger" onClick={() => { resetAllStorage(); window.location.reload(); }}>Reset Storage</button>
            <button className="btn" onClick={() => setStatusError(null)}>Tutup</button>
          </div>
        </div>
      )}

      {activeTab === "setup" ? (
        <div className="studio-body">
          <main className="stage-pane glass-card">
            <CanvasStage
              scene={scene}
              selectedLayerId={selectedLayerId}
              interactive
              showGuides
              onSelectLayer={setSelectedLayerId}
              onUpdateLayer={patchLayer}
              renderChatOverlay={() => <ChatStreamOverlay template={scene.chatTemplate} messages={chats} />}
            />
          </main>

          <section className="studio-dock glass-card">
            <div className="dock-section">
              <div className="dock-header">
                <div className="section-title" style={{ margin: 0 }}>Sources / Layers (Atas → Bawah)</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <label className="btn btn-primary">
                    + Gambar
                    <input type="file" accept="image/*,.jpg,.jpeg,.png,.webp" multiple hidden onChange={handleUploadImages} />
                  </label>
                  <label className="btn">
                    + Video File
                    <input type="file" accept="video/mp4,video/webm" hidden onChange={handleUploadVideoFile} />
                  </label>
                  <button className="btn" onClick={() => { setSourceModal("video"); setModalTitle("Video URL"); setModalValue("https://"); }}>+ Video URL</button>
                  <button className="btn" onClick={() => { setSourceModal("embed"); setModalTitle("Browser Link"); setModalValue(""); }}>+ Link/Embed</button>
                  <button className="btn" onClick={() => { setSourceModal("text"); setModalTitle("Banner Teks"); setModalValue("LIVE NOW"); }}>+ Teks</button>
                  <button
                    className="btn"
                    onClick={() => {
                      if (!scene.layers.some((l) => l.kind === "chat")) {
                        commitScene({ ...scene, layers: [...scene.layers, DEFAULT_CHAT_LAYER] });
                      }
                      setSelectedLayerId(DEFAULT_CHAT_LAYER.id);
                    }}
                  >
                    + Live Chat
                  </button>
                </div>
              </div>

              {layersTopDown.map(({ layer, idx }) => (
                <div
                  key={layer.id}
                  className={`obs-layer-row ${selectedLayerId === layer.id ? "active" : ""}`}
                  onClick={() => setSelectedLayerId(layer.id)}
                >
                  <div className="obs-layer-name">
                    <span className={badgeClass(layer.kind)}>{layer.kind.toUpperCase()}</span>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{layer.name}</span>
                  </div>
                  <div className="obs-controls" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="icon-btn" disabled={idx === scene.layers.length - 1} onClick={() => moveLayerOrder(idx, "up")}>▲</button>
                    <button type="button" className="icon-btn" disabled={idx === 0} onClick={() => moveLayerOrder(idx, "down")}>▼</button>
                    <button type="button" className={`icon-btn ${!layer.visible ? "active" : ""}`} onClick={() => patchLayer(layer.id, { visible: !layer.visible })}>{layer.visible ? "👁" : "🚫"}</button>
                    <button type="button" className={`icon-btn ${layer.locked ? "active" : ""}`} onClick={() => patchLayer(layer.id, { locked: !layer.locked })}>{layer.locked ? "🔒" : "🔓"}</button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => {
                        if (layer.kind === "video" && layer.src?.startsWith("idb://")) {
                          deleteVideoBlob(layer.src.slice(6)).catch(() => {});
                        }
                        commitScene({ ...scene, layers: scene.layers.filter((l) => l.id !== layer.id) });
                        if (selectedLayerId === layer.id) setSelectedLayerId(null);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="dock-section">
              <div className="section-title">Safe Zone Guide</div>
              <div className="safezone-card">
                <div className="field" style={{ marginBottom: 8 }}>
                  <select
                    value={scene.guides.platform}
                    onChange={(e) => commitScene({ ...scene, guides: { ...scene.guides, platform: e.target.value as PlatformSafeZone } })}
                  >
                    <option value="tiktok">TikTok LIVE</option>
                    <option value="youtube">YouTube Live</option>
                    <option value="both">TikTok + YouTube</option>
                    <option value="none">Nonaktif</option>
                  </select>
                </div>
                <label style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
                  <input type="checkbox" checked={scene.guides.showFrameBorder} onChange={(e) => commitScene({ ...scene, guides: { ...scene.guides, showFrameBorder: e.target.checked } })} />
                  Bingkai Kanvas
                </label>
                <label style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
                  <input type="checkbox" checked={scene.guides.showGrid} onChange={(e) => commitScene({ ...scene, guides: { ...scene.guides, showGrid: e.target.checked } })} />
                  Grid 3×3
                </label>
                <div className="legend-row"><span className="legend-swatch" style={{ background: "rgba(239,68,68,0.55)" }} /><span>Area UI bawaan</span></div>
                <div className="legend-row"><span className="legend-swatch" style={{ background: "rgba(74,222,128,0.45)" }} /><span>Safe zone</span></div>
              </div>
            </div>
          </section>

          <aside className="studio-inspector glass-card">
            <div className="section-title">Link Output Portrait (1080×1920)</div>
            <div className="link-box" style={{ marginBottom: 10 }}>
              <input value={portraitRenderUrl} readOnly />
              <button className="btn" onClick={() => copyLink(portraitRenderUrl, "portrait")}>{copiedKey === "portrait" ? "Copied" : "Copy"}</button>
            </div>
            <div className="section-title">Link Output Landscape (1920×1080)</div>
            <div className="link-box" style={{ marginBottom: 12 }}>
              <input value={landscapeRenderUrl} readOnly />
              <button className="btn" onClick={() => copyLink(landscapeRenderUrl, "landscape")}>{copiedKey === "landscape" ? "Copied" : "Copy"}</button>
            </div>

            <div className="section-title">Properti Source Terpilih</div>
            {!selectedLayer ? (
              <div style={{ fontSize: 12, color: "#c4b5fd" }}>
                Klik salah satu layer di kanvas atau di daftar Sources. Tarik 8 titik sudut/sisi untuk resize bebas.
              </div>
            ) : (
              <>
                <div className="field">
                  <label>Nama Source</label>
                  <input value={selectedLayer.name} onChange={(e) => patchLayer(selectedLayer.id, { name: e.target.value })} />
                </div>
                <div className="row-2">
                  <div className="field"><label>X</label><input type="number" value={selectedLayer.x} onChange={(e) => patchLayer(selectedLayer.id, { x: Number(e.target.value) || 0 })} /></div>
                  <div className="field"><label>Y</label><input type="number" value={selectedLayer.y} onChange={(e) => patchLayer(selectedLayer.id, { y: Number(e.target.value) || 0 })} /></div>
                </div>
                <div className="row-2">
                  <div className="field"><label>Lebar</label><input type="number" value={selectedLayer.width} onChange={(e) => patchLayer(selectedLayer.id, { width: Number(e.target.value) || 40 })} /></div>
                  <div className="field"><label>Tinggi</label><input type="number" value={selectedLayer.height} onChange={(e) => patchLayer(selectedLayer.id, { height: Number(e.target.value) || 40 })} /></div>
                </div>
                <div className="field">
                  <label>Scale ({Math.round((selectedLayer.scale || 1) * 100)}%)</label>
                  <input type="range" min={0.25} max={2.5} step={0.05} value={selectedLayer.scale || 1} onChange={(e) => patchLayer(selectedLayer.id, { scale: Number(e.target.value) })} />
                </div>
                <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 8 }}>
                  <input type="checkbox" checked={selectedLayer.lockAspect} onChange={(e) => patchLayer(selectedLayer.id, { lockAspect: e.target.checked })} />
                  Kunci Rasio Aspek (atau tahan Shift)
                </label>
                <div className="field">
                  <label>Opacity ({Math.round(selectedLayer.opacity * 100)}%)</label>
                  <input type="range" min={0.1} max={1} step={0.05} value={selectedLayer.opacity} onChange={(e) => patchLayer(selectedLayer.id, { opacity: Number(e.target.value) })} />
                </div>
                {selectedLayer.kind === "video" && (
                  <div className="control-card">
                    <div className="section-title" style={{ marginBottom: 6 }}>Audio Video</div>
                    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 8 }}>
                      <input
                        type="checkbox"
                        checked={selectedLayer.muted ?? true}
                        onChange={(e) => patchLayer(selectedLayer.id, { muted: e.target.checked })}
                      />
                      Mute Audio
                    </label>
                    <div className="field" style={{ marginBottom: 6 }}>
                      <label>Volume ({Math.round((selectedLayer.volume ?? 1) * 100)}%)</label>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        disabled={selectedLayer.muted ?? true}
                        value={selectedLayer.volume ?? 1}
                        onChange={(e) => patchLayer(selectedLayer.id, { volume: Number(e.target.value) })}
                      />
                    </div>
                    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={selectedLayer.loop ?? true}
                        onChange={(e) => patchLayer(selectedLayer.id, { loop: e.target.checked })}
                      />
                      Loop Video
                    </label>
                  </div>
                )}
                {(selectedLayer.kind === "image" || selectedLayer.kind === "video") && (
                  <div className="control-card">
                    <div className="section-title" style={{ marginBottom: 6 }}>Chroma Key (Green Screen)</div>
                    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginBottom: 8 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedLayer.chromaKey?.enabled)}
                        onChange={(e) =>
                          patchLayer(selectedLayer.id, {
                            chromaKey: {
                              enabled: e.target.checked,
                              color: selectedLayer.chromaKey?.color || "#00ff00",
                              similarity: selectedLayer.chromaKey?.similarity ?? 0.35,
                              smoothness: selectedLayer.chromaKey?.smoothness ?? 0.12,
                            },
                          })
                        }
                      />
                      Aktifkan Hapus Background
                    </label>
                    {selectedLayer.chromaKey?.enabled && (
                      <>
                        <div className="field" style={{ marginBottom: 6 }}>
                          <label>Warna Key (default Hijau)</label>
                          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            <input
                              type="color"
                              value={selectedLayer.chromaKey.color || "#00ff00"}
                              onChange={(e) =>
                                patchLayer(selectedLayer.id, {
                                  chromaKey: { ...selectedLayer.chromaKey!, color: e.target.value },
                                })
                              }
                              style={{ width: 42, height: 28, padding: 2 }}
                            />
                            <input
                              value={selectedLayer.chromaKey.color || "#00ff00"}
                              onChange={(e) =>
                                patchLayer(selectedLayer.id, {
                                  chromaKey: { ...selectedLayer.chromaKey!, color: e.target.value },
                                })
                              }
                              style={{ flex: 1 }}
                            />
                          </div>
                        </div>
                        <div className="field" style={{ marginBottom: 6 }}>
                          <label>Similarity ({Math.round((selectedLayer.chromaKey.similarity ?? 0.35) * 100)}%)</label>
                          <input
                            type="range"
                            min={0.05}
                            max={0.85}
                            step={0.01}
                            value={selectedLayer.chromaKey.similarity ?? 0.35}
                            onChange={(e) =>
                              patchLayer(selectedLayer.id, {
                                chromaKey: { ...selectedLayer.chromaKey!, similarity: Number(e.target.value) },
                              })
                            }
                          />
                        </div>
                        <div className="field" style={{ marginBottom: 2 }}>
                          <label>Smoothness ({Math.round((selectedLayer.chromaKey.smoothness ?? 0.12) * 100)}%)</label>
                          <input
                            type="range"
                            min={0.01}
                            max={0.5}
                            step={0.01}
                            value={selectedLayer.chromaKey.smoothness ?? 0.12}
                            onChange={(e) =>
                              patchLayer(selectedLayer.id, {
                                chromaKey: { ...selectedLayer.chromaKey!, smoothness: Number(e.target.value) },
                              })
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
                {selectedLayer.kind === "embed" && (
                  <div className="field"><label>URL Embed</label><input value={selectedLayer.url || ""} onChange={(e) => patchLayer(selectedLayer.id, { url: e.target.value })} /></div>
                )}
                {selectedLayer.kind === "text" && (
                  <div className="field"><label>Isi Teks</label><textarea rows={2} value={selectedLayer.text || ""} onChange={(e) => patchLayer(selectedLayer.id, { text: e.target.value })} /></div>
                )}
                {selectedLayer.kind === "chat" && (
                  <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={() => setActiveTab("chat")}>
                    Buka Editor Live Chat
                  </button>
                )}
              </>
            )}
          </aside>
        </div>
      ) : (
        <div className="chat-editor-body">
          <aside className="chat-editor-sidebar glass-card">
            <ChatBubbleBuilder
              template={scene.chatTemplate}
              onChange={(nextTemplate) => commitScene({ ...scene, chatTemplate: nextTemplate })}
              onError={(msg) => setStatusError(msg)}
            />
          </aside>
          <main className="chat-editor-preview glass-card">
            <div>
              <div className="section-title">Link Input Khusus Live Chat (Browser Source)</div>
              <div className="link-box">
                <input value={chatUrl} readOnly />
                <button className="btn btn-primary" onClick={() => copyLink(chatUrl, "chat")}>{copiedKey === "chat" ? "Copied!" : "Copy Link Chat"}</button>
                <a className="btn" href="#/chat" target="_blank" rel="noreferrer">Buka Tab</a>
              </div>
            </div>
            <div>
              <div className="section-title">Live Preview Hasil Custom Bubble</div>
              <div className="preview-card">
                <ChatStreamOverlay template={scene.chatTemplate} messages={chats} />
              </div>
            </div>
          </main>
        </div>
      )}

      {sourceModal && (
        <div className="modal-backdrop" onClick={() => setSourceModal(null)}>
          <div className="modal-card glass-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">
              {sourceModal === "video" ? "Tambah Video URL" : sourceModal === "embed" ? "Tambah Link / Embed" : "Tambah Teks Overlay"}
            </div>
            <div className="field">
              <label>Nama Source</label>
              <input value={modalTitle} onChange={(e) => setModalTitle(e.target.value)} />
            </div>
            <div className="field">
              <label>{sourceModal === "text" ? "Isi Teks" : "URL (.mp4 / .webm / widget)"}</label>
              <input value={modalValue} onChange={(e) => setModalValue(e.target.value)} placeholder={sourceModal === "text" ? "LIVE NOW" : "https://..."} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button className="btn" onClick={() => setSourceModal(null)}>Batal</button>
              <button className="btn btn-primary" onClick={submitSourceModal}>Tambahkan</button>
            </div>
          </div>
        </div>
      )}

      <footer className="app-footer">
        <span>MalzLiveAssistant • Your Streaming Setup, Always Ready</span>
        <span>Tip: Drag 8 handle untuk resize • Tahan Shift untuk lock ratio</span>
      </footer>
    </div>
  );
};