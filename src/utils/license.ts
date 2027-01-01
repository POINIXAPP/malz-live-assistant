export type Plan = "trial" | "lifetime" | "pending";

export interface License {
  active?: boolean;
  role?: string;
  plan?: Plan;
  expiresAt?: number;
}

/** Akun lama tanpa field plan dianggap lifetime. Aturan yang sama ada di firestore.rules. */
export function isLicensed(l: License | null | undefined, now = Date.now()): boolean {
  if (!l) return true;
  if (l.active === false) return false;
  if (l.role === "owner" || (l.plan ?? "lifetime") === "lifetime") return true;
  return l.plan === "trial" && (l.expiresAt ?? 0) > now;
}

export function planLabel(l: License, now = Date.now()): string {
  if (l.active === false) return "Nonaktif";
  if (l.role === "owner" || (l.plan ?? "lifetime") === "lifetime") return "Lifetime";
  if (l.plan === "pending") return "Menunggu aktivasi";
  const left = (l.expiresAt ?? 0) - now;
  if (left <= 0) return "Trial habis";
  const hours = Math.ceil(left / 3_600_000);
  return hours > 48 ? `Trial ${Math.ceil(hours / 24)} hari lagi` : `Trial ${hours} jam lagi`;
}
