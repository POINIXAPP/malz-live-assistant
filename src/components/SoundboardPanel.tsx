import React, { useEffect, useRef, useState } from "react";
import { saveSounds, SoundItem, subscribeSounds, triggerSound } from "../services/soundService";
import { uploadUserAsset } from "../services/mediaService";
import { useSoundOutput } from "../utils/soundPlayer";

const LOCAL_KEY = "malz-sound-here";

/** Ubah tombol keyboard menjadi format "Control+Alt+1" (sama dengan aplikasi overlay) */
function toShortcut(e: KeyboardEvent): string | null {
  let key = "";
  if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Numpad\d$/.test(e.code)) key = "num" + e.code.slice(6);
  else if (/^F([1-9]|1\d|2[0-4])$/.test(e.code)) key = e.code;
  if (!key) return null;
  const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  // Huruf/angka tanpa tombol tambahan akan bentrok dengan mengetik dan bermain
  if (!mods.length && !/^(F\d+|num\d)$/.test(key)) return null;
  return [...mods, key].join("+");
}

const label = (shortcut: string) => shortcut.replace("Control", "Ctrl").replace("num", "Num ");

export const SoundboardPanel: React.FC<{ uid: string }> = ({ uid }) => {
  const [items, setItems] = useState<SoundItem[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [capturing, setCapturing] = useState<string | null>(null);
  const [playHere, setPlayHere] = useState(() => localStorage.getItem(LOCAL_KEY) === "1");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const itemsRef = useRef<SoundItem[]>([]);
  itemsRef.current = items ?? [];

  useEffect(() => subscribeSounds(uid, setItems, (e) => setMessage(e.message)), [uid]);
  useSoundOutput(uid, playHere, setMessage);

  const fire = (id: string) => {
    setMessage("");
    triggerSound(uid, id).catch((e) => setMessage(e.message));
  };
  const fireRef = useRef(fire);
  fireRef.current = fire;

  const save = (next: SoundItem[]) => {
    setItems(next);
    saveSounds(uid, next).catch((e) => setMessage(e.message));
  };
  const patch = (id: string, change: Partial<SoundItem>) =>
    save(itemsRef.current.map((x) => (x.id === id ? { ...x, ...change } : x)));

  // Pintasan saat halaman ini sedang aktif, plus kiriman dari aplikasi overlay (saat main game)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const shortcut = toShortcut(e);
      if (capturing) {
        e.preventDefault();
        if (e.key === "Escape") return setCapturing(null);
        if (!shortcut) return;
        save(
          itemsRef.current.map((x) =>
            x.id === capturing ? { ...x, key: shortcut } : x.key === shortcut ? { ...x, key: "" } : x
          )
        );
        return setCapturing(null);
      }
      if (e.repeat || !shortcut) return;
      const item = itemsRef.current.find((x) => x.key === shortcut);
      if (item) {
        e.preventDefault();
        fireRef.current(item.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [capturing]);

  useEffect(() => {
    const onPress = (e: Event) => fireRef.current(String((e as CustomEvent).detail));
    window.addEventListener("soundboard-press", onPress);
    return () => window.removeEventListener("soundboard-press", onPress);
  }, []);

  useEffect(() => {
    if (!items) return;
    const keys = items.filter((x) => x.key).map((x) => [x.key, x.id]);
    const send = () => window.dispatchEvent(new CustomEvent("soundboard-keys", { detail: JSON.stringify(keys) }));
    send();
    window.addEventListener("soundboard-hello", send);
    return () => window.removeEventListener("soundboard-hello", send);
  }, [items]);

  const upload = async (files: FileList | null) => {
    let next = itemsRef.current;
    for (const file of Array.from(files ?? [])) {
      try {
        setBusy(`Upload ${file.name}...`);
        const media = await uploadUserAsset(uid, file, "sounds");
        const id = `s${Date.now().toString(36)}`;
        next = [...next, { id, name: file.name.replace(/\.[^.]+$/, "").slice(0, 24), url: media.url, key: "", volume: 0.8 }];
        save(next);
      } catch (e) {
        setMessage((e as Error).message);
      }
    }
    setBusy("");
  };

  if (!items) return <div className="soundboard hint">{message || "Memuat soundboard..."}</div>;

  return (
    <div className="soundboard">
      <div className="sound-tools">
        <button type="button" className="btn btn-danger" onClick={() => fire("stop")}>Stop semua</button>
        <button type="button" className={`btn ${editing ? "btn-toggle-on" : ""}`} onClick={() => { setEditing(!editing); setCapturing(null); }}>
          {editing ? "Selesai" : "Atur suara & pintasan"}
        </button>
        <label className="btn">
          Upload suara (maks 5 MB)
          <input type="file" accept="audio/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        </label>
        <label className="sound-here">
          <input
            type="checkbox"
            checked={playHere}
            onChange={(e) => {
              setPlayHere(e.target.checked);
              localStorage.setItem(LOCAL_KEY, e.target.checked ? "1" : "0");
            }}
          />
          Putar juga di perangkat ini
        </label>
      </div>
      {(busy || message) && <div className="hint">{busy || message}</div>}

      <div className={`sound-grid ${editing ? "editing" : ""}`}>
        {items.map((item) =>
          editing ? (
            <div key={item.id} className="sound-card">
              <input className="sound-input" defaultValue={item.name} maxLength={24} onBlur={(e) => e.target.value !== item.name && patch(item.id, { name: e.target.value })} />
              <button type="button" className="btn" onClick={() => setCapturing(item.id)}>
                {capturing === item.id ? "Tekan tombol... (Esc batal)" : item.key ? label(item.key) : "Pasang pintasan"}
              </button>
              <input type="range" min={0.1} max={1} step={0.1} defaultValue={item.volume} onPointerUp={(e) => patch(item.id, { volume: Number(e.currentTarget.value) })} />
              <div className="sound-row">
                {item.key && <button type="button" className="btn" onClick={() => patch(item.id, { key: "" })}>Lepas pintasan</button>}
                <button type="button" className="btn btn-danger" onClick={() => save(items.filter((x) => x.id !== item.id))}>Hapus</button>
              </div>
            </div>
          ) : (
            <button key={item.id} type="button" className="sound-pad" onClick={() => fire(item.id)}>
              <strong>{item.name}</strong>
              <small>{item.key ? label(item.key) : " "}</small>
            </button>
          )
        )}
      </div>
      <p className="hint">
        Suara keluar lewat link render di Live Studio. Pintasan di browser hanya jalan saat halaman ini aktif; untuk saat main
        game, buka Soundboard dari aplikasi overlay PC.
      </p>
    </div>
  );
};
