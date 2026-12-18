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
export function toPoseObjects(pose: Pick<PoseResult, "deteksi" | "lebar" | "tinggi" | "rangka">): PoseObject[] {
  const { deteksi } = pose;
  const w = pose.lebar && pose.lebar > 0 ? pose.lebar : 0;
  const h = pose.tinggi && pose.tinggi > 0 ? pose.tinggi : 0;
  if (!w || !h) return [];
  if (pose.rangka) return gabungRangka(deteksi, pose.rangka, w, h);
  if (!deteksi.length) return [];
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

function iou(a: number[], b: number[]): number {
  const x1 = Math.max(a[0]!, b[0]!), y1 = Math.max(a[1]!, b[1]!);
  const x2 = Math.min(a[2]!, b[2]!), y2 = Math.min(a[3]!, b[3]!);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a[2]! - a[0]!) * Math.max(0, a[3]! - a[1]!);
  const areaB = Math.max(0, b[2]! - b[0]!) * Math.max(0, b[3]! - b[1]!);
  const union = areaA + areaB - inter;
  return union > 0 ? inter / union : 0;
}

const IOU_RANGKA = 0.3;

/**
 * Gabungkan: kelas + keyakinan Fall/Non-Fall dari best.pt, titik tubuh (17 titik COCO) dari model rangka.
 * Pasangan dipilih greedy menurut IoU kotak (>= 0.3). Orang yang hanya dilihat model rangka diberi kelas "Orang";
 * deteksi best.pt tanpa pasangan tetap tampil sebagai kotak tanpa titik (titik 12 milik best.pt tidak akurat).
 * Hanya untuk tampilan: alarm jatuh tidak memakai hasil ini.
 */
function gabungRangka(deteksi: PoseResult["deteksi"], rangka: NonNullable<PoseResult["rangka"]>, w: number, h: number): PoseObject[] {
  const pairs: Array<{ i: number; j: number; v: number }> = [];
  deteksi.forEach((d, i) => rangka.forEach((r, j) => {
    const v = iou(d.kotak_xyxy, r.kotak_xyxy);
    if (v >= IOU_RANGKA) pairs.push({ i, j, v });
  }));
  pairs.sort((a, b) => b.v - a.v);
  const dipakaiD = new Map<number, number>();
  const dipakaiR = new Set<number>();
  for (const p of pairs) {
    if (dipakaiD.has(p.i) || dipakaiR.has(p.j)) continue;
    dipakaiD.set(p.i, p.j);
    dipakaiR.add(p.j);
  }
  const norm = (box: number[]): [number, number, number, number] =>
    [r4(clamp01(box[0]! / w)), r4(clamp01(box[1]! / h)), r4(clamp01(box[2]! / w)), r4(clamp01(box[3]! / h))];
  const kp = (k: number[][]) =>
    k.map((p) => [r4(clamp01(p[0]! / w)), r4(clamp01(p[1]! / h)), Math.round((p[2] ?? 1) * 100) / 100] as [number, number, number]);
  const out: PoseObject[] = [];
  deteksi.forEach((d, i) => {
    const j = dipakaiD.get(i);
    out.push({
      kelas: d.kelas,
      confidence: d.confidence,
      kotak: norm(d.kotak_xyxy),
      keypoints: j === undefined ? null : kp(rangka[j]!.keypoints),
    });
  });
  rangka.forEach((r, j) => {
    if (dipakaiR.has(j)) return;
    out.push({ kelas: "Orang", confidence: r.confidence, kotak: norm(r.kotak_xyxy), keypoints: kp(r.keypoints) });
  });
  return out;
}
