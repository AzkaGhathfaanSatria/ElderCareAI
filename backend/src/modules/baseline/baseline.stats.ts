/**
 * Baseline pola normal per lansia dari data jam pintar (Health Connect), TANPA akselerometer/giroskop.
 * Fitur: detak jantung, SpO2, suhu, HRV, serta langkah/jarak/kalori. Data diringkas per jam, lalu
 * pola normal = median + MAD (tahan outlier) per fitur DAN per bagian hari, karena langkah/kalori/HR
 * sangat bergantung jam (tidur vs siang). Murni fungsi, tidak menyentuh database.
 */

import type { WearableHourRow, WearableIso, WearableScore } from "../../integrations/aiClient";

export const VERSI_POLA = "wearable-v2";
export type FeatureKey = "heart_rate" | "oxygen_level" | "temperature" | "heart_rate_variability" | "steps" | "distance_m" | "calories_kcal";
export type Period = 0 | 1 | 2 | 3; // 0 = 00-06, 1 = 06-12, 2 = 12-18, 3 = 18-24 (WIB)

export const FEATURE_META: Record<FeatureKey, { label: string; unit: string; side: "both" | "low"; minScale: number; kind: "vital" | "activity" }> = {
  heart_rate: { label: "Detak jantung", unit: "BPM", side: "both", minScale: 4, kind: "vital" },
  oxygen_level: { label: "Saturasi oksigen (SpO₂)", unit: "%", side: "low", minScale: 1, kind: "vital" },
  temperature: { label: "Suhu tubuh", unit: "°C", side: "both", minScale: 0.25, kind: "vital" },
  heart_rate_variability: { label: "Variabilitas detak (HRV)", unit: "ms", side: "both", minScale: 6, kind: "vital" },
  steps: { label: "Langkah per jam", unit: "langkah", side: "both", minScale: 60, kind: "activity" },
  distance_m: { label: "Jarak per jam", unit: "m", side: "both", minScale: 50, kind: "activity" },
  calories_kcal: { label: "Kalori per jam", unit: "kkal", side: "both", minScale: 6, kind: "activity" },
};
export const FEATURE_KEYS = Object.keys(FEATURE_META) as FeatureKey[];

/** Ringkasan satu jam. Nilai null = jam itu tidak punya data metrik tersebut. */
export type HourRow = { hour: number; } & Record<FeatureKey, number | null>; // hour = epoch jam (ms / 3600000)

export interface RawReading {
  timestamp: Date;
  detakJantung: number | null;
  oxygenLevel: number | null;
  temperature: number | null;
  heartRateVariability: number | null;
  steps: number | null;
  distanceMeters: number | null;
  caloriesKcal: number | null;
}

const WIB_MS = 7 * 3600_000;
export const periodOf = (hour: number): Period => (Math.floor((((hour * 3600_000 + WIB_MS) / 3600_000) % 24 + 24) % 24 / 6) as Period);
export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length === 0 ? NaN : s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** Ringkas pembacaan per jam: vital = rata-rata (SpO2 = rata-rata juga), aktivitas = jumlah. */
export function toHourRows(readings: RawReading[]): HourRow[] {
  const by = new Map<number, RawReading[]>();
  for (const r of readings) {
    const h = Math.floor(r.timestamp.getTime() / 3600_000);
    (by.get(h) ?? by.set(h, []).get(h)!).push(r);
  }
  const avg = (rs: RawReading[], f: (r: RawReading) => number | null) => {
    const v = rs.map(f).filter((x): x is number => x !== null);
    return v.length ? mean(v) : null;
  };
  const sum = (rs: RawReading[], f: (r: RawReading) => number | null) => {
    const v = rs.map(f).filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  };
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([hour, rs]) => ({
    hour,
    heart_rate: avg(rs, (r) => r.detakJantung),
    oxygen_level: avg(rs, (r) => r.oxygenLevel),
    temperature: avg(rs, (r) => r.temperature),
    heart_rate_variability: avg(rs, (r) => r.heartRateVariability),
    steps: sum(rs, (r) => r.steps),
    distance_m: sum(rs, (r) => r.distanceMeters),
    calories_kcal: sum(rs, (r) => r.caloriesKcal),
  }));
}

export interface FeatureStat { median: number; skala: number; n: number }
export interface PolaV2 {
  versi: typeof VERSI_POLA;
  z_threshold: number;
  n_jam: number;
  /** Per fitur: pola umum + pola per bagian hari (dipakai bila bagian hari itu cukup datanya). */
  fitur: Partial<Record<FeatureKey, { semua: FeatureStat; periode: Partial<Record<Period, FeatureStat>> }>>;
  /** Baris jam latih untuk model AI per lansia (layanan AI stateless: baris ini dikirim ulang saat menilai). */
  jam?: WearableHourRow[];
  /** Ambang model AI hasil pelatihan. Tanpa ini (baseline lama) konfirmasi AI dilewati. */
  iso?: WearableIso;
}

