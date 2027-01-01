import { useEffect, useState } from "react";

export type ViewMode = "auto" | "desktop" | "android";
const KEY = "malz_view_mode";
const NARROW = "(max-width: 820px)";

export function useViewMode() {
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem(KEY) as ViewMode) || "auto";
    } catch {
      return "auto";
    }
  });
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);

  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const onChange = () => setNarrow(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, viewMode);
    } catch {}
    // Di HP, mode Desktop memaksa layar selebar 1280px
    const meta = document.querySelector('meta[name="viewport"]');
    meta?.setAttribute("content", viewMode === "desktop" ? "width=1280" : "width=device-width, initial-scale=1.0");
    return () => meta?.setAttribute("content", "width=device-width, initial-scale=1.0");
  }, [viewMode]);

  return { viewMode, setViewMode, mobile: viewMode === "android" || (viewMode === "auto" && narrow) };
}
