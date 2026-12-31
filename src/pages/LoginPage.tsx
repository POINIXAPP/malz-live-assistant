import React, { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, isFirebaseConfigured } from "../lib/firebase";

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    setError(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      setError(
        err?.code === "auth/invalid-credential"
          ? "Email atau password salah."
          : err?.message || "Gagal login."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background:
          "radial-gradient(circle at top, rgba(124,58,237,0.22), transparent 55%), #090612",
      }}
    >
      <div
        className="glass-card"
        style={{ width: "100%", maxWidth: 420, padding: 28, borderRadius: 16 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <img
            src="./assets/logo-mz-symbol.png"
            alt="MZ"
            style={{ width: 42, height: 42, borderRadius: 10 }}
          />
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#f5f3ff" }}>
              MalzLiveAssistant
            </div>
            <div style={{ fontSize: 12, color: "#c4b5fd" }}>
              Masuk dengan akun Owner / Streamer
            </div>
          </div>
        </div>

        {!isFirebaseConfigured && (
          <div className="status-banner" style={{ marginBottom: 14 }}>
            <span>
              Firebase belum dikonfigurasi. Salin <code>.env.example</code> menjadi{" "}
              <code>.env.local</code> lalu isi konfigurasi Firebase Console kamu.
            </span>
          </div>
        )}

        {error && (
          <div className="status-banner" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <div className="field">
            <label>Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="streamer@domain.com"
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !isFirebaseConfigured}
            style={{ justifyContent: "center", padding: "10px 14px", marginTop: 6 }}
          >
            {loading ? "Memverifikasi..." : "Login ke Studio"}
          </button>
        </form>
      </div>
    </div>
  );
};
