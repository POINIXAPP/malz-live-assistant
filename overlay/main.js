// Overlay chat: jendela transparan, selalu di depan, tembus klik.
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, screen } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const configFile = () => path.join(app.getPath("userData"), "config.json");
let config = { link: "", bounds: null, scale: 1, hideFromCapture: true };
let overlay = null;
let setup = null;
let tray = null;
let editing = false;

function loadConfig() {
  try {
    config = { ...config, ...JSON.parse(fs.readFileSync(configFile(), "utf8")) };
  } catch {}
}
const saveConfig = () => {
  try {
    fs.writeFileSync(configFile(), JSON.stringify(config));
  } catch (e) {
    console.error(e.message);
  }
};

/** Terima link overlay / link chat web yang memuat ?uid= */
function toOverlayUrl(input) {
  try {
    const url = new URL(String(input).trim());
    const uid = new URLSearchParams(url.hash.split("?")[1] || "").get("uid");
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (!uid || (url.protocol !== "https:" && !local)) return null;
    return `${url.origin}${url.pathname}#/chat?uid=${encodeURIComponent(uid)}`;
  } catch {
    return null;
  }
}

// Bubble memakai desain dari web; di sini hanya ditempel ke bawah jendela
const css = `
  html, body, #root { background: transparent !important; overflow: hidden !important; }
  body::before, body::after { display: none !important; }
  #root > div { height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-end; padding: 8px !important; }
  #root > div > div { flex-shrink: 0; }
`;

function applyStyle() {
  overlay?.webContents.send("scale", config.scale);
}

function setEditing(next) {
  editing = next;
  if (!overlay) return;
  overlay.setIgnoreMouseEvents(!editing);
  overlay.setFocusable(editing);
  overlay.webContents.send("editing", editing);
  buildMenu();
}

function defaultBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  return { x: workArea.x + 16, y: workArea.y + Math.round(workArea.height * 0.35), width: 440, height: 460 };
}

/** Posisi lama bisa berada di monitor yang sudah tidak ada */
function visibleBounds(bounds) {
  if (!bounds) return defaultBounds();
  const onScreen = screen.getAllDisplays().some(({ workArea: a }) =>
    bounds.x < a.x + a.width - 40 && bounds.x + bounds.width > a.x + 40 && bounds.y >= a.y - 10 && bounds.y < a.y + a.height - 40
  );
  return onScreen ? bounds : defaultBounds();
}

function createOverlay() {
  overlay = new BrowserWindow({
    ...visibleBounds(config.bounds),
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    maximizable: false,
    fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), backgroundThrottling: false },
  });
  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setContentProtection(config.hideFromCapture);
  overlay.setIgnoreMouseEvents(true);
  overlay.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  overlay.webContents.on("did-finish-load", () => {
    overlay.webContents.insertCSS(css);
    applyStyle();
    overlay.webContents.send("editing", editing);
  });
  overlay.webContents.on("did-fail-load", (_e, code, _d, _u, isMainFrame) => {
    // Internet putus saat membuka: coba lagi
    if (isMainFrame && code !== -3) setTimeout(() => overlay?.loadURL(config.link).catch(() => {}), 5000);
  });
  overlay.on("closed", () => (overlay = null));
  overlay.loadURL(config.link).catch(() => {});
}

function openSetup() {
  if (setup) return setup.focus();
  setup = new BrowserWindow({
    width: 520,
    height: 430,
    title: "Malz Chat Overlay",
    autoHideMenuBar: true,
    alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  setup.loadFile("setup.html");
  setup.on("closed", () => {
    setup = null;
    if (!overlay) app.quit();
  });
}

function toggleVisible() {
  if (!overlay) return;
  if (overlay.isVisible()) overlay.hide();
  else overlay.showInactive();
}
function changeScale(delta) {
  config.scale = Math.round(Math.min(2, Math.max(0.5, config.scale + delta)) * 10) / 10;
  saveConfig();
  applyStyle();
}
function toggleCapture() {
  config.hideFromCapture = !config.hideFromCapture;
  overlay?.setContentProtection(config.hideFromCapture);
  saveConfig();
  buildMenu();
}

function buildMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: editing ? "Kunci posisi (Ctrl+Alt+E)" : "Atur posisi dan ukuran (Ctrl+Alt+E)", click: () => setEditing(!editing) },
      { label: "Tampilkan / sembunyikan (Ctrl+Alt+H)", click: toggleVisible },
      { label: "Bubble lebih besar (Ctrl+Alt+Atas)", click: () => changeScale(0.1) },
      { label: "Bubble lebih kecil (Ctrl+Alt+Bawah)", click: () => changeScale(-0.1) },
      { label: "Sembunyikan dari rekaman / siaran", type: "checkbox", checked: config.hideFromCapture, click: toggleCapture },
      { type: "separator" },
      { label: "Ganti link chat...", click: openSetup },
      { label: "Keluar", click: () => app.quit() },
    ])
  );
}

