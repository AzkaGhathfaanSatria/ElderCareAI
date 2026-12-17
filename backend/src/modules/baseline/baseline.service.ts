import prisma from "../../lib/prisma";
import { aiEnabled, trainWearableBaseline } from "../../integrations/aiClient";
import {
  FEATURE_KEYS, FEATURE_META, MAX_JAM_LATIH, VERSI_POLA, buildPola, isAnomalous, isPolaV2, score, toAiRow, toHourRows,
  type FeatureKey, type PolaV2, type RawReading,
} from "./baseline.stats";

/**
 * Baseline perilaku per lansia (FR-04), dari data jam pintar: detak jantung, SpO2, suhu, HRV, langkah, jarak, kalori.
 * Dihitung di backend (median + MAD per jam/bagian hari, lihat baseline.stats) sehingga tidak butuh akselerometer/giroskop
 * dan tidak bergantung pada layanan AI. Sebelum data cukup (cold start) tidak ada baseline pribadi.
 */
const COLD_START_DAYS = Number(process.env.BASELINE_COLD_START_DAYS ?? 7);
const MIN_SAMPLES = Number(process.env.BASELINE_MIN_SAMPLES ?? 72); // jam berdata (bukan pembacaan per menit)
const WINDOW_DAYS = 14; // riwayat yang dipakai melatih
const EXCLUDE_AROUND_ALERT_MS = 60 * 60_000; // jam di sekitar alert tidak dianggap "normal"
const REFRESH_AFTER_MS = 24 * 3600_000;

export const FEATURES = FEATURE_KEYS.map((key) => ({ key, label: FEATURE_META[key].label, unit: FEATURE_META[key].unit }));

async function wearableIds(idLansia: number) {
  const w = await prisma.wearable.findMany({ where: { idLansia }, select: { id: true } });
  return w.map((x) => x.id);
}

const readingSelect = {
  timestamp: true, detakJantung: true, oxygenLevel: true, temperature: true,
  heartRateVariability: true, steps: true, distanceMeters: true, caloriesKcal: true,
} as const;

export async function loadReadings(ids: number[], since: Date): Promise<RawReading[]> {
  return prisma.wearableData.findMany({
    where: { idWearable: { in: ids }, timestamp: { gte: since } },
    orderBy: { timestamp: "asc" },
    select: readingSelect,
  });
}

export async function latestBaseline(idLansia: number) {
  return prisma.baseline.findFirst({ where: { idLansia }, orderBy: { tanggalDibentuk: "desc" } });
}

/** Ringkasan data yang sudah terkumpul: jumlah jam yang punya detak jantung dan rentang harinya. */
export async function dataProgress(idLansia: number) {
  const ids = await wearableIds(idLansia);
  const rows = toHourRows(await loadReadings(ids, new Date(Date.now() - WINDOW_DAYS * 86400_000)));
  const withHr = rows.filter((r) => r.heart_rate !== null);
  const samples = withHr.length;
  const days = samples > 1 ? (withHr[samples - 1]!.hour - withHr[0]!.hour) / 24 : 0;
  return { samples, days: Math.round(days * 10) / 10, ready: samples >= MIN_SAMPLES && days >= COLD_START_DAYS };
}

export interface BaselineStatus {
  status: "belajar" | "aktif";
  aiEnabled: boolean;
  daysCollected: number;
  daysRequired: number;
  samples: number;
  samplesRequired: number;
  updatedAt: string | null;
  zThreshold: number | null;
  fitur: { key: string; label: string; unit: string; normal: number | null; current: number | null; status: "Normal" | "Berubah" | null }[];
}

export async function baselineStatus(idLansia: number): Promise<BaselineStatus> {
  const [progress, base, ids] = await Promise.all([dataProgress(idLansia), latestBaseline(idLansia), wearableIds(idLansia)]);
  const pola = base && isPolaV2(base.polaNormal) ? base.polaNormal : null;

  // Nilai "sekarang" = jam terakhir yang punya data (rata-rata/jumlah jam itu), dibandingkan dengan pola jam yang sama.
  const hourRows = pola ? toHourRows(await loadReadings(ids, new Date(Date.now() - 36 * 3600_000))) : [];
  return {
    status: pola ? "aktif" : "belajar",
    aiEnabled,
    daysCollected: progress.days,
    daysRequired: COLD_START_DAYS,
    samples: progress.samples,
    samplesRequired: MIN_SAMPLES,
    updatedAt: base ? base.tanggalDibentuk.toISOString() : null,
    zThreshold: pola ? pola.z_threshold : null,
    fitur: FEATURE_KEYS.map((key) => {
      const meta = FEATURE_META[key];
      const last = [...hourRows].reverse().find((r) => r[key] !== null);
      const current = last ? (last[key] as number) : null;
      const d = pola && last && current !== null ? score(pola, key, current, last.hour) : null;
      return {
        key, label: meta.label, unit: meta.unit,
        normal: d ? d.normal : null,
        current: current === null ? null : Math.round(current * 100) / 100,
        status: !pola || !d ? null : isAnomalous(pola, d) ? "Berubah" : "Normal",
      };
    }),
  };
}

