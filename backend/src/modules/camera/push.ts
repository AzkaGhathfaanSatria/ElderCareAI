import { timingSafeEqual } from "crypto";

/**
 * Mode "kamera push": kamera CCTV mengirim sendiri stream RTMP ke server media (mediamtx) di VPS,
 * lalu worker server membacanya dari sana. Tidak perlu komputer/bridge di rumah.
 *
 *   kamera --RTMP--> mediamtx:1935  (path cam-<id>, user "cam", password = device key kamera)
 *   worker --RTSP--> mediamtx:8554  (user "backend", password = token internal server)
 *
 * mediamtx menanyakan izin ke POST /internal/mediamtx-auth (authMethod: http).
 */
export const PUSH_USER = "cam";
export const READER_USER = "backend";
const PATH_RE = /^cam-(\d+)$/;

export interface PushConfig {
  /** Nama host mediamtx dari sisi server (mis. "mediamtx" di Docker). Wajib agar mode push aktif. */
  host: string;
  /** Alamat publik yang diketik di kamera (domain/IP VPS). */
  publicHost: string | null;
  rtmpPort: number;
  rtspPort: number;
}

export function pushConfig(env: NodeJS.ProcessEnv = process.env): PushConfig | null {
  const host = (env.MEDIAMTX_HOST ?? "").trim();
  if (!host) return null;
  return {
    host,
    publicHost: (env.PUSH_PUBLIC_HOST ?? "").trim() || null,
    rtmpPort: Number(env.PUSH_RTMP_PORT) || 1935,
    rtspPort: Number(env.MEDIAMTX_RTSP_PORT) || 8554,
  };
}

export const pushPath = (cameraId: number) => `cam-${cameraId}`;

/** Bila host stream = host mediamtx, ganti kredensial/port/path dengan yang dipakai server (tidak disimpan ke DB). */
export function applyPushOverride<T extends { host: string; port: number | null; user: string | null; pass: string | null; path: string | null }>(
  cfg: T,
  cameraId: number,
  internalToken: string,
  conf: PushConfig | null = pushConfig(),
): T {
  if (!conf || cfg.host.trim().toLowerCase() !== conf.host.toLowerCase()) return cfg;
  return { ...cfg, port: conf.rtspPort, user: READER_USER, pass: internalToken, path: pushPath(cameraId) };
}

export interface PushInfo {
  host: string;
  rtmpUrl: string | null;
  username: string;
  path: string;
  dipakai: boolean;
}

export function pushInfo(cameraId: number, streamHost: string | null, conf: PushConfig | null = pushConfig()): PushInfo | null {
  if (!conf) return null;
  return {
    host: conf.host,
    rtmpUrl: conf.publicHost ? `rtmp://${conf.publicHost}${conf.rtmpPort === 1935 ? "" : `:${conf.rtmpPort}`}/${pushPath(cameraId)}` : null,
    username: PUSH_USER,
    path: pushPath(cameraId),
    dipakai: (streamHost ?? "").trim().toLowerCase() === conf.host.toLowerCase(),
  };
}

export interface MediamtxAuthRequest {
  user?: string;
  password?: string;
  action?: string;
  path?: string;
}

export interface MediamtxAuthDeps {
  internalToken: string;
  /** id kamera pemilik device key itu, atau null bila key tidak dikenal. */
  cameraIdForKey: (key: string) => Promise<number | null>;
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** true = izinkan. Publish: device key kamera pemilik path. Read: token internal server. Lainnya: tolak. */
export async function authorizeMediamtx(req: MediamtxAuthRequest, deps: MediamtxAuthDeps): Promise<boolean> {
  const m = PATH_RE.exec(req.path ?? "");
  if (!m) return false;
  const cameraId = Number(m[1]);
  const user = req.user ?? "";
  const password = req.password ?? "";
  if (!password) return false;
  if (req.action === "publish") {
    if (user !== PUSH_USER) return false;
    return (await deps.cameraIdForKey(password)) === cameraId;
  }
  if (req.action === "read") {
    return user === READER_USER && sameSecret(password, deps.internalToken);
  }
  return false;
}
