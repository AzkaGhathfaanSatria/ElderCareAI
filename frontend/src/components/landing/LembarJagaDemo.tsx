"use client";

import { useState } from "react";

import Badge from "../ui/Badge";
import EcgTrace, { type EcgStatus } from "../ui/EcgTrace";

interface Row {
  name: string;
  age: number;
  bpm: number;
  status: EcgStatus;
  note: string;
}

/** Semua data di sini fiktif; hanya untuk memperlihatkan cara kerja tampilan. */
const BASE: Row[] = [
  { name: "Ibu Sumiati", age: 74, bpm: 78, status: "aman", note: "Stabil" },
  { name: "Bapak Hartono", age: 79, bpm: 104, status: "waspada", note: "SpO2 93%, perlu dipantau" },
  { name: "Ibu Lestari", age: 81, bpm: 71, status: "aman", note: "Stabil" },
];

const ORDER: Record<EcgStatus, number> = { darurat: 0, waspada: 1, offline: 2, aman: 3 };
const BADGE = {
  aman: "success",
  waspada: "warning",
  darurat: "danger",
  offline: "neutral",
} as const;

const FALL_NAME = "Ibu Lestari";

/**
 * Lembar jaga yang bisa dicoba: tombol mensimulasikan jatuh pada Ibu Lestari, barisnya berubah
 * merah dan naik ke atas, dan notifikasi muncul di mockup HP. Tombol kedua mengembalikan.
 */
function LembarJagaDemo() {
  const [fell, setFell] = useState(false);

  const rows: Row[] = BASE.map(
    (r): Row =>
      fell && r.name === FALL_NAME
        ? { ...r, bpm: 126, status: "darurat", note: "Jatuh terdeteksi 10.42" }
        : r,
  ).sort((a, b) => ORDER[a.status] - ORDER[b.status]);

  return (
    <div className="mt-14 grid gap-6 lg:grid-cols-[1fr_19rem] lg:items-start">
      <figure className="kertas-ekg border border-border border-t-2 border-t-ink">
        <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/95 px-5 py-3">
          <div>
            <span className="font-display text-lg font-semibold">Lembar jaga hari ini</span>
            <span className="block text-xs text-muted sm:ml-3 sm:inline">
              Contoh dengan data fiktif
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFell((v) => !v)}
            aria-pressed={fell}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
              fell
                ? "border border-ink/30 text-ink hover:border-ink hover:bg-ink/5"
                : "bg-ink text-white hover:bg-ink-soft"
            }`}
          >
            {fell ? "Kembalikan" : "Simulasikan Ibu Lestari jatuh"}
          </button>
        </figcaption>
        <ul>
          {rows.map((row) => (
            <li
              key={row.name}
              className={`grid items-center gap-x-6 gap-y-2 border-b border-l-4 border-b-border/80 px-5 py-4 last:border-b-0 md:grid-cols-[11rem_1fr_5.5rem_13rem] ${
                row.status === "darurat"
                  ? "border-l-danger bg-danger/[0.05]"
                  : "border-l-transparent"
              }`}
            >
              <div>
                <p className="font-display text-xl font-semibold">{row.name}</p>
                <p className="text-sm text-muted">{row.age} tahun</p>
              </div>
              <EcgTrace status={row.status} className="h-11" />
              <p className="angka text-3xl font-semibold">
                {row.bpm} <span className="font-sans text-sm font-normal text-muted">bpm</span>
              </p>
              <div>
                <Badge variant={BADGE[row.status]}>{row.note}</Badge>
              </div>
            </li>
          ))}
        </ul>
      </figure>

      <div className="mx-auto w-full max-w-[19rem] lg:mx-0">
        <div className="border-2 border-ink bg-surface p-3 [border-radius:1.6rem]">
          <p className="angka px-2 pb-2 text-center text-xs text-muted">
            Contoh notifikasi di HP keluarga
          </p>
          <div className="min-h-44 rounded-lg bg-paper p-3" aria-live="polite">
            {fell ? (
              <div className="border-l-4 border-l-danger bg-surface p-3 shadow-[var(--shadow-card)]">
                <p className="text-xs text-muted">ElderCare AI, 10.42</p>
                <p className="mt-1 font-display text-lg font-semibold leading-tight text-danger">
                  Peringatan darurat: jatuh terdeteksi
                </p>
                <p className="mt-1 text-sm leading-5 text-ink-soft">
                  Pola gerakan Ibu Lestari menunjukkan kemungkinan jatuh. Segera pastikan
                  kondisinya.
                </p>
                <div className="mt-3 flex gap-2 text-xs font-semibold">
                  <span className="rounded-md bg-ink px-3 py-1.5 text-white">Lihat kamera</span>
                  <span className="rounded-md border border-ink/30 px-3 py-1.5">Tandai dibaca</span>
                </div>
              </div>
            ) : (
              <div>
                <div className="border-l-4 border-l-safe bg-surface p-3 shadow-[var(--shadow-card)]">
                  <p className="text-xs text-muted">ElderCare AI, 07.00</p>
                  <p className="mt-1 font-display text-lg font-semibold leading-tight text-ink">
                    Ringkasan pagi: semua stabil
                  </p>
                  <p className="mt-1 text-sm leading-5 text-ink-soft">
                    Tidur Ibu Sumiati 7 jam. Tidak ada kejadian semalam.
                  </p>
                </div>
                <p className="mt-3 px-1 text-center text-xs text-muted">
                  Tekan tombol di samping untuk melihat peringatan jatuh.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LembarJagaDemo;
