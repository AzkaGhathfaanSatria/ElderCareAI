import type { PoseResult } from "../../integrations/aiClient";

/** Satu orang terdeteksi, koordinat DINORMALKAN 0..1 terhadap frame (bebas resolusi, siap digambar di atas video). */
export interface PoseObject {
  kelas: string;
  confidence: number;
  /** [x1, y1, x2, y2] */
  kotak: [number, number, number, number];
  /** [x, y, confidence] per titik tubuh; null bila model tidak mengeluarkan keypoint. */
  keypoints: Array<[number, number, number]> | null;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Ubah hasil YOLO (piksel) ke koordinat 0..1. Bila ukuran frame tidak dikirim layanan AI (versi lama),
 * diperkirakan dari koordinat terbesar yang ada; hasilnya kembali kosong bila tidak bisa ditentukan.
 */
export function toPoseObjects(pose: Pick<PoseResult, "deteksi" | "lebar" | "tinggi">): PoseObject[] {
  const { deteksi } = pose;
  if (!deteksi.length) return [];
  const w = pose.lebar && pose.lebar > 0 ? pose.lebar : 0;
  const h = pose.tinggi && pose.tinggi > 0 ? pose.tinggi : 0;
  if (!w || !h) return [];
  return deteksi.map((d) => {
    const [x1, y1, x2, y2] = d.kotak_xyxy;
    return {
      kelas: d.kelas,
      confidence: d.confidence,
      kotak: [r4(clamp01(x1! / w)), r4(clamp01(y1! / h)), r4(clamp01(x2! / w)), r4(clamp01(y2! / h))],
      keypoints: d.keypoints
        ? d.keypoints.map((k) => [r4(clamp01(k[0]! / w)), r4(clamp01(k[1]! / h)), Math.round((k[2] ?? 1) * 100) / 100] as [number, number, number])
        : null,
    };
  });
}
