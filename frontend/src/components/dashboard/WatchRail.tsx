"use client";

import { ecgStatusFor } from "../../lib/healthStatus";
import type { ElderCareData } from "../../types/elderCare";
import EcgTrace, { type EcgStatus } from "../ui/EcgTrace";

const ORDER: Record<EcgStatus, number> = { darurat: 0, waspada: 1, offline: 2, aman: 3 };

const STATUS_TEXT: Record<EcgStatus, string> = {
  darurat: "Darurat",
  waspada: "Perlu dicek",
  offline: "Belum ada data",
  aman: "Stabil",
};

interface WatchRailProps {
  items: ElderCareData[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/** Alasan singkat untuk status "perlu dicek", supaya keluarga tahu apa yang dilihat sistem. */
function alasanWaspada(health: ElderCareData["health"]): string {
  if (health.heartRate > 100) return "Detak jantung tinggi";
  if (health.heartRate > 0 && health.heartRate < 50) return "Detak jantung rendah";
  if (health.oxygen !== undefined && health.oxygen > 0 && health.oxygen < 95)
    return "Oksigen rendah";
  return STATUS_TEXT.waspada;
}

/** Daftar semua lansia, yang paling butuh perhatian di atas. Memilih satu mengganti isi layar utama. */
function WatchRail({ items, selectedId, onSelect }: WatchRailProps) {
  const rows = items
    .map((item) => ({
      item,
      status: ecgStatusFor(item.health, item.alert, item.elderly.wearableStatus === "Terhubung"),
    }))
    .sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] || a.item.elderly.name.localeCompare(b.item.elderly.name),
    );
  const needAttention = rows.filter((r) => r.status === "darurat" || r.status === "waspada").length;

  return (
    <nav
      aria-label="Daftar lansia"
      className="border border-border border-t-2 border-t-ink bg-surface"
    >
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-xl font-semibold text-ink">Lembar jaga</h2>
        <p className="text-sm text-muted">
          {needAttention > 0 ? `${needAttention} lansia perlu perhatian.` : "Semua lansia stabil."}
        </p>
      </div>
      <ul>
        {rows.map(({ item, status }, index) => {
          const { elderly, health } = item;
          const selected = elderly.id === selectedId;
          return (
            <li
              key={elderly.id}
              className="animate-fade-up border-b border-border last:border-b-0"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <button
                type="button"
                onClick={() => onSelect(elderly.id)}
                aria-current={selected ? "true" : undefined}
                className={`block w-full border-l-4 px-4 py-3 text-left transition-colors hover:bg-ink/[0.04] ${
                  status === "darurat"
                    ? "border-l-danger"
                    : selected
                      ? "border-l-accent"
                      : "border-l-transparent"
                } ${selected ? "bg-accent/[0.06]" : ""}`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-display text-lg font-semibold text-ink">
                    {elderly.name}
                  </span>
                  <span className="angka shrink-0 text-xl font-semibold text-ink">
                    {health.heartRate > 0 ? health.heartRate : "–"}
                  </span>
                </span>
                <EcgTrace status={status} className="my-1.5 h-6" />
                <span className="flex items-center justify-between text-xs text-muted">
                  <span>{status === "waspada" ? alasanWaspada(health) : STATUS_TEXT[status]}</span>
                  {selected && <span className="font-semibold text-accent-dark">Ditampilkan</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default WatchRail;
