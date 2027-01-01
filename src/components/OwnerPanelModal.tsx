import React, { useEffect, useState } from "react";
import {
  createStreamerAccount,
  setStreamerActive,
  setStreamerPlan,
  subscribeAllStreamers,
} from "../services/cloudService";
import { UserProfile } from "../types/scene";
import { planLabel } from "../utils/license";

const PLAN_OPTIONS = [
  ["1", "Trial 1 hari"],
  ["3", "Trial 3 hari"],
  ["7", "Trial 7 hari"],
  ["30", "Trial 30 hari"],
  ["life", "Lifetime"],
] as const;
const toDays = (v: string) => (v === "life" ? null : Number(v));

interface OwnerPanelModalProps {
  onClose: () => void;
}

export const OwnerPanelModal: React.FC<OwnerPanelModalProps> = ({ onClose }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState("3");
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAllStreamers(setUsers);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setCreating(true);
    try {
      const p = await createStreamerAccount(displayName, email, password, toDays(plan));
      setMsg(`Akun ${p.email} berhasil dibuat!`);
      setDisplayName("");
      setEmail("");
      setPassword("");
    } catch (e: any) {
      setErr(e?.message || "Gagal membuat akun streamer.");
    } finally {
      setCreating(false);
    }
  };

  const baseUrl = `${window.location.origin}${window.location.pathname}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card glass-card"
        style={{ width: "min(760px, 94vw)", maxHeight: "88vh", overflow: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
          }}
        >
          <div>
            <div className="section-title" style={{ margin: 0 }}>
              Owner Panel — Kelola Akun Streamer
            </div>
            <div style={{ fontSize: 12, color: "#c4b5fd" }}>
              Setiap streamer punya data scene dan folder media terpisah.
            </div>
          </div>
          <button className="btn" onClick={onClose}>
            Tutup
          </button>
        </div>

        <form
          onSubmit={handleCreate}
          className="owner-form"
        >
          <div className="field" style={{ margin: 0 }}>
            <label>Nama Streamer</label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Contoh: BudiGaming"
            />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="budi@email.com"
            />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>Password</label>
            <input
              type="text"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 karakter"
            />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>Paket</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)}>
              {PLAN_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={creating}>
            {creating ? "Membuat..." : "+ Buat Akun"}
          </button>
        </form>

        {msg && (
          <div
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              background: "rgba(34,197,94,0.18)",
              border: "1px solid rgba(34,197,94,0.45)",
              color: "#86efac",
              fontSize: 12,
              marginBottom: 10,
            }}
          >
            {msg}
          </div>
        )}
        {err && (
          <div className="status-banner" style={{ marginBottom: 10 }}>
            <span>{err}</span>
          </div>
        )}

        <div className="section-title">Daftar Akun ({users.length})</div>
        <div style={{ display: "grid", gap: 8 }}>
          {users.map((u) => (
            <div
              key={u.uid}
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                padding: 10,
                borderRadius: 10,
                background: "rgba(18, 11, 36, 0.72)",
                border: "1px solid rgba(168,85,247,0.28)",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: "#f5f3ff", fontSize: 13 }}>
                  {u.displayName}{" "}
                  <span
                    className="badge-kind"
                    style={{
                      marginLeft: 6,
                      background:
                        u.role === "owner"
                          ? "rgba(245,158,11,0.25)"
                          : "rgba(139,92,246,0.25)",
                    }}
                  >
                    {u.role.toUpperCase()}
                  </span>
                  {u.role !== "owner" && (
                    <span className="badge-kind" style={{ marginLeft: 6 }}>{planLabel(u)}</span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "#c4b5fd" }}>
                  {u.email} • UID: {u.uid.slice(0, 10)}...
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  className="btn"
                  style={{ fontSize: 11 }}
                  onClick={() =>
                    navigator.clipboard.writeText(`${baseUrl}#/render/portrait?uid=${u.uid}`)
                  }
                >
                  Copy Portrait
                </button>
                <button
                  className="btn"
                  style={{ fontSize: 11 }}
                  onClick={() =>
                    navigator.clipboard.writeText(`${baseUrl}#/render/landscape?uid=${u.uid}`)
                  }
                >
                  Copy Landscape
                </button>
                {u.role !== "owner" && (
                  <>
                    <select
                      className="select"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setStreamerPlan(u, toDays(e.target.value)).catch((x) => setErr(x.message));
                      }}
                    >
                      <option value="">Atur paket...</option>
                      {PLAN_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                    </select>
                    <button
                      className={`btn ${u.active ? "btn-danger" : "btn-primary"}`}
                      style={{ fontSize: 11 }}
                      onClick={() => setStreamerActive(u, !u.active).catch((x) => setErr(x.message))}
                    >
                      {u.active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
