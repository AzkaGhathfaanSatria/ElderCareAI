/**
 * Penyaring jatuh berkelanjutan per kamera (memori proses, tidak disimpan ke DB).
 *
 * Model YOLO menilai tiap frame sendiri-sendiri, sehingga gerakan singkat (menunduk cepat, duduk mendadak)
 * bisa terbaca "Fall" sesaat. Jatuh sungguhan berbeda: postur "Fall" bertahan. Karena itu keputusan diambil
 * dari SEMUA frame (termasuk yang normal / tanpa orang) dalam jendela waktu terakhir:
 *   - cukup banyak frame di jendela (FALL_MIN_SAMPLES),
 *   - jendela terisi cukup lama, bukan ledakan frame sesaat (FALL_MIN_SPAN_RATIO),
 *   - sebagian besar frame berstatus Fall (FALL_RATIO).
 */
const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : d;
};

export interface FallTrackerConfig {
  /** Panjang jendela penilaian (detik). */
  sustainSec: number;
  /** Minimal porsi frame berstatus Fall di jendela (0..1). */
  ratio: number;
  /** Minimal jumlah frame di jendela agar boleh memutuskan. */
  minSamples: number;
  /** Rentang waktu frame pertama-terakhir minimal sebagai porsi jendela (0..1). */
  minSpanRatio: number;
}

export function fallConfigFromEnv(env: NodeJS.ProcessEnv = process.env): FallTrackerConfig {
  return {
    sustainSec: Math.max(1, num(env.FALL_SUSTAIN_SEC, 5)),
    ratio: Math.min(1, Math.max(0.1, num(env.FALL_RATIO, 0.7))),
    minSamples: Math.max(1, Math.round(num(env.FALL_MIN_SAMPLES, 3))),
    minSpanRatio: Math.min(1, Math.max(0, num(env.FALL_MIN_SPAN_RATIO, 0.6))),
  };
}

export interface FallVerdict {
  /** Jatuh dianggap nyata (bertahan di jendela). */
  confirmed: boolean;
  /** Jumlah frame Fall di jendela. */
  fallFrames: number;
  /** Jumlah seluruh frame di jendela. */
  windowFrames: number;
}

interface Sample { t: number; fall: boolean }

const HISTORY_MS = 60_000;
const samples = new Map<number, Sample[]>();

function evaluate(list: Sample[], now: number, cfg: FallTrackerConfig): FallVerdict {
  const from = now - cfg.sustainSec * 1000;
  const win = list.filter((s) => s.t >= from && s.t <= now);
  const fallFrames = win.filter((s) => s.fall).length;
  const windowFrames = win.length;
  if (windowFrames < cfg.minSamples) return { confirmed: false, fallFrames, windowFrames };
  const span = win[windowFrames - 1]!.t - win[0]!.t;
  if (span < cfg.minSpanRatio * cfg.sustainSec * 1000) return { confirmed: false, fallFrames, windowFrames };
  return { confirmed: fallFrames / windowFrames >= cfg.ratio, fallFrames, windowFrames };
}

/** Catat satu frame kamera (fall=true bila ada deteksi Fall di atas ambang) dan nilai jendela terakhir. */
export function recordFrame(cameraId: number, fall: boolean, now = Date.now(), cfg = fallConfigFromEnv()): FallVerdict {
  const list = (samples.get(cameraId) ?? []).filter((s) => s.t >= now - HISTORY_MS);
  list.push({ t: now, fall });
  samples.set(cameraId, list);
  return evaluate(list, now, cfg);
}

/** Status terkini tanpa menambah frame (untuk tampilan overlay). Kedaluwarsa bila frame terakhir sudah lama. */
export function currentVerdict(cameraId: number, now = Date.now(), cfg = fallConfigFromEnv()): FallVerdict {
  const list = samples.get(cameraId) ?? [];
  const last = list[list.length - 1];
  if (!last || now - last.t > cfg.sustainSec * 1000) return { confirmed: false, fallFrames: 0, windowFrames: 0 };
  return evaluate(list, now, cfg);
}

export function resetFallTracker(cameraId?: number) {
  if (cameraId === undefined) samples.clear();
  else samples.delete(cameraId);
}
