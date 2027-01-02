import { useEffect, useRef } from "react";
import { SoundItem, subscribeSoundPlay, subscribeSounds } from "../services/soundService";

let context: AudioContext | null = null;
const active = new Set<() => void>();

export function stopSounds() {
  active.forEach((stop) => stop());
  active.clear();
}

function tone(ctx: AudioContext, out: AudioNode, type: OscillatorType, from: number, to: number, at: number, length: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0.5, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length);
}

function noise(ctx: AudioContext, out: AudioNode, at: number, length: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(out);
  source.start(ctx.currentTime + at);
}

const PRESETS: Record<string, (ctx: AudioContext, out: AudioNode) => void> = {
  ding: (c, o) => tone(c, o, "sine", 1320, 1310, 0, 0.9),
  coin: (c, o) => {
    tone(c, o, "square", 988, 988, 0, 0.09);
    tone(c, o, "square", 1319, 1319, 0.09, 0.4);
  },
  airhorn: (c, o) =>
    [0, 0.22, 0.44].forEach((at, i) => {
      [440, 554, 659].forEach((f) => tone(c, o, "sawtooth", f, f * 0.97, at, i === 2 ? 0.8 : 0.16));
    }),
  drum: (c, o) => {
    tone(c, o, "sine", 180, 80, 0, 0.18);
    tone(c, o, "sine", 130, 55, 0.2, 0.18);
    noise(c, o, 0.45, 0.7);
  },
  fail: (c, o) =>
    [392, 370, 349, 330].forEach((f, i) => tone(c, o, "sawtooth", f, i === 3 ? 260 : f, i * 0.28, i === 3 ? 0.8 : 0.26)),
  levelup: (c, o) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, "square", f, f, i * 0.1, 0.25)),
};

export async function playSound(item: SoundItem): Promise<void> {
  if (item.url) {
    const audio = new Audio(item.url);
    audio.volume = item.volume;
    const stop = () => audio.pause();
    active.add(stop);
    audio.onended = () => active.delete(stop);
    await audio.play();
    return;
  }
  const build = item.preset ? PRESETS[item.preset] : undefined;
  if (!build) return;
  context ??= new AudioContext();
  const ctx = context;
  if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
  if (ctx.state !== "running") throw new Error("Audio diblokir browser: klik halaman sekali.");
  const out = ctx.createGain();
  out.gain.value = item.volume * 0.6;
  out.connect(ctx.destination);
  const stop = () => out.disconnect();
  active.add(stop);
  window.setTimeout(() => active.delete(stop), 3000);
  build(ctx, out);
}

/** Memutar suara yang dipicu dari perangkat mana pun pada akun ini */
export function useSoundOutput(uid: string | null, enabled: boolean, onError: (message: string) => void) {
  const report = useRef(onError);
  report.current = onError;
  useEffect(() => {
    if (!uid || !enabled) return;
    let items: SoundItem[] = [];
    const unsubItems = subscribeSounds(uid, (next) => (items = next));
    const unsubPlay = subscribeSoundPlay(uid, (id) => {
      if (id === "stop") return stopSounds();
      const item = items.find((x) => x.id === id);
      if (item) playSound(item).catch((e) => report.current(e.message));
    });
    return () => {
      unsubItems();
      unsubPlay();
      stopSounds();
    };
  }, [uid, enabled]);
}
