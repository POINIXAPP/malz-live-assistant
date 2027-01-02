import React, { Component, useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth, isFirebaseConfigured } from "./lib/firebase";
import { ChatOnlyPage } from "./pages/ChatOnlyPage";
import { EditorPage } from "./pages/EditorPage";
import { LoginPage } from "./pages/LoginPage";
import { ReaderPage } from "./pages/ReaderPage";
import { RenderPage } from "./pages/RenderPage";
import { SoundboardPanel } from "./components/SoundboardPanel";
import { ensureUserProfile, subscribeProfile } from "./services/cloudService";
import { isLicensed } from "./utils/license";
import { UserProfile } from "./types/scene";
import { resetAllStorage } from "./utils/storage";

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected render error" };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "100vh", background: "#090612", color: "#f3e8ff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
          <h2 style={{ margin: 0, color: "#fca5a5" }}>Terjadi Error Render</h2>
          <p style={{ margin: 0, fontSize: 13, color: "#c4b5fd" }}>{this.state.message}</p>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Muat Ulang</button>
            <button className="btn btn-danger" onClick={() => { resetAllStorage(); window.location.reload(); }}>Reset Storage & Muat Ulang</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }
      try {
        const p = await ensureUserProfile(user);
        setProfile(p);
      } catch {
        setProfile(null);
      } finally {
        setAuthLoading(false);
      }
    });
  }, []);

  // Perubahan paket dari Owner langsung berlaku tanpa login ulang
  const [, setTick] = useState(0);
  const profileUid = profile?.uid;
  useEffect(() => {
    if (!profileUid) return;
    const unsub = subscribeProfile(profileUid, setProfile);
    const timer = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [profileUid]);

  // Route Render & Chat tetap bebas login agar langsung jalan di TikTok LIVE Studio / OBS
  if (hash.startsWith("#/render")) {
    return (
      <ErrorBoundary>
        <RenderPage />
      </ErrorBoundary>
    );
  }
  if (hash.startsWith("#/reader")) {
    return (
      <ErrorBoundary>
        <ReaderPage />
      </ErrorBoundary>
    );
  }
  if (hash.startsWith("#/chat")) {
    return (
      <ErrorBoundary>
        <ChatOnlyPage />
      </ErrorBoundary>
    );
  }

  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#090612", color: "#c4b5fd" }}>
        Memuat sesi akun...
      </div>
    );
  }

  if (!isFirebaseConfigured) {
    return (
      <ErrorBoundary>
        <EditorPage />
      </ErrorBoundary>
    );
  }

  if (!profile) {
    return (
      <ErrorBoundary>
        <LoginPage />
      </ErrorBoundary>
    );
  }

  if (!isLicensed(profile)) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", gap: 12, alignItems: "center", justifyContent: "center", background: "#090612", color: "#f3e8ff" }}>
        <h2 style={{ margin: 0, color: "#fca5a5" }}>
          {!profile.active ? "Akun Dinonaktifkan" : profile.plan === "pending" ? "Akun Belum Diaktifkan" : "Masa Trial Habis"}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: "#c4b5fd", textAlign: "center", padding: "0 20px" }}>
          Hubungi Owner untuk mengaktifkan akses akun {profile.email}.
        </p>
        <button className="btn btn-primary" onClick={() => auth && signOut(auth)}>
          Logout
        </button>
      </div>
    );
  }

  // Soundboard layar penuh: untuk HP dan jendela aplikasi overlay
  if (hash.startsWith("#/sounds")) {
    return (
      <ErrorBoundary>
        <div className="sound-page">
          <div className="sound-head">
            <strong>Soundboard • {profile.displayName}</strong>
            <a className="btn" href="#/">Editor</a>
          </div>
          <SoundboardPanel uid={profile.uid} />
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <EditorPage
        userProfile={profile}
        onLogout={() => {
          if (auth) signOut(auth);
        }}
      />
    </ErrorBoundary>
  );
}
