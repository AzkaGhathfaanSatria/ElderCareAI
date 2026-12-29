"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import {
  type ConditionRecord,
  type ConditionStatus,
  getConditionHistory,
} from "../../services/backendApi";
import Card from "../ui/Card";

const WINDOW_MS = 24 * 3600_000;

const STATUS_LABEL: Record<ConditionStatus, string> = {
  aman: "Aman",
  waspada: "Waspada",
  bahaya: "Bahaya",
  tidak_ada_data: "Tidak ada data",
};

const STATUS_CLASS: Record<ConditionStatus, string> = {
  aman: "bg-safe/55",
  waspada: "bg-warn",
  bahaya: "bg-danger",
  tidak_ada_data: "bg-transparent",
};

const clock = (d: Date) =>
  d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false });

function readout(r: ConditionRecord) {
  const parts = [`${r.jam}`, STATUS_LABEL[r.status]];
  if (r.detakRata) parts.push(`${Math.round(r.detakRata)} bpm`);
  if (r.spo2) parts.push(`SpO2 ${Math.round(r.spo2)}%`);
  if (r.jatuh) parts.push("jatuh terdeteksi");
  return parts.join(", ");
}

interface DayTimelineProps {
  elderId: string;
}

/**
 * Garis waktu 24 jam: satu pita berwarna per interval pemantauan (aman, waspada, bahaya),
 * dengan penanda segitiga di tempat jatuh terdeteksi. Celah tanpa data dibiarkan kosong.
 */
function DayTimeline({ elderId }: DayTimelineProps) {
  const query = useQuery({
    queryKey: ["riwayat-kondisi", elderId, "24h"],
    queryFn: () => getConditionHistory(elderId, "24h"),
    enabled: Boolean(elderId),
    refetchInterval: 60 * 1000,
    staleTime: 30 * 1000,
  });
  const [active, setActive] = useState<ConditionRecord | null>(null);

  const view = useMemo(() => {
    const data = query.data;
    if (!data) return null;
    const end = Date.now();
    const start = end - WINDOW_MS;
    const intervalMs = Math.max(data.intervalMenit, 1) * 60_000;
    const segments = data.items
      .map((r) => ({ r, t: new Date(r.waktu).getTime() }))
      .filter(({ t }) => t >= start && t <= end + intervalMs)
      .sort((a, b) => a.t - b.t)
      .map(({ r, t }) => {
        // `waktu` adalah akhir periode, jadi pita mencakup interval sebelum waktu itu.
        const left = Math.max(0, ((t - intervalMs - start) / WINDOW_MS) * 100);
        const right = Math.min(100, ((t - start) / WINDOW_MS) * 100);
        return { r, left, width: Math.max(right - left, 0.4) + 0.06 };
      });
    const ticks = Array.from({ length: 7 }, (_, i) => {
      const at = new Date(start + (i * WINDOW_MS) / 6);
      return { left: (i / 6) * 100, label: clock(at) };
    });
    // Beberapa interval berurutan dengan jatuh = satu kejadian: satu penanda di tengah rentangnya.
    const fallRuns: { left: number; width: number; key: string }[] = [];
    for (const seg of segments) {
      if (!seg.r.jatuh) continue;
      const last = fallRuns[fallRuns.length - 1];
      if (last && seg.left - (last.left + last.width) < 0.5) {
        last.width = seg.left + seg.width - last.left;
      } else {
        fallRuns.push({ left: seg.left, width: seg.width, key: seg.r.id });
      }
    }
    const falls = fallRuns.length;
    const adaData = segments.some((s) => s.r.status !== "tidak_ada_data");
    return { segments, ticks, falls, fallRuns, adaData, ringkasan: data.ringkasan };
  }, [query.data]);

  return (
    <Card className="p-5">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-semibold text-ink">24 jam terakhir</h2>
        {view?.adaData && (
          <p className="text-sm text-muted">
            {view.falls > 0 ? `${view.falls} kali jatuh terdeteksi. ` : "Tidak ada jatuh. "}
            {view.ringkasan.waspada + view.ringkasan.bahaya > 0
              ? `${view.ringkasan.waspada} waspada, ${view.ringkasan.bahaya} bahaya.`
              : "Tidak ada kondisi waspada."}
          </p>
        )}
      </header>

      {query.isPending && <p className="py-6 text-sm text-muted">Memuat garis waktu...</p>}
      {query.isError && (
        <p className="py-6 text-sm text-danger">
          Garis waktu belum bisa dimuat. Coba muat ulang halaman.
        </p>
      )}

      {view && !view.adaData && (
        <p className="pb-2 pt-1 text-sm text-muted">
          Belum ada data jam atau kamera dalam 24 jam terakhir, jadi belum bisa dipastikan apakah
          ada kejadian. Garis waktu terisi setelah perangkat mengirim data.
        </p>
      )}

      {view?.adaData && (
        <>
          <div className="relative pt-4">
            <div className="kertas-ekg relative h-9 border border-border">
              {view.segments.map(({ r, left, width }, i) => (
                <button
                  key={r.id}
                  type="button"
                  title={readout(r)}
                  aria-label={readout(r)}
                  onMouseEnter={() => setActive(r)}
                  onFocus={() => setActive(r)}
                  onBlur={() => setActive(null)}
                  className={`absolute top-0 h-full origin-left animate-tumbuh-x ${STATUS_CLASS[r.status]} focus-visible:z-10`}
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    animationDelay: `${Math.min(i * 6, 700)}ms`,
                  }}
                />
              ))}
            </div>
            {view.fallRuns.map(({ key, left, width }) => (
              <span
                key={`j-${key}`}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 -translate-x-1/2 text-danger"
                style={{ left: `${left + width / 2}%` }}
              >
                <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
                  <path d="M7 12 0 0h14z" fill="currentColor" />
                </svg>
              </span>
            ))}
          </div>

          <div className="relative mt-1 h-5 text-xs text-muted" aria-hidden="true">
            {view.ticks.map((t, i) => (
              <span
                key={t.label + String(i)}
                className={`angka absolute ${i === 0 ? "" : i === view.ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
                style={{ left: `${t.left}%` }}
              >
                {t.label}
              </span>
            ))}
          </div>

          <p className="mt-2 min-h-5 text-sm text-ink-soft" aria-live="polite">
            {active ? readout(active) : "Arahkan kursor ke pita untuk melihat rinciannya."}
          </p>

          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            <li className="flex items-center gap-1.5">
              <span className="size-3 bg-safe/55" /> Aman
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-3 bg-warn" /> Waspada
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-3 bg-danger" /> Bahaya
            </li>
            <li className="flex items-center gap-1.5">
              <svg
                width="12"
                height="10"
                viewBox="0 0 14 12"
                aria-hidden="true"
                className="text-danger"
              >
                <path d="M7 12 0 0h14z" fill="currentColor" />
              </svg>
              Jatuh terdeteksi
            </li>
            <li className="flex items-center gap-1.5">
              <span className="kertas-ekg size-3 border border-border" /> Tidak ada data
            </li>
          </ul>
        </>
      )}
    </Card>
  );
}

export default DayTimeline;
