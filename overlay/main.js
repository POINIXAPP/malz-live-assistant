// Overlay chat: jendela transparan, selalu di depan, tembus klik.
const { app, BrowserWindow, clipboard, Menu, Tray, globalShortcut, ipcMain, nativeImage, screen } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const configFile = () => path.join(app.getPath("userData"), "config.json");
let config = { link: "", bounds: null, scale: 1, opacity: 1, hideFromCapture: true };
let overlay = null;
let setup = null;
let sounds = null;
let soundKeys = [];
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
  pushState();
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
  overlay.setOpacity(config.opacity);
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

/** Jendela pengaturan: tampil di taskbar, menutupnya berarti mematikan overlay */
function openSetup() {
  if (setup) {
    if (setup.isMinimized()) setup.restore();
    return setup.focus();
  }
  setup = new BrowserWindow({
    width: 460,
    height: 720,
    title: "Malz Chat Overlay",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  setup.loadFile("setup.html");
  // Klik kanan di kolom link: Tempel / Salin
  setup.webContents.on("context-menu", () =>
    Menu.buildFromTemplate([{ role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }]).popup({ window: setup })
  );
  setup.webContents.once("did-finish-load", () => {
    setup?.show();
    setup?.focus();
    setup?.webContents.focus();
  });
  setup.on("closed", () => {
    setup = null;
    app.quit();
  });
}

const state = () => ({
  link: config.link,
  scale: config.scale,
  opacity: config.opacity,
  hideFromCapture: config.hideFromCapture,
  editing,
  visible: Boolean(overlay?.isVisible()),
  running: Boolean(overlay),
  width: overlay?.getBounds().width ?? 440,
  height: overlay?.getBounds().height ?? 460,
});
const pushState = () => setup?.webContents.send("state", state());

const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || min));

function setValue(key, value) {
  if (key === "scale") {
    config.scale = clamp(value, 0.5, 2);
    applyStyle();
  } else if (key === "opacity") {
    config.opacity = clamp(value, 0.2, 1);
    overlay?.setOpacity(config.opacity);
  } else if ((key === "width" || key === "height") && overlay) {
    const limit = key === "width" ? [200, 1200] : [140, 1400];
    overlay.setBounds({ ...overlay.getBounds(), [key]: Math.round(clamp(value, ...limit)) });
    config.bounds = overlay.getBounds();
  } else if (key === "hideFromCapture" && Boolean(value) !== config.hideFromCapture) {
    toggleCapture();
  }
  saveConfig();
  pushState();
}

/** Tempel ke salah satu sudut layar tempat overlay berada */
function moveTo(corner) {
  if (!overlay) return;
  const b = overlay.getBounds();
  const { workArea: a } = screen.getDisplayMatching(b);
  const x = corner.endsWith("l") ? a.x + 12 : a.x + a.width - b.width - 12;
  const y = corner.startsWith("t") ? a.y + 12 : a.y + a.height - b.height - 12;
  overlay.setBounds({ ...b, x, y });
  config.bounds = overlay.getBounds();
  saveConfig();
}

/* Soundboard: halaman web (login sekali) + pintasan yang tetap jalan saat main game */
function releaseSoundKeys() {
  soundKeys.forEach((k) => globalShortcut.unregister(k));
  soundKeys = [];
}

function openSounds() {
  if (sounds) {
    if (sounds.isMinimized()) sounds.restore();
    return sounds.focus();
  }
  const link = toOverlayUrl(config.link);
  if (!link) return openSetup();
  const url = new URL(link);
  sounds = new BrowserWindow({
    width: 520,
    height: 680,
    title: "Soundboard",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), backgroundThrottling: false },
  });
  sounds.soundOrigin = url.origin;
  sounds.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  sounds.on("closed", () => {
    releaseSoundKeys();
    sounds = null;
    pushState();
  });
  sounds.loadURL(`${url.origin}${url.pathname}#/sounds`).catch(() => {});
}

const SHORTCUT = /^(?:(?:(?:Control|Alt|Shift)\+){1,3}(?:[A-Z0-9]|num\d|F\d{1,2})|num\d|F\d{1,2})$/;
ipcMain.on("sound-keys", (event, json) => {
  if (!sounds || event.sender !== sounds.webContents) return;
  if (new URL(event.senderFrame.url).origin !== sounds.soundOrigin) return;
  releaseSoundKeys();
  let list = [];
  try {
    list = JSON.parse(json);
  } catch {}
  for (const [key, id] of Array.isArray(list) ? list.slice(0, 40) : []) {
    if (!SHORTCUT.test(key) || globalShortcut.isRegistered(key)) continue;
    if (globalShortcut.register(key, () => sounds?.webContents.send("sound-press", String(id)))) soundKeys.push(key);
  }
});

function toggleVisible() {
  if (!overlay) return;
  if (overlay.isVisible()) overlay.hide();
  else overlay.showInactive();
  pushState();
}
function changeScale(delta) {
  setValue("scale", Math.round((config.scale + delta) * 10) / 10);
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
      { label: "Buka pengaturan", click: openSetup },
      { label: "Buka Soundboard", click: openSounds },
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
  tray.on("click", openSetup);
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
  openSetup();
  pushState();
}

const fromSetup = (event) => Boolean(setup) && event.sender === setup.webContents;
ipcMain.handle("get-state", () => state());
ipcMain.on("set", (event, key, value) => fromSetup(event) && setValue(key, value));
ipcMain.on("action", (event, name) => {
  if (!fromSetup(event)) return;
  if (name === "quit") app.quit();
  else if (name === "sounds") openSounds();
  else if (name === "edit") setEditing(!editing);
  else if (name === "visible") toggleVisible();
  else if (["tl", "tr", "bl", "br"].includes(name)) moveTo(name);
});
// Cadangan kalau mengetik / Ctrl+V tidak berfungsi
ipcMain.handle("read-clipboard", async (event) =>
  fromSetup(event) ? String(await clipboard.readText()).trim() : ""
);
ipcMain.handle("save-link", (event, input) => {
  if (!fromSetup(event)) return false;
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
    else openSetup();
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
      openSetup();
    } else openSetup();

    globalShortcut.register("Control+Alt+E", () => setEditing(!editing));
    globalShortcut.register("Control+Alt+H", toggleVisible);
    globalShortcut.register("Control+Alt+Q", () => app.quit());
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
