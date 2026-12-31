import React, { useEffect, useRef } from "react";
import { ChromaKeyConfig } from "../types/scene";

interface ChromaMediaProps {
  kind: "image" | "video";
  src: string;
  alt?: string;
  loop?: boolean;
  muted?: boolean;
  volume?: number;
  chromaKey?: ChromaKeyConfig;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0, 255, 0];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [isNaN(r) ? 0 : r, isNaN(g) ? 255 : g, isNaN(b) ? 0 : b];
}

export const ChromaMedia: React.FC<ChromaMediaProps> = ({
  kind,
  src,
  alt = "",
  loop = true,
  muted = true,
  volume = 1,
  chromaKey,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isChroma = Boolean(chromaKey?.enabled);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, volume));
      videoRef.current.muted = muted;
    }
  }, [volume, muted, src]);

  useEffect(() => {
    if (!isChroma || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const [kr, kg, kb] = hexToRgb(chromaKey?.color || "#00ff00");
    const sim = chromaKey?.similarity ?? 0.35;
    const smooth = Math.max(0.01, chromaKey?.smoothness ?? 0.12);
    const maxDist = 441.67; // sqrt(255^2 * 3)
    const threshold = sim * maxDist;
    const feather = smooth * maxDist;

    let rafId = 0;
    let lastFrame = 0;
    let cancelled = false;

    const applyChroma = (width: number, height: number) => {
      const frame = ctx.getImageData(0, 0, width, height);
      const data = frame.data;
      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i] - kr;
        const dg = data[i + 1] - kg;
        const db = data[i + 2] - kb;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < threshold) {
          data[i + 3] = 0;
        } else if (dist < threshold + feather) {
          const alpha = (dist - threshold) / feather;
          data[i + 3] = Math.round(data[i + 3] * alpha);
        }
      }
      ctx.putImageData(frame, 0, 0);
    };

    if (kind === "image") {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (cancelled) return;
        canvas.width = img.naturalWidth || 640;
        canvas.height = img.naturalHeight || 360;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          applyChroma(canvas.width, canvas.height);
        } catch {
          // Cross-origin image tainted canvas fallback
        }
      };
      img.src = src;
      return () => {
        cancelled = true;
      };
    }

    const renderLoop = (time: number) => {
      if (cancelled) return;
      // Cukup 30 fps dan maksimal 960px agar PC tidak berat saat live
      if (time - lastFrame < 32) {
        rafId = requestAnimationFrame(renderLoop);
        return;
      }
      lastFrame = time;
      const vid = videoRef.current;
      if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const k = Math.min(1, 960 / Math.max(vid.videoWidth, vid.videoHeight));
        const w = Math.round(vid.videoWidth * k);
        const h = Math.round(vid.videoHeight * k);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        try {
          applyChroma(canvas.width, canvas.height);
        } catch {
          // CORS tainted video fallback
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [kind, src, isChroma, chromaKey?.color, chromaKey?.similarity, chromaKey?.smoothness]);

  if (kind === "image") {
    if (!isChroma) {
      return (
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      );
    }
    return (
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
      />
    );
  }

  return (
    <>
      <video
        ref={videoRef}
        src={src}
        autoPlay
        loop={loop}
        muted={muted}
        playsInline
        crossOrigin="anonymous"
        style={{
          width: isChroma ? 1 : "100%",
          height: isChroma ? 1 : "100%",
          opacity: isChroma ? 0 : 1,
          position: isChroma ? "absolute" : "static",
          pointerEvents: "none",
          objectFit: "cover",
          display: "block",
        }}
      />
      {isChroma && (
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      )}
    </>
  );
};
