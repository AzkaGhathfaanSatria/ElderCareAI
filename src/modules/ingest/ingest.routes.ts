import { createHash, timingSafeEqual } from "crypto";
import express, { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import prisma from "../../lib/prisma";
import { publish } from "../../common/events";
import { evaluateSensor, evaluateSpo2, evaluateWearable, raiseFall } from "../alerts/alert.engine";
import { evaluateBaselineAnomaly } from "../baseline/baseline.detect";
import { inferPose, isFallClass } from "../../integrations/aiClient";
import { hasPreviewViewer, INTERNAL_TOKEN, pushPreviewFrame, setLatestFrame, setLatestPose } from "../camera/camera.worker";
import { toPoseObjects } from "../camera/pose.overlay";
import { fallConfigFromEnv, recordFrame } from "../camera/fall.tracker";

export function hashDeviceKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

interface DeviceRequest extends Request {
  wearable?: { id: number; idLansia: number };
}

/** Autentikasi perangkat lewat header X-Device-Key (key asli tidak disimpan, hanya hash-nya). */
async function deviceAuth(req: DeviceRequest, res: Response, next: NextFunction) {
  const key = req.header("x-device-key");
  if (!key) return res.status(401).json({ success: false, message: "Header X-Device-Key wajib diisi" });
  try {
    const w = await prisma.wearable.findFirst({ where: { deviceKeyHash: hashDeviceKey(key) }, select: { id: true, idLansia: true } });
    if (!w) return res.status(401).json({ success: false, message: "Device key tidak valid" });
    req.wearable = w;
    next();
  } catch (e) {
    console.error("deviceAuth", e);
    return res.status(500).json({ success: false, message: "Gagal memverifikasi perangkat" });
  }
}

const reading = z
  .object({
    timestamp: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "timestamp tidak valid"),
    heartRate: z.number().int().min(20).max(250).optional(),
    sleepHours: z.number().min(0).max(24).optional(),
    battery: z.number().int().min(0).max(100).optional(),
    moving: z.boolean().optional(),
    // Metrik untuk model AI sensor. acceleration/gyro = norma vektor x,y,z.
    oxygenLevel: z.number().min(50).max(100).optional(),
    temperature: z.number().min(30).max(45).optional(),
    accelerationMagnitude: z.number().min(0).max(100).optional(),
    gyroMagnitude: z.number().min(0).max(100).optional(),
    heartRateVariability: z.number().min(0).max(300).optional(),
    // Aktivitas dari jam pintar (Health Connect). Nilai per interval pengukuran, bukan total harian.
    steps: z.number().int().min(0).max(100_000).optional(),
    distanceMeters: z.number().min(0).max(200_000).optional(),
    caloriesKcal: z.number().min(0).max(20_000).optional(),
  })
  .refine(
    (r) =>
      r.heartRate !== undefined || r.sleepHours !== undefined || r.moving !== undefined || r.oxygenLevel !== undefined ||
      r.temperature !== undefined || r.accelerationMagnitude !== undefined || r.gyroMagnitude !== undefined || r.heartRateVariability !== undefined ||
      r.steps !== undefined || r.distanceMeters !== undefined || r.caloriesKcal !== undefined,
    { message: "Minimal satu field data (heartRate, sleepHours, moving, oxygenLevel, ...) harus ada" },
  );

const MAX_BATCH = 500;
const router = Router();

