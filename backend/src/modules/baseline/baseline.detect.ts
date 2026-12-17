import prisma from "../../lib/prisma";
import { raiseAlert } from "../alerts/alert.engine";
import { latestBaseline } from "./baseline.service";
import { scoreWearableBaseline, type WearableHourRow, type WearableScore } from "../../integrations/aiClient";
import { FEATURE_KEYS, FEATURE_META, decide, isAnomalous, isPolaV2, score, toAiRow, toHourRows, type Candidate, type FeatureKey, type HourRow, type RawReading } from "./baseline.stats";

const COOLDOWN_MIN = Number(process.env.ALERT_COOLDOWN_MIN ?? 30);
const VITAL_WINDOW_MIN = 30; // rata-rata vital 30 menit terakhir (meredam pembacaan tunggal yang meleset)
const MIN_VITAL_POINTS = 3;
const ACTIVITY_LOOKBACK_H = 3; // data jam sering tiba terlambat: periksa beberapa jam penuh terakhir

const NAMA: Record<FeatureKey, string> = {
  heart_rate: "detak jantung", oxygen_level: "saturasi oksigen", temperature: "suhu tubuh", heart_rate_variability: "HRV",
  steps: "jumlah langkah", distance_m: "jarak tempuh", calories_kcal: "kalori terbakar",
};

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * Bandingkan data jam pintar terbaru dengan pola normal lansia itu (baseline v2).
 *  - Vital (BPM, SpO2, suhu, HRV): rata-rata 30 menit terakhir vs pola bagian hari yang sama.
 *  - Aktivitas (langkah, jarak, kalori): jumlah per jam PENUH vs pola jam itu (jam berjalan belum lengkap, jadi dilewati).
 * Kandidat statistik dikonfirmasi model AI per lansia (lihat decide). Tanpa baseline pribadi (cold start) tidak membuat alert; aturan ambang detak jantung tetap jalan di evaluateWearable.
 */
export async function evaluateBaselineAnomaly(idWearable: number, idLansia: number, now = new Date()) {
  const base = await latestBaseline(idLansia);
  if (!base || !isPolaV2(base.polaNormal)) return [];
  const pola = base.polaNormal;

  // Mulai tepat di batas jam supaya setiap jam penuh yang dinilai berisi data utuh (bukan potongan).
  const since = new Date((Math.floor(now.getTime() / 3600_000) - ACTIVITY_LOOKBACK_H) * 3600_000);
  const readings: RawReading[] = await prisma.wearableData.findMany({
    where: { idWearable, timestamp: { gte: since, lte: now } },
    orderBy: { timestamp: "asc" },
    select: { timestamp: true, detakJantung: true, oxygenLevel: true, temperature: true, heartRateVariability: true, steps: true, distanceMeters: true, caloriesKcal: true },
  });
  if (readings.length === 0) return [];

  const nowHour = Math.floor(now.getTime() / 3600_000);
  const hourRows = toHourRows(readings);
  const fullHours = hourRows.filter((r) => r.hour < nowHour);

  // Vektor yang dinilai model AI: [0] = vital sekarang (rata-rata 30 menit; aktivitas netral), sisanya = jam penuh terakhir.
  const vectors: WearableHourRow[] = [];
  const cands: Candidate[] = [];
  const scopes: string[] = [];
  const labels: string[] = [];

  const recent = readings.filter((r) => r.timestamp.getTime() >= now.getTime() - VITAL_WINDOW_MIN * 60_000);
  const pick: Record<string, (r: RawReading) => number | null> = {
    heart_rate: (r) => r.detakJantung, oxygen_level: (r) => r.oxygenLevel, temperature: (r) => r.temperature, heart_rate_variability: (r) => r.heartRateVariability,
  };
  const vitalNow: Record<string, number | null> = {};
  for (const key of FEATURE_KEYS.filter((k) => FEATURE_META[k].kind === "vital")) {
    const v = recent.map(pick[key]!).filter((x): x is number => x !== null);
    vitalNow[key] = v.length >= MIN_VITAL_POINTS ? mean(v) : null;
  }
  if (Object.values(vitalNow).some((x) => x !== null)) {
    const idx = vectors.length;
    vectors.push(toAiRow({ hour: nowHour, heart_rate: null, oxygen_level: null, temperature: null, heart_rate_variability: null, steps: null, distance_m: null, calories_kcal: null, ...vitalNow } as HourRow));
    scopes.push(`v:${Math.floor(now.getTime() / (COOLDOWN_MIN * 60_000))}`);
    labels.push("tanda vital");
    for (const key of FEATURE_KEYS.filter((k) => FEATURE_META[k].kind === "vital")) {
      const val = vitalNow[key];
      if (val === null || val === undefined) continue;
      const dev = score(pola, key, val, nowHour);
      if (dev && isAnomalous(pola, dev)) cands.push({ vec: idx, dev });
    }
  }
  for (const row of fullHours) {
    const idx = vectors.length;
    vectors.push(toAiRow(row));
    scopes.push(`a:${row.hour}`);
    labels.push("aktivitas/tanda vital per jam");
    for (const key of FEATURE_KEYS.filter((k) => FEATURE_META[k].kind === "activity")) {
      const val = row[key];
      if (val === null) continue;
      const dev = score(pola, key, val, row.hour);
      if (dev && isAnomalous(pola, dev)) cands.push({ vec: idx, dev });
    }
  }
  if (vectors.length === 0) return [];

  // Konfirmasi model AI per lansia. Tanpa AI/baseline lama tanpa baris latih: null -> statistik saja (tidak membungkam alert).
  let ai: WearableScore[] | null = null;
  if (pola.jam && pola.jam.length > 0) {
    ai = (await scoreWearableBaseline(pola.jam, vectors))?.hasil ?? null;
    if (ai === null) console.error("[baseline] model AI tidak tersedia, memakai statistik saja");
  }

  const raised = [];
  for (const dec of decide(cands, ai)) {
    let jenis: string;
    let dedupKey: string;
    if (dec.kind === "stat") {
      const { dev, vec } = dec.cand;
      const nama = NAMA[dev.key];
      const unit = FEATURE_META[dev.key].unit;
      // Kolom jenis_anomali maksimal 100 karakter.
      jenis = `Anomali ${nama} ${dev.arah === "tinggi" ? "terlalu tinggi" : "terlalu rendah"}: ${Math.round(dev.value * 10) / 10} ${unit} (normal ${Math.round(dev.normal * 10) / 10})`.slice(0, 100);
      dedupKey = `base:${idLansia}:${dev.key}:${scopes[vec]}`;
    } else {
      const f = dec.fitur && dec.fitur in NAMA ? NAMA[dec.fitur as FeatureKey] : "kombinasi data";
      jenis = `Pola ${labels[dec.vec]} tidak biasa (terutama ${f}) menurut AI`.slice(0, 100);
      dedupKey = `base:${idLansia}:ai:${scopes[dec.vec]}`;
    }
    const a = await raiseAlert({ idLansia, jenis, severity: "sedang", dedupKey, idBaseline: base.id });
    if (a) raised.push(a);
  }
  return raised;
}
