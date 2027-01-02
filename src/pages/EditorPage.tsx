import React, { useEffect, useMemo, useRef, useState } from "react";
import { CanvasStage } from "../components/CanvasStage";
import { ChatBubbleBuilder } from "../components/ChatBubbleBuilder";
import { ChatStreamOverlay } from "../components/ChatStreamOverlay";
import { Icon, IconName } from "../components/Icons";
import { LayerInspectorExtras } from "../components/LayerInspectorExtras";
import { TikTokChatPanel } from "../components/TikTokChatPanel";
import { planLabel } from "../utils/license";
import { useViewMode, ViewMode } from "../utils/useViewMode";
import { OwnerPanelModal } from "../components/OwnerPanelModal";
import { isFirebaseConfigured } from "../lib/firebase";
import {
  clearUserChat,
  pushUserChat,
  saveUserScene,
  subscribeUserChats,
  subscribeUserScene,
} from "../services/cloudService";
import { uploadUserAsset } from "../services/mediaService";
import {
  ChatMessageItem,
  EditorTab,
  Orientation,
  PlatformSafeZone,
  SceneConfig,
  SceneLayer,
  SyncMessage,
  UserProfile,
} from "../types/scene";
import {
  clearChatMessages,
  createDefaultScene,
  createSyncChannel,
  DEFAULT_CHAT_LAYER,
  fileToOptimizedDataUrl,
  loadChats,
  loadScene,
  ORIENTATION_DIMENSIONS,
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

interface EditorPageProps {
  userProfile?: UserProfile;
  onLogout?: () => void;
}

export const EditorPage: React.FC<EditorPageProps> = ({ userProfile, onLogout }) => {
  const channelRef = useRef<BroadcastChannel | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSceneRef = useRef<SceneConfig | null>(null);

  const uid = userProfile?.uid || null;
  const isCloud = Boolean(uid && isFirebaseConfigured);

  const [activeTab, setActiveTab] = useState<EditorTab>("setup");
  const [scene, setScene] = useState<SceneConfig>(() =>
    isCloud ? createDefaultScene("portrait") : loadScene()
  );
  const [chats, setChats] = useState<ChatMessageItem[]>(() => (isCloud ? [] : loadChats()));
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [simIndex, setSimIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<"portrait" | "landscape" | "chat" | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [uploadingText, setUploadingText] = useState<string | null>(null);
  const [magnetEnabled, setMagnetEnabled] = useState(true);
  const [showOwnerPanel, setShowOwnerPanel] = useState(false);
  const [sourceModal, setSourceModal] = useState<null | "video" | "embed" | "text">(null);
  const [modalTitle, setModalTitle] = useState("");
  const [modalValue, setModalValue] = useState("");
  const [cloudReady, setCloudReady] = useState(!isCloud);
  const { viewMode, setViewMode, mobile } = useViewMode();
  const [mobileTab, setMobileTab] = useState<"canvas" | "source" | "props" | "link">("canvas");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");

  // Selalu berisi scene terbaru, juga setelah proses upload yang lama
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const applyScene = (next: SceneConfig) => {
    sceneRef.current = next;
    setScene(next);
  };

  const flushSave = () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const pending = pendingSceneRef.current;
    pendingSceneRef.current = null;
    if (!pending || !uid) return;
    saveUserScene(uid, pending)
      .then(() => {
        if (!pendingSceneRef.current) setSaveState("saved");
      })
      .catch((err) => {
        setSaveState("error");
        setStatusError(err instanceof Error ? err.message : "Gagal menyimpan ke cloud.");
      });
  };

  // Cegah tab ditutup sebelum perubahan tersimpan
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveState === "saved" || !isCloud) return;
      flushSave();
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  });

  useEffect(() => {
    if (isCloud && uid) {
      const orientation = scene.orientation;
      setCloudReady(false);
      const unsubScene = subscribeUserScene(
        uid,
        orientation,
        (cloudScene) => {
          // Jangan timpa perubahan lokal yang belum terkirim
          if (pendingSceneRef.current) return;
          const next = cloudScene ?? createDefaultScene(orientation);
          applyScene(next);
          setCloudReady(true);
          if (!cloudScene) {
            saveUserScene(uid, next).catch((err) => {
              setSaveState("error");
              setStatusError(err.message);
            });
          }
        },
        (err) => {
          setSaveState("error");
          setStatusError(`Gagal membaca cloud: ${err.message}. Cek Firestore Rules.`);
        }
      );
      const unsubChat = subscribeUserChats(uid, setChats);
      return () => {
        flushSave();
        unsubScene();
        unsubChat();
      };
    }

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
  }, [isCloud, uid, scene.orientation]);

  const commitScene = (change: SceneConfig | ((current: SceneConfig) => SceneConfig)) => {
    const next = typeof change === "function" ? change(sceneRef.current) : change;
    const normalized: SceneConfig = { ...next, version: 6 };
    applyScene(normalized);

    if (isCloud && uid) {
      setSaveState("saving");
      pendingSceneRef.current = normalized;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(flushSave, 300);
      return;
    }

    const res = saveScene(normalized, channelRef.current);
    setStatusError(!res.ok && res.error ? res.error : null);
  };

  const patchLayer = (id: string, patch: Partial<SceneLayer>) => {
    commitScene((current) => ({
      ...current,
      layers: current.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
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

  /** Ukuran awal layer mengikuti rasio asli media */
  const fitSize = (w: number, h: number, max: number, fallback: [number, number]) => {
    if (!w || !h) return { width: fallback[0], height: fallback[1] };
    const k = Math.min(1, max / Math.max(w, h));
    return { width: Math.round(w * k), height: Math.round(h * k) };
  };

  const addLayer = (layer: SceneLayer) => {
    commitScene((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const layerDefaults = {
    scale: 1,
    lockAspect: true,
    opacity: 1,
    visible: true,
    locked: false,
  };

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    for (const file of Array.from(input.files || [])) {
      try {
        let src: string;
        let storagePath: string | undefined;
        let size = { width: 380, height: 220 };
        if (isCloud && uid) {
          setUploadingText(`Mengupload ${file.name}...`);
          const res = await uploadUserAsset(uid, file, "images", (p) =>
            setUploadingText(`Mengupload ${file.name}... ${p}%`)
          );
          src = res.url;
          storagePath = res.publicId;
          size = fitSize(res.width, res.height, 600, [380, 220]);
        } else {
          src = await fileToOptimizedDataUrl(file, 1080, 0.85);
        }
        addLayer({
          ...layerDefaults,
          ...size,
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: "image",
          name: file.name,
          src,
          storagePath,
          x: 90,
          y: 280,
          chromaKey: { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 },
        });
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : "Gagal upload gambar.");
      } finally {
        setUploadingText(null);
      }
    }
    input.value = "";
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const id = `vid_${Date.now()}`;
    try {
      let src: string;
      let storagePath: string | undefined;
      let size = { width: 640, height: 360 };
      if (isCloud && uid) {
        setUploadingText(`Mengupload video ${file.name}...`);
        const res = await uploadUserAsset(uid, file, "videos", (p) =>
          setUploadingText(`Mengupload video ${file.name}... ${p}%`)
        );
        src = res.url;
        storagePath = res.publicId;
        size = fitSize(res.width, res.height, 720, [640, 360]);
      } else {
        await saveVideoBlob(id, file);
        src = `idb://${id}`;
      }
      addLayer({
        ...layerDefaults,
        ...size,
        id,
        kind: "video",
        name: file.name,
        src,
        storagePath,
        loop: true,
        muted: true,
        volume: 1,
        chromaKey: { enabled: false, color: "#00ff00", similarity: 0.35, smoothness: 0.12 },
        x: 90,
        y: 320,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Gagal menyimpan video.");
    } finally {
      setUploadingText(null);
      input.value = "";
    }
  };

  const handleBubbleUpload = async (file: File) => {
    const res = await uploadUserAsset(uid!, file, "bubble");
    return res.url;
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
    if (isCloud && uid) {
      pushUserChat(uid, item).catch(() => {});
    } else {
      setChats(pushChatMessage(item, 30, channelRef.current));
    }
  };

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const uidQuery = uid ? `?uid=${uid}` : "";
  const portraitRenderUrl = `${baseUrl}#/render/portrait${uidQuery}`;
  const landscapeRenderUrl = `${baseUrl}#/render/landscape${uidQuery}`;
  const activeRenderHref = `#/render/${scene.orientation}${uidQuery}`;
  const chatUrl = `${baseUrl}#/chat${uidQuery}`;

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

  const syncLabel = !isCloud
    ? "Mode Lokal"
    : saveState === "error"
      ? "Gagal tersimpan"
      : !cloudReady
        ? "Memuat cloud..."
        : saveState === "saving"
          ? "Menyimpan..."
          : "Tersimpan di cloud";
  const syncTone = !isCloud ? "offline" : saveState === "error" ? "error" : !cloudReady || saveState === "saving" ? "busy" : "ok";

  const sourceButtons: { icon: IconName; label: string; run: () => void }[] = [
    { icon: "globe", label: "Video URL", run: () => { setSourceModal("video"); setModalTitle("Video URL"); setModalValue("https://"); } },
    { icon: "link", label: "Link/Embed", run: () => { setSourceModal("embed"); setModalTitle("Browser Link"); setModalValue(""); } },
    { icon: "text", label: "Teks", run: () => { setSourceModal("text"); setModalTitle("Banner Teks"); setModalValue("LIVE NOW"); } },
    {
      icon: "chat",
      label: "Live Chat",
      run: () => {
        commitScene((current) =>
          current.layers.some((l) => l.kind === "chat")
            ? current
            : { ...current, layers: [...current.layers, DEFAULT_CHAT_LAYER] }
        );
        setSelectedLayerId(DEFAULT_CHAT_LAYER.id);
      },
    },
  ];

  return (
    <div className={`app-frame ${mobile ? "mobile" : ""}`}>
      <header className="global-header">
        <div className="brand-wrap">
          <img src="./assets/logo-mz-symbol.png" alt="MZ" className="brand-logo-img" />
          <div>
            <div className="brand-title">MalzLive<span>Assistant</span></div>
            <div className="brand-sub">
              {userProfile ? `${userProfile.displayName} • ${userProfile.role === "owner" ? "OWNER" : planLabel(userProfile)}` : "Local Mode"}
            </div>
          </div>
        </div>

        <div className="mode-tabs">
          <button className={`mode-tab ${activeTab === "setup" ? "active" : ""}`} onClick={() => setActiveTab("setup")}>
            <Icon name="live" /> Setup Live (OBS Mode)
          </button>
          <button className={`mode-tab ${activeTab === "chat" ? "active" : ""}`} onClick={() => setActiveTab("chat")}>
            <Icon name="chat" /> Editor Live Chat
          </button>
          {isCloud && (
            <a className="mode-tab" href="#/sounds">
              <Icon name="play" /> Soundboard
            </a>
          )}
        </div>

        <div className="header-actions">
          <select className="select" value={viewMode} title="Tampilan" onChange={(e) => setViewMode(e.target.value as ViewMode)}>
            <option value="auto">Tampilan: Otomatis</option>
            <option value="desktop">Mode Desktop</option>
            <option value="android">Mode Android</option>
          </select>
          <select
            className="select"
            value={scene.orientation}
            onChange={(e) => {
              const nextOri = e.target.value as Orientation;
              setSelectedLayerId(null);
              if (isCloud) {
                flushSave();
                setCloudReady(false);
                applyScene(createDefaultScene(nextOri));
              } else {
                commitScene(loadScene(nextOri));
              }
            }}
          >
            <option value="portrait">Portrait (1080×1920)</option>
            <option value="landscape">Landscape (1920×1080)</option>
          </select>
          <button className={`btn ${magnetEnabled ? "btn-toggle-on" : ""}`} onClick={() => setMagnetEnabled((m) => !m)}>
            <Icon name="magnet" /> Magnet {magnetEnabled ? "ON" : "OFF"}
          </button>
          <button className="btn" onClick={handleSimulateChat}>
            <Icon name="play" /> Simulasi Chat
          </button>
          <button
            className="btn"
            onClick={() => {
              if (isCloud && uid) clearUserChat(uid).catch((err) => setStatusError(err.message));
              else {
                clearChatMessages(channelRef.current);
                setChats([]);
              }
            }}
          >
            <Icon name="trash" /> Clear Chat
          </button>
          {userProfile?.role === "owner" && (
            <button className="btn" onClick={() => setShowOwnerPanel(true)}>
              <Icon name="users" /> Kelola Akun
            </button>
          )}
          <a className="btn btn-primary" href={activeRenderHref} target="_blank" rel="noreferrer">
            <Icon name="rocket" /> Buka Render
          </a>
          {onLogout && (
            <button className="btn btn-danger" onClick={() => { flushSave(); onLogout(); }} title="Logout">
              <Icon name="logout" /> Logout
            </button>
          )}
        </div>
      </header>

      {uploadingText && (
        <div className="status-banner info">
          <span>{uploadingText}</span>
        </div>
      )}

      {statusError && (
        <div className="status-banner">
          <span>{statusError}</span>
          <div style={{ display: "flex", gap: 6 }}>
            {!isCloud && (
              <button className="btn btn-danger" onClick={() => { resetAllStorage(); window.location.reload(); }}>Reset Storage</button>
            )}
            <button className="btn" onClick={() => setStatusError(null)}>Tutup</button>
          </div>
        </div>
      )}

      {activeTab === "setup" ? (
        <div className={`studio-body ${cloudReady ? "" : "is-loading"}`} data-tab={mobileTab}>
          <aside className="studio-dock glass-card">
            <div className="panel-title">
              <Icon name="layers" /> Sources / Layers <small>atas → bawah</small>
            </div>
            <div className="source-grid">
              <label className="btn btn-primary">
                <Icon name="image" /> Gambar
                <input type="file" accept="image/*,.jpg,.jpeg,.png,.webp" multiple hidden onChange={handleUploadImages} />
              </label>
              <label className="btn">
                <Icon name="video" /> Video File
                <input type="file" accept="video/mp4,video/webm" hidden onChange={handleUploadVideoFile} />
              </label>
              {sourceButtons.map((b) => (
                <button key={b.label} className="btn" onClick={b.run}>
                  <Icon name={b.icon} /> {b.label}
                </button>
              ))}
            </div>

            <div className="layer-list">
              {layersTopDown.length === 0 && <div className="hint">Belum ada source. Tambahkan lewat tombol di atas.</div>}
              {layersTopDown.map(({ layer, idx }) => (
                <div
                  key={layer.id}
                  className={`obs-layer-row ${selectedLayerId === layer.id ? "active" : ""}`}
                  onClick={() => setSelectedLayerId(layer.id)}
                >
                  <div className="obs-layer-name" title={layer.name}>
                    <span className={badgeClass(layer.kind)}>{layer.kind.toUpperCase()}</span>
                    <span className="ellipsis">{layer.name}</span>
                  </div>
                  <div className="obs-controls" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="icon-btn" title="Naikkan" disabled={idx === scene.layers.length - 1} onClick={() => moveLayerOrder(idx, "up")}><Icon name="up" size={12} /></button>
                    <button type="button" className="icon-btn" title="Turunkan" disabled={idx === 0} onClick={() => moveLayerOrder(idx, "down")}><Icon name="down" size={12} /></button>
                    <button type="button" className={`icon-btn ${!layer.visible ? "active" : ""}`} title="Tampil / sembunyi" onClick={() => patchLayer(layer.id, { visible: !layer.visible })}><Icon name={layer.visible ? "eye" : "eyeOff"} size={13} /></button>
                    <button type="button" className={`icon-btn ${layer.locked ? "active" : ""}`} title="Kunci" onClick={() => patchLayer(layer.id, { locked: !layer.locked })}><Icon name={layer.locked ? "lock" : "unlock"} size={13} /></button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Hapus"
                      onClick={() => {
                        if (layer.kind === "video" && layer.src?.startsWith("idb://")) {
                          deleteVideoBlob(layer.src.slice(6)).catch(() => {});
                        }
                        commitScene((current) => ({ ...current, layers: current.layers.filter((l) => l.id !== layer.id) }));
                        if (selectedLayerId === layer.id) setSelectedLayerId(null);
                      }}
                    >
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="panel-title">
              <Icon name="shield" /> Safe Zone Guide
            </div>
            <div className="safezone-card">
              <div className="field">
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
              <label className="check">
                <input type="checkbox" checked={scene.guides.showFrameBorder} onChange={(e) => commitScene({ ...scene, guides: { ...scene.guides, showFrameBorder: e.target.checked } })} />
                Bingkai Kanvas
              </label>
              <label className="check">
                <input type="checkbox" checked={scene.guides.showGrid} onChange={(e) => commitScene({ ...scene, guides: { ...scene.guides, showGrid: e.target.checked } })} />
                Grid 3×3
              </label>
              <div className="legend-row"><span className="legend-swatch" style={{ background: "#dc2647" }} /> Area UI bawaan</div>
              <div className="legend-row"><span className="legend-swatch" style={{ background: "#16a34a" }} /> Safe zone</div>
            </div>
          </aside>

          <main className="stage-pane glass-card">
            <CanvasStage
              scene={scene}
              selectedLayerId={selectedLayerId}
              interactive={cloudReady}
              showGuides
              magnetEnabled={magnetEnabled}
              onSelectLayer={setSelectedLayerId}
              onUpdateLayer={patchLayer}
              renderChatOverlay={() => <ChatStreamOverlay template={scene.chatTemplate} messages={chats} />}
            />
          </main>

          <aside className="studio-inspector glass-card">
            <div className="sec-link">
            {isCloud && uid && <TikTokChatPanel uid={uid} onError={setStatusError} />}
            <div className="panel-title"><Icon name="link" /> Link Browser Source</div>
            {([
              ["portrait", "Portrait • 1080×1920", portraitRenderUrl],
              ["landscape", "Landscape • 1920×1080", landscapeRenderUrl],
            ] as const).map(([key, label, url]) => (
              <div className="field" key={key}>
                <label>{label}</label>
                <div className="link-box">
                  <input value={url} readOnly onFocus={(e) => e.target.select()} />
                  <button className="btn" onClick={() => copyLink(url, key)}>
                    <Icon name="copy" size={13} /> {copiedKey === key ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            ))}

            </div>
            <div className="sec-props">
            <div className="panel-title"><Icon name="info" /> Properti Source Terpilih</div>
            {!selectedLayer ? (
              <div className="hint">
                Klik layer di kanvas atau di daftar Sources untuk mengatur posisi, ukuran, atau opacity.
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
                  <label>Opacity ({Math.round(selectedLayer.opacity * 100)}%)</label>
                  <input type="range" min={0.1} max={1} step={0.05} value={selectedLayer.opacity} onChange={(e) => patchLayer(selectedLayer.id, { opacity: Number(e.target.value) })} />
                </div>
                <LayerInspectorExtras
                  layer={selectedLayer}
                  template={scene.chatTemplate}
                  canvas={ORIENTATION_DIMENSIONS[scene.orientation]}
                  onPatch={(patch) => patchLayer(selectedLayer.id, patch)}
                />
                {selectedLayer.kind === "embed" && (
                  <div className="field"><label>URL Embed</label><input value={selectedLayer.url || ""} onChange={(e) => patchLayer(selectedLayer.id, { url: e.target.value })} /></div>
                )}
                {selectedLayer.kind === "text" && (
                  <div className="field"><label>Isi Teks</label><textarea rows={2} value={selectedLayer.text || ""} onChange={(e) => patchLayer(selectedLayer.id, { text: e.target.value })} /></div>
                )}
              </>
            )}
            </div>
          </aside>

          {mobile && (
            <nav className="mobile-nav">
              {([
                ["canvas", "eye", "Kanvas"],
                ["source", "layers", "Source"],
                ["props", "info", "Properti"],
                ["link", "link", "Link & Chat"],
              ] as const).map(([key, icon, label]) => (
                <button key={key} type="button" className={mobileTab === key ? "active" : ""} onClick={() => setMobileTab(key)}>
                  <Icon name={icon} size={18} />
                  {label}
                </button>
              ))}
            </nav>
          )}
        </div>
      ) : (
        <div className="chat-editor-body">
          <aside className="chat-editor-sidebar glass-card">
            <ChatBubbleBuilder
              template={scene.chatTemplate}
              onChange={(nextTemplate) => commitScene({ ...scene, chatTemplate: nextTemplate })}
              onError={(msg) => setStatusError(msg)}
              onUploadImage={isCloud ? handleBubbleUpload : undefined}
            />
          </aside>
          <main className="chat-editor-preview glass-card">
            {isCloud && uid && <TikTokChatPanel uid={uid} onError={setStatusError} />}
            <div>
              <div className="section-title">Link Input Khusus Live Chat</div>
              <div className="link-box">
                <input value={chatUrl} readOnly />
                <button className="btn btn-primary" onClick={() => copyLink(chatUrl, "chat")}>{copiedKey === "chat" ? "Copied!" : "Copy Link Chat"}</button>
                <a className="btn" href={`#/chat${uidQuery}`} target="_blank" rel="noreferrer">Buka Tab</a>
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

      {showOwnerPanel && <OwnerPanelModal onClose={() => setShowOwnerPanel(false)} />}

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
        <span className={`sync-pill ${syncTone}`}>{syncLabel}</span>
        <span>Save Once. Stream Anywhere.</span>
      </footer>
    </div>
  );
};
