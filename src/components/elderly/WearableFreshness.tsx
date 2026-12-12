"use client";

import { useEffect, useState } from "react";

const STALE_MIN = 30;

function ago(ms: number) {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} menit lalu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
}

/**
 * Kapan jam pintar terakhir mengirim data. Berubah jadi peringatan bila data sudah lebih dari 30 menit,
 * supaya terlihat jika jam berhenti sinkron (nilai di kartu di bawah bisa saja sudah basi).
 */
export default function WearableFreshness({ lastDataAt }: { lastDataAt: string | null | undefined }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  if (!lastDataAt) {
    return (
      <p className="mb-2 text-xs text-warn" role="status">
        Belum ada data dari jam pintar.
      </p>
    );
  }
  const at = new Date(lastDataAt);
  if (now === null || Number.isNaN(at.getTime())) return <p className="mb-2 text-xs text-muted">&nbsp;</p>;

  const age = now - at.getTime();
  const stale = age > STALE_MIN * 60_000;
  return (
    <p className={`mb-2 text-xs ${stale ? "text-warn" : "text-muted"}`} role="status">
      Data jam terakhir: {at.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} (
      {ago(age)})
      {stale && " — jam belum mengirim data baru. Buka aplikasi jam (Aolon) lalu aplikasi ElderCare agar sinkron."}
    </p>
  );
}
