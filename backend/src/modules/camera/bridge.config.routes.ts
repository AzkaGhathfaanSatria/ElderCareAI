import { Router } from "express";
import prisma from "../../lib/prisma";
import { hashDeviceKey } from "../ingest/ingest.routes";
import { decryptSecret } from "./camera.crypto";
import { pushConfig } from "./push";

/**
 * Pengaturan sumber kamera untuk camera bridge: bridge hanya perlu device key, sedangkan
 * IP/username/password CCTV diisi di web. Hanya pemegang device key kamera itu yang bisa membacanya.
 */
const router = Router();

router.get("/ingest/camera/config", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const key = req.header("x-device-key");
  if (!key) return res.status(401).json({ success: false, message: "Header X-Device-Key wajib diisi" });
  try {
    const c = await prisma.camera.findFirst({ where: { deviceKeyHash: hashDeviceKey(key) } });
    if (!c) return res.status(401).json({ success: false, message: "Device key tidak valid" });
    if (!c.streamHost) {
      return res.status(409).json({ success: false, code: "belum_diatur", message: "Isi IP kamera di web dulu (Perangkat > Pengaturan stream)." });
    }
    const push = pushConfig();
    if (push && c.streamHost.toLowerCase() === push.host.toLowerCase()) {
      return res.status(409).json({ success: false, code: "mode_push", message: "Kamera ini memakai mode push (kamera mengirim sendiri); bridge tidak diperlukan." });
    }
    return res.json({
      success: true,
      host: c.streamHost,
      port: c.streamPort,
      user: c.streamUser,
      pass: c.streamPassEnc ? decryptSecret(c.streamPassEnc) : null,
      path: c.streamPath,
      fps: c.streamFps,
    });
  } catch (e) {
    console.error("bridge config", e);
    return res.status(500).json({ success: false, message: "Gagal mengambil pengaturan kamera" });
  }
});

export default router;
