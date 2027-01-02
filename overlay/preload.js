const { contextBridge, ipcRenderer } = require("electron");

// Hanya halaman pengaturan lokal yang boleh mengatur aplikasi
if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("setupApi", {
    get: () => ipcRenderer.invoke("get-state"),
    paste: () => ipcRenderer.invoke("read-clipboard"),
    save: (link) => ipcRenderer.invoke("save-link", link),
    set: (key, value) => ipcRenderer.send("set", key, value),
    action: (name) => ipcRenderer.send("action", name),
    onState: (callback) => ipcRenderer.on("state", (_e, value) => callback(value)),
  });
}

// Bingkai "mode atur": geser lewat badan jendela, ubah ukuran lewat sudut kanan bawah
let editing = false;
let layer = null;

function render() {
  if (location.protocol === "file:" || !location.hash.startsWith("#/chat") || !document.body) return;
  layer?.remove();
  layer = null;
  if (!editing) return;

  layer = document.createElement("div");
  layer.style.cssText =
    "position:fixed;inset:0;z-index:99999;border:2px dashed #a78bfa;background:rgba(124,58,237,.12);-webkit-app-region:drag;font:12px sans-serif;color:#fff";

  const bar = document.createElement("div");
  bar.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:space-between;background:#7c3aed;padding:6px 8px";
  bar.textContent = "Geser untuk memindahkan";
  const done = document.createElement("button");
  done.textContent = "Kunci";
  done.style.cssText = "-webkit-app-region:no-drag;cursor:pointer;border:0;border-radius:6px;padding:4px 12px;font-weight:700";
  done.onclick = () => ipcRenderer.send("lock");
  bar.appendChild(done);

  const handle = document.createElement("div");
  handle.style.cssText =
    "position:absolute;right:0;bottom:0;width:28px;height:28px;background:#facc15;cursor:nwse-resize;-webkit-app-region:no-drag;border-radius:10px 0 0 0";
  handle.onpointerdown = (e) => {
    handle.setPointerCapture(e.pointerId);
    const start = { x: e.screenX, y: e.screenY, w: window.innerWidth, h: window.innerHeight };
    handle.onpointermove = (m) =>
      ipcRenderer.send("resize", start.w + m.screenX - start.x, start.h + m.screenY - start.y);
    handle.onpointerup = () => (handle.onpointermove = null);
  };

  layer.append(bar, handle);
  document.body.appendChild(layer);
}

const announce = () => window.dispatchEvent(new CustomEvent("overlay-editing", { detail: editing }));

ipcRenderer.on("editing", (_e, value) => {
  editing = value;
  render();
  announce();
});

// Skala bubble mengikuti lebar jendela, dikali pilihan besar/kecil
let scale = 1;
function fit() {
  if (!location.hash.startsWith("#/chat")) return;
  const root = document.querySelector("#root > div");
  const bubble = root?.querySelector(":scope > div > div");
  if (!bubble) return;
  const zoom = (window.innerWidth / (bubble.offsetWidth + 16)) * scale;
  if (Math.abs(Number(root.style.zoom || 1) - zoom) < 0.005) return;
  root.style.zoom = String(zoom);
  root.style.height = `${window.innerHeight / zoom}px`;
}
ipcRenderer.on("scale", (_e, value) => {
  scale = value;
  fit();
});
window.addEventListener("resize", () => {
  const root = document.querySelector("#root > div");
  if (root) root.style.zoom = "";
  fit();
});
window.addEventListener("DOMContentLoaded", () => {
  render();
  if (location.protocol === "file:") return;
  new MutationObserver(fit).observe(document.body, { childList: true, subtree: true });
});

// Jembatan pintasan Soundboard antara halaman web dan aplikasi
if (location.protocol !== "file:") {
  window.addEventListener("soundboard-keys", (e) => ipcRenderer.send("sound-keys", String(e.detail)));
  ipcRenderer.on("sound-press", (_e, id) => window.dispatchEvent(new CustomEvent("soundboard-press", { detail: id })));
  window.addEventListener("DOMContentLoaded", () => window.dispatchEvent(new CustomEvent("soundboard-hello")));
}
