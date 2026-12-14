"use client";

import { useEffect, useRef } from "react";
import type { CameraPoseObject } from "../../services/backendApi";

/** Sambungan titik tubuh YOLO-pose (format COCO, 17 titik). */
const COCO_SKELETON: Array<[number, number]> = [
  [0, 1], [0, 2], [1, 3], [2, 4], // kepala
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], // bahu & lengan
  [5, 11], [6, 12], [11, 12], // badan
  [11, 13], [13, 15], [12, 14], [14, 16], // kaki
];
/**
 * Rangka model fall-detection (Roboflow caterpillar-dlcux/fall-detection-apsso), 12 titik:
 * 0 kepala, 1 leher/dada, 2 tengah badan, 3 pinggul, 4 lutut, 5 kaki, 6 lutut, 7 kaki,
 * 8 siku, 9 tangan, 10 siku, 11 tangan (urutan dibaca dari gambar berlabel dataset).
 */
const FALL12_SKELETON: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], // kepala - badan - pinggul
  [3, 4], [4, 5], [3, 6], [6, 7], // kaki
  [1, 8], [8, 9], [1, 10], [10, 11], // lengan
];
const KP_MIN_CONF = 0.3;

function isFall(kelas: string) {
  const k = kelas.toLowerCase().replace(/_/g, "-");
  return k.includes("fall") && !/^(non|no-|not)/.test(k);
}

interface PoseOverlayProps {
  objek: CameraPoseObject[];
  /** Fall sudah bertahan (lolos penyaring server). Sebelum itu deteksi Fall ditampilkan kuning sebagai dugaan. */
  jatuhKonfirmasi?: boolean;
  /** Elemen <img> video; dipakai untuk menghitung area gambar sebenarnya (object-contain). */
  imgRef: React.RefObject<HTMLImageElement | null>;
}

/**
 * Menggambar kotak, label kelas + confidence, titik tubuh, dan rangka hasil YOLO di atas video.
 * Koordinat sudah 0..1 sehingga cukup dipetakan ke area gambar yang tampil (tanpa bar hitam object-contain).
 */
export default function PoseOverlay({ objek, jatuhKonfirmasi = false, imgRef }: PoseOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const draw = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(box.width * dpr);
      canvas.height = Math.round(box.height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, box.width, box.height);

      // Area gambar sebenarnya di dalam elemen (object-fit: contain).
      const nw = img.naturalWidth || 16;
      const nh = img.naturalHeight || 9;
      const scale = Math.min(box.width / nw, box.height / nh);
      const w = nw * scale;
      const h = nh * scale;
      const ox = (box.width - w) / 2;
      const oy = (box.height - h) / 2;
      const px = (x: number) => ox + x * w;
      const py = (y: number) => oy + y * h;

      for (const o of objek) {
        const dugaan = isFall(o.kelas) && !jatuhKonfirmasi;
        const color = isFall(o.kelas) ? (dugaan ? "#f59e0b" : "#ef4444") : "#22c55e";
        const [x1, y1, x2, y2] = o.kotak;

        // Rangka dan titik tubuh.
        if (o.keypoints) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#facc15";
          const skeleton =
            o.keypoints.length === 17 ? COCO_SKELETON : o.keypoints.length === 12 ? FALL12_SKELETON : null;
          if (skeleton) {
            for (const [a, b] of skeleton) {
              const ka = o.keypoints[a];
              const kb = o.keypoints[b];
              if (!ka || !kb || ka[2] < KP_MIN_CONF || kb[2] < KP_MIN_CONF) continue;
              ctx.beginPath();
              ctx.moveTo(px(ka[0]), py(ka[1]));
              ctx.lineTo(px(kb[0]), py(kb[1]));
              ctx.stroke();
            }
          }
          for (const k of o.keypoints) {
            if (k[2] < KP_MIN_CONF) continue;
            ctx.beginPath();
            ctx.arc(px(k[0]), py(k[1]), 4, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#fff";
            ctx.stroke();
          }
        }

        // Kotak + label.
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.strokeRect(px(x1), py(y1), px(x2) - px(x1), py(y2) - py(y1));
        const label = `${dugaan ? `${o.kelas}?` : o.kelas} ${(o.confidence * 100).toFixed(0)}%`;
        ctx.font = "600 12px system-ui, sans-serif";
        const tw = ctx.measureText(label).width + 10;
        const ly = Math.max(py(y1) - 20, 0);
        ctx.fillStyle = color;
        ctx.fillRect(px(x1), ly, tw, 20);
        ctx.fillStyle = "#fff";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px(x1) + 5, ly + 10);
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [objek, jatuhKonfirmasi, imgRef]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