export type TrainResult = { ok: true; baselineId: number } | { ok: false; reason: string; code: 400 | 503 };

/** Latih (atau latih ulang) baseline satu lansia. Gagal dengan alasan jelas bila data belum cukup. */
export async function trainElderBaseline(idLansia: number): Promise<TrainResult> {
  // Model AI per lansia adalah bagian wajib baseline, jadi tanpa layanan AI baseline tidak dibentuk.
  if (!aiEnabled) return { ok: false, code: 503, reason: "Layanan AI belum aktif (AI_SERVICE_URL belum diatur)." };

  const progress = await dataProgress(idLansia);
  if (!progress.ready) {
    return {
      ok: false,
      code: 400,
      reason: `Data belum cukup: terkumpul ${progress.days} dari ${COLD_START_DAYS} hari dan ${progress.samples} dari ${MIN_SAMPLES} jam berdata.`,
    };
  }

  const ids = await wearableIds(idLansia);
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const [readings, alerts] = await Promise.all([
    loadReadings(ids, since),
    prisma.alert.findMany({ where: { idLansia, waktuDeteksi: { gte: since } }, select: { waktuDeteksi: true } }),
  ]);

  // Buang jam di sekitar alert agar kejadian abnormal tidak masuk ke "pola normal".
  const alertHours = alerts.map((a) => Math.floor(a.waktuDeteksi.getTime() / 3600_000));
  const nearAlert = (hour: number) => alertHours.some((h) => Math.abs(h - hour) <= EXCLUDE_AROUND_ALERT_MS / 3600_000);
  // Jam yang sedang berjalan belum lengkap (jumlah langkah masih sebagian), jangan dipakai belajar.
  const currentHour = Math.floor(Date.now() / 3600_000);
  const rows = toHourRows(readings).filter((r) => r.hour < currentHour && !nearAlert(r.hour));

  const pola = buildPola(rows);
  if (Object.keys(pola.fitur).length === 0) {
    return { ok: false, code: 400, reason: "Data normal belum cukup setelah membuang jam di sekitar alert." };
  }

  // Latih model AI per lansia (multivariat) pada baris jam normal; hasilnya (ambang) disimpan bersama pola statistik.
  const jam = rows.slice(-MAX_JAM_LATIH).map((r) => toAiRow(r));
  const ai = await trainWearableBaseline(jam);
  if (!ai) return { ok: false, code: 503, reason: "Layanan AI tidak dapat membentuk baseline saat ini." };
  pola.jam = jam;
  pola.iso = ai.iso;

  const saved = await prisma.baseline.create({
    data: { idLansia, polaNormal: pola as unknown as object, versiModel: `${VERSI_POLA}|${ai.versi_model}`.slice(0, 50) },
  });
  return { ok: true, baselineId: saved.id };
}

/**
 * Penjadwal sederhana (tanpa Redis): tiap interval, latih ulang baseline lansia yang punya data baru
 * bila belum punya baseline atau baseline-nya lebih tua dari 24 jam.
 */
export function startBaselineScheduler() {
  const delayMs = Number(process.env.BASELINE_SCHEDULER_DELAY_SEC ?? 60) * 1000;
  const everyMs = Number(process.env.BASELINE_SCHEDULER_INTERVAL_MIN ?? 360) * 60_000;

  const run = async () => {
    try {
      const recent = await prisma.wearableData.findMany({
        where: { timestamp: { gte: new Date(Date.now() - 2 * 86400_000) } },
        distinct: ["idWearable"],
        select: { idWearable: true },
      });
      const wearables = await prisma.wearable.findMany({ where: { id: { in: recent.map((r) => r.idWearable) } }, select: { idLansia: true } });
      for (const idLansia of new Set(wearables.map((w) => w.idLansia))) {
        const base = await latestBaseline(idLansia);
        if (base && Date.now() - base.tanggalDibentuk.getTime() < REFRESH_AFTER_MS) continue;
        const r = await trainElderBaseline(idLansia);
        if (r.ok) console.log(`[baseline] lansia ${idLansia}: baseline #${r.baselineId} dibentuk`);
      }
    } catch (e) {
      console.error("[baseline] penjadwal gagal:", (e as Error).message);
    }
  };

  setTimeout(run, delayMs).unref();
  setInterval(run, everyMs).unref();
}