function createTray() {
  // Ikon ungu 16x16 dibuat langsung, tanpa file gambar
  const size = 16;
  const pixels = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) pixels.set([246, 92, 139, 255], i * 4); // BGRA
  tray = new Tray(nativeImage.createFromBitmap(pixels, { width: size, height: size }));
  tray.setToolTip("Malz Chat Overlay");
  tray.on("click", () => setEditing(!editing));
  buildMenu();
}

// Tombol di web membuka malzchat://open?link=... Hanya situs resmi yang diterima lewat jalur ini
const WEB_ORIGIN = "https://malz-live-assistant.vercel.app";
function linkFromArgs(argv) {
  const raw = argv.find((a) => a.startsWith("malzchat://"));
  if (!raw) return null;
  try {
    const url = toOverlayUrl(new URL(raw).searchParams.get("link"));
    return url && new URL(url).origin === WEB_ORIGIN ? url : null;
  } catch {
    return null;
  }
}
function showLink(url) {
  config.link = url;
  saveConfig();
  if (!overlay) createOverlay();
  else {
    overlay.loadURL(url).catch(() => {});
    overlay.showInactive();
  }
  setup?.close();
}

ipcMain.handle("get-link", () => config.link);
ipcMain.handle("save-link", (event, input) => {
  if (!setup || event.sender !== setup.webContents) return false;
  const url = toOverlayUrl(input);
  if (!url) return false;
  showLink(url);
  return true;
});
ipcMain.on("lock", () => setEditing(false));
ipcMain.on("resize", (event, width, height) => {
  if (!overlay || !editing || event.sender !== overlay.webContents) return;
  const b = overlay.getBounds();
  overlay.setBounds({
    x: b.x,
    y: b.y,
    width: Math.round(Math.min(1200, Math.max(200, width))),
    height: Math.round(Math.min(1400, Math.max(140, height))),
  });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_e, argv) => {
    const url = linkFromArgs(argv);
    if (url) showLink(url);
    else setEditing(true);
  });
  app.whenReady().then(() => {
    loadConfig();
    // Daftarkan malzchat:// ke file exe aslinya (bukan salinan sementara)
    const exe = process.env.PORTABLE_EXECUTABLE_FILE;
    if (exe) app.setAsDefaultProtocolClient("malzchat", exe, []);
    createTray();
    const fromWeb = linkFromArgs(process.argv);
    const saved = toOverlayUrl(config.link);
    if (fromWeb) showLink(fromWeb);
    else if (saved) {
      config.link = saved;
      createOverlay();
    } else openSetup();

    globalShortcut.register("Control+Alt+E", () => setEditing(!editing));
    globalShortcut.register("Control+Alt+H", toggleVisible);
    globalShortcut.register("Control+Alt+Up", () => changeScale(0.1));
    globalShortcut.register("Control+Alt+Down", () => changeScale(-0.1));

    // Sebagian game merebut posisi paling depan, jadi rebut lagi berkala
    setInterval(() => {
      if (!overlay?.isVisible()) return;
      overlay.setAlwaysOnTop(true, "screen-saver");
      overlay.moveTop();
    }, 2000);
    setInterval(() => {
      if (!overlay) return;
      config.bounds = overlay.getBounds();
      saveConfig();
    }, 3000);
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => globalShortcut.unregisterAll());
}
