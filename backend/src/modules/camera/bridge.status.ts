/**
 * Kamera yang mengirim gambar lewat camera bridge dari luar server (mis. komputer di rumah lansia
 * saat server ada di VPS) tidak punya worker di server dan tidak memakai tombol "Mulai stream".
 * Kamera dianggap aktif lewat bridge bila tidak ada worker/stream internal yang menyala
 * tetapi ada frame yang masuk beberapa detik terakhir.
 */
export const BRIDGE_AKTIF_MS = 20_000;

export function isBridgeActive(
  cam: { streamEnabled: boolean; lastSeen: Date | null },
  workerState: string,
  now: number = Date.now(),
  maxAgeMs: number = BRIDGE_AKTIF_MS,
): boolean {
  if (cam.streamEnabled || workerState !== "stopped" || !cam.lastSeen) return false;
  const umur = now - cam.lastSeen.getTime();
  return umur >= 0 && umur < maxAgeMs;
}
