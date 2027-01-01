import { useEffect, useState } from "react";
import { subscribeLicense } from "../services/cloudService";
import { isLicensed, License } from "./license";

/** Dipakai halaman publik (render / chat) untuk mati sendiri saat trial habis */
export function useLicense(uid: string | null) {
  const [state, setState] = useState<{ uid: string | null; license: License | null } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!uid) return;
    return subscribeLicense(uid, (license) => {
      setNow(Date.now());
      setState({ uid, license });
    });
  }, [uid]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const ready = !uid || state?.uid === uid;
  return { ready, ok: ready && isLicensed(uid ? state?.license : null, now) };
}
