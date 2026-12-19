import { Router } from "express";
import prisma from "../../lib/prisma";
import { hashDeviceKey } from "../ingest/ingest.routes";
import { INTERNAL_TOKEN } from "./camera.worker";
import { authorizeMediamtx } from "./push";

/**
 * Dipanggil oleh mediamtx (jaringan Docker) untuk setiap koneksi publish/read.
 * Di VPS, Caddy memblokir /internal/* dari internet; hanya mediamtx yang memanggilnya langsung ke backend.
 */
const router = Router();

router.post("/internal/mediamtx-auth", async (req, res) => {
  try {
    const ok = await authorizeMediamtx(req.body ?? {}, {
      internalToken: INTERNAL_TOKEN,
      cameraIdForKey: async (key) => (await prisma.camera.findFirst({ where: { deviceKeyHash: hashDeviceKey(key) }, select: { id: true } }))?.id ?? null,
    });
    return ok ? res.status(200).json({}) : res.status(401).json({});
  } catch (e) {
    console.error("mediamtx-auth", e);
    return res.status(500).json({});
  }
});

export default router;