router.post("/ingest/wearable", deviceAuth, async (req: DeviceRequest, res) => {
  try {
    const raw = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.readings) ? req.body.readings : [req.body];
    if (raw.length === 0 || raw.length > MAX_BATCH) {
      return res.status(400).json({ success: false, message: `Jumlah data harus 1-${MAX_BATCH} per request` });
    }
    const parsed = z.array(reading).parse(raw);
    const { id: idWearable, idLansia } = req.wearable!;

    const limit = Date.now() + 5 * 60_000;
    let rejected = 0;
    const byTs = new Map<number, z.infer<typeof reading>>();
    for (const r of parsed) {
      const t = Date.parse(r.timestamp);
      if (t > limit) { rejected++; continue; }
      byTs.set(t, r);
    }

    const times = [...byTs.keys()].map((t) => new Date(t));
    const existing = await prisma.wearableData.findMany({ where: { idWearable, timestamp: { in: times } }, select: { timestamp: true } });
    const seen = new Set(existing.map((e) => e.timestamp.getTime()));
    const fresh = [...byTs.entries()].filter(([t]) => !seen.has(t));
    const duplicates = byTs.size - fresh.length;

    if (fresh.length > 0) {
      // tb_vital_sign hanya diisi bila ada detak jantung/tidur, agar baris kosong (mis. hanya SpO2 atau langkah)
      // tidak menjadi "vital terbaru" dan menimpa detak jantung yang valid.
      const vitalRows = fresh
        .filter(([, r]) => r.heartRate !== undefined || r.sleepHours !== undefined)
        .map(([t, r]) => ({
          idWearable,
          detakJantung: r.heartRate ?? null,
          polaTidur: r.sleepHours !== undefined ? { jam: r.sleepHours } : undefined,
          timestamp: new Date(t),
        }));
      const dataRows = fresh.map(([t, r]) => ({
        idWearable,
        detakJantung: r.heartRate ?? null,
        polaTidur: r.sleepHours !== undefined ? { jam: r.sleepHours } : undefined,
        timestamp: new Date(t),
        steps: r.steps ?? null,
        distanceMeters: r.distanceMeters ?? null,
        caloriesKcal: r.caloriesKcal ?? null,
        oxygenLevel: r.oxygenLevel ?? null,
        temperature: r.temperature ?? null,
        accelerationMagnitude: r.accelerationMagnitude ?? null,
        gyroMagnitude: r.gyroMagnitude ?? null,
        heartRateVariability: r.heartRateVariability ?? null,
      }));

      const moving = fresh.filter(([, r]) => r.moving);
      let sensorId: number | null = null;
      if (moving.length) {
        const sensor =
          (await prisma.sensorIot.findFirst({ where: { idLansia, tipeSensor: "gerak", lokasiPemasangan: "Wearable" } })) ??
          (await prisma.sensorIot.create({ data: { idLansia, tipeSensor: "gerak", lokasiPemasangan: "Wearable" } }));
        sensorId = sensor.id;
      }

      const newestWithBattery = [...fresh].filter(([, r]) => r.battery !== undefined).sort((a, b) => b[0] - a[0])[0];
      await prisma.$transaction([
        prisma.wearableData.createMany({ data: dataRows, skipDuplicates: true }),
        ...(vitalRows.length ? [prisma.vitalSign.createMany({ data: vitalRows })] : []),
        ...(sensorId !== null
          ? [prisma.activity.createMany({ data: moving.map(([t]) => ({ idSensor: sensorId!, jenisAktivitas: "bergerak", timestamp: new Date(t) })) })]
          : []),
        prisma.wearable.update({
          where: { id: idWearable },
          data: { lastSeen: new Date(), ...(newestWithBattery ? { statusBaterai: newestWithBattery[1].battery } : {}) },
        }),
      ]);

      // Balas cepat (202), analisis jalan di belakang. Hanya data baru (<10 menit) yang memicu alert/realtime.
      const newest = Math.max(...fresh.map(([t]) => t));
      if (Date.now() - newest < 10 * 60_000) {
        publish(idLansia, "vital", { idWearable });
        void evaluateWearable(idWearable, idLansia).catch((e) => console.error("evaluateWearable", e));
        void evaluateSpo2(idWearable, idLansia).catch((e) => console.error("evaluateSpo2", e));
        // Pembacaan terbaru yang lengkap (6 metrik) -> analisis model AI (jatuh + anomali)
        void evaluateBaselineAnomaly(idWearable, idLansia).catch((e) => console.error("evaluateBaselineAnomaly", e));
        void evaluateSensor(idWearable, idLansia, new Date(newest)).catch((e) => console.error("evaluateSensor", e));
      }
    } else {
      await prisma.wearable.update({ where: { id: idWearable }, data: { lastSeen: new Date() } });
    }

    return res.status(202).json({ success: true, accepted: fresh.length, duplicates, rejected });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: "Data tidak valid", errors: e.issues });
    }
    console.error("ingest wearable", e);
    return res.status(500).json({ success: false, message: "Gagal menyimpan data" });
  }
});

// ---------------------------------------------------------------- kamera

// Jatuh visual dianggap nyata bila postur "Fall" (confidence >= FALL_MIN_CONF) BERTAHAN: sebagian besar frame
// dalam FALL_SUSTAIN_SEC detik terakhir berstatus Fall (lihat fall.tracker.ts). Kedipan sesaat (menunduk cepat)
// tidak lolos. Hanya frame Fall yang disimpan ke DB sebagai bukti; frame normal tidak disimpan (hemat DB + privasi).
const FALL_MIN_CONF = Number(process.env.FALL_MIN_CONF ?? 0.5);
/** Dipertahankan di balasan sebagai `required` agar klien lama (camera_bridge) tetap kompatibel. */
const FALL_MIN_SAMPLES = fallConfigFromEnv().minSamples;

interface CameraRequest extends Request {
  camera?: { id: number; idLansia: number };
}