export const MAX_JAM_LATIH = 336; // 14 hari

export function toAiRow(r: HourRow, hourForPeriod = r.hour): WearableHourRow {
  const round = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
  return {
    periode: periodOf(hourForPeriod),
    heart_rate: round(r.heart_rate), oxygen_level: round(r.oxygen_level), temperature: round(r.temperature),
    heart_rate_variability: round(r.heart_rate_variability), steps: round(r.steps), distance_m: round(r.distance_m), calories_kcal: round(r.calories_kcal),
  };
}

export interface Candidate { vec: number; dev: Deviation }
export type Decision = { kind: "stat"; cand: Candidate } | { kind: "ai"; vec: number; fitur: string | null };

/**
 * Putusan akhir: kandidat statistik (z-score per metrik) baru jadi alert bila DIKONFIRMASI model AI (kejanggalan
 * multivariat). Model AI juga bisa menemukan sendiri pola kombinasi yang sangat janggal (kind "ai") walau tiap
 * metrik belum melewati ambang. Bila AI tidak terjangkau (ai === null) kandidat statistik tetap lolos, supaya
 * gangguan layanan AI tidak membungkam peringatan kesehatan.
 */
export function decide(cands: Candidate[], ai: WearableScore[] | null): Decision[] {
  const out: Decision[] = [];
  const withStat = new Set(cands.map((c) => c.vec));
  for (const c of cands) {
    if (ai === null || ai[c.vec]?.anomali) out.push({ kind: "stat", cand: c });
  }
  if (ai) {
    ai.forEach((a, vec) => {
      if (a.sangat_anomali && !withStat.has(vec)) out.push({ kind: "ai", vec, fitur: a.fitur_penyebab });
    });
  }
  return out;
}

export const MIN_HOURS_PER_FEATURE = 24; // jam berdata minimal agar sebuah fitur ikut dinilai
export const MIN_HOURS_PER_PERIOD = 8;
const DEFAULT_Z = 4;

function stat(values: number[], minScale: number, relFloor: number): FeatureStat {
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  // 1.4826*MAD ~ simpangan baku; dasar skala mencegah pembagi ~0 (mis. langkah selalu 0 saat tidur).
  return { median: med, skala: Math.max(1.4826 * mad, minScale, Math.abs(med) * relFloor), n: values.length };
}

export function buildPola(rows: HourRow[], zThreshold = DEFAULT_Z): PolaV2 {
  const fitur: PolaV2["fitur"] = {};
  for (const key of FEATURE_KEYS) {
    const withVal = rows.filter((r) => r[key] !== null);
    if (withVal.length < MIN_HOURS_PER_FEATURE) continue;
    const minScale = FEATURE_META[key].minScale;
    // Aktivitas bervariasi proporsional (lantai relatif); vital (SpO2/suhu) tidak boleh dilonggarkan relatif.
    const relFloor = FEATURE_META[key].kind === "activity" ? 0.05 : 0;
    const periode: Partial<Record<Period, FeatureStat>> = {};
    for (const p of [0, 1, 2, 3] as Period[]) {
      const v = withVal.filter((r) => periodOf(r.hour) === p).map((r) => r[key] as number);
      if (v.length >= MIN_HOURS_PER_PERIOD) periode[p] = stat(v, minScale, relFloor);
    }
    fitur[key] = { semua: stat(withVal.map((r) => r[key] as number), minScale, relFloor), periode };
  }
  return { versi: VERSI_POLA, z_threshold: zThreshold, n_jam: rows.length, fitur };
}

export const isPolaV2 = (x: unknown): x is PolaV2 => typeof x === "object" && x !== null && (x as { versi?: unknown }).versi === VERSI_POLA;

export interface Deviation { key: FeatureKey; value: number; normal: number; z: number; arah: "tinggi" | "rendah" }

/** Skor penyimpangan satu nilai terhadap pola; null bila fitur tidak punya pola. z bertanda (+ = di atas normal). */
export function score(pola: PolaV2, key: FeatureKey, value: number, hour: number): Deviation | null {
  const f = pola.fitur[key];
  if (!f) return null;
  const s = f.periode[periodOf(hour)] ?? f.semua;
  const z = (value - s.median) / s.skala;
  return { key, value, normal: s.median, z, arah: z >= 0 ? "tinggi" : "rendah" };
}

/** Apakah penyimpangan itu dianggap anomali (SpO2 hanya sisi rendah). */
export function isAnomalous(pola: PolaV2, d: Deviation): boolean {
  const side = FEATURE_META[d.key].side;
  const z = side === "low" ? -d.z : Math.abs(d.z);
  return z > pola.z_threshold;
}