function isInternalToken(t: string | undefined) {
  if (!t) return false;
  const a = Buffer.from(t), b = Buffer.from(INTERNAL_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function cameraAuth(req: CameraRequest, res: Response, next: NextFunction) {
  // Worker bawaan server (dikendalikan dari halaman Perangkat) memakai token internal + id kamera.
  const internal = req.header("x-internal-token");
  if (internal !== undefined) {
    const id = Number(req.header("x-camera-id"));
    if (!isInternalToken(internal) || !Number.isInteger(id)) return res.status(401).json({ success: false, message: "Token internal tidak valid" });
    try {
      const c = await prisma.camera.findUnique({ where: { id }, select: { id: true, idLansia: true } });
      if (!c) return res.status(401).json({ success: false, message: "Kamera tidak ditemukan" });
      req.camera = c;
      return next();
    } catch (e) {
      console.error("cameraAuth internal", e);
      return res.status(500).json({ success: false, message: "Gagal memverifikasi kamera" });
    }
  }
  const key = req.header("x-device-key");
  if (!key) return res.status(401).json({ success: false, message: "Header X-Device-Key wajib diisi" });
  try {
    const c = await prisma.camera.findFirst({ where: { deviceKeyHash: hashDeviceKey(key) }, select: { id: true, idLansia: true } });
    if (!c) return res.status(401).json({ success: false, message: "Device key tidak valid" });
    req.camera = c;
    next();
  } catch (e) {
    console.error("cameraAuth", e);
    return res.status(500).json({ success: false, message: "Gagal memverifikasi kamera" });
  }
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Kirim satu frame sebagai badan mentah dengan Content-Type image/jpeg|png|webp (maks 8 MB). */
router.post("/ingest/camera", cameraAuth, express.raw({ type: IMAGE_TYPES, limit: "8mb" }), async (req: CameraRequest, res) => {
  try {
    const frame = req.body as unknown;
    if (!Buffer.isBuffer(frame) || frame.length === 0) {
      return res.status(400).json({ success: false, message: "Kirim gambar mentah dengan Content-Type image/jpeg, image/png, atau image/webp" });
    }
    const { id: idKamera, idLansia } = req.camera!;

    const contentType = req.header("content-type")!.split(";")[0]!;
    const pose = await inferPose(frame, contentType);
    if (!pose) return res.status(503).json({ success: false, message: "Layanan AI tidak tersedia. Coba kirim ulang." });
    await prisma.camera.update({ where: { id: idKamera }, data: { lastSeen: new Date() } });

    const falls = pose.deteksi.filter((d) => isFallClass(d.kelas) && d.confidence >= FALL_MIN_CONF);
    const summary = pose.deteksi.map((d) => ({ kelas: d.kelas, confidence: d.confidence }));
    setLatestFrame(idKamera, frame, contentType, summary);
    setLatestPose(idKamera, toPoseObjects(pose));
    const previewActive = hasPreviewViewer(idKamera);
    // Setiap frame dicatat (juga yang normal/tanpa orang) agar porsi frame Fall bisa dihitung.
    const verdict = recordFrame(idKamera, falls.length > 0);
    if (falls.length === 0) {
      return res.json({ success: true, fall: false, fallFrames: verdict.fallFrames, windowFrames: verdict.windowFrames, required: FALL_MIN_SAMPLES, confirmed: false, alertRaised: false, previewActive, deteksi: summary });
    }

    const best = falls.reduce((a, b) => (b.confidence > a.confidence ? b : a));
    const row = await prisma.yoloDetection.create({
      data: {
        idKamera,
        idLansia,
        kelas: best.kelas.slice(0, 50),
        confidence: best.confidence,
        bbox: best.kotak_xyxy,
        keypoints: best.keypoints ?? undefined,
        versiModel: pose.versi_model.slice(0, 50),
      },
    });

    let alertRaised = false;
    if (verdict.confirmed) {
      const alert = await raiseFall({ idLansia, jenis: "Jatuh terdeteksi (kamera)", idDeteksi: row.id });
      alertRaised = Boolean(alert);
    }
    return res.json({ success: true, fall: true, fallFrames: verdict.fallFrames, windowFrames: verdict.windowFrames, required: FALL_MIN_SAMPLES, confirmed: verdict.confirmed, alertRaised, previewActive, deteksi: summary });
  } catch (e) {
    console.error("ingest camera", e);
    return res.status(500).json({ success: false, message: "Gagal memproses frame" });
  }
});

/** Status apakah ada browser yang sedang membuka Livecam (agar worker tidak buang CPU saat tidak ditonton). */
router.get("/ingest/camera/preview-status", cameraAuth, (req: CameraRequest, res) => {
  return res.json({ success: true, previewActive: hasPreviewViewer(req.camera!.id) });
});

/** Jalur video livecam murni (~15 FPS) tanpa lewat inferensi YOLO agar halus dan hemat CPU. */
router.post("/ingest/camera/preview", cameraAuth, express.raw({ type: IMAGE_TYPES, limit: "4mb" }), (req: CameraRequest, res) => {
  const frame = req.body as unknown;
  if (!Buffer.isBuffer(frame) || frame.length === 0) {
    return res.status(400).json({ success: false, message: "Frame kosong" });
  }
  const contentType = req.header("content-type")!.split(";")[0]!;
  pushPreviewFrame(req.camera!.id, frame, contentType);
  return res.json({ success: true, previewActive: hasPreviewViewer(req.camera!.id) });
});

export default router;
