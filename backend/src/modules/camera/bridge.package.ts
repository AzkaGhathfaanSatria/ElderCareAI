import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";

/**
 * Paket "camera bridge" siap pakai yang diunduh dari web. Berisi alamat server + kunci kamera,
 * jadi di komputer rumah cukup diekstrak dan klik dua kali Mulai.bat. IP/username/password CCTV
 * tidak ada di paket: bridge mengambilnya dari server (GET /ingest/camera/config).
 */

export interface ZipEntry {
  name: string;
  data: Buffer;
}

let CRC_TABLE: Uint32Array | null = null;
export function crc32(buf: Buffer): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP tanpa kompresi (cukup untuk beberapa file kecil; tanpa dependensi tambahan). */
export function buildZip(entries: ZipEntry[], now = new Date()): Buffer {
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nama berkas UTF-8
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, e.data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(dosTime, 12);
    cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(e.data.length, 20);
    cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += 30 + name.length + e.data.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cdBuf, end]);
}

export const toCrlf = (s: string) => s.replace(/\r?\n/g, "\r\n");

export function newCameraKey() {
  return `ecc_${randomBytes(24).toString("hex")}`;
}

export function bridgeIni(server: string, key: string) {
  return toCrlf(`[bridge]\nserver=${server}\nkey=${key}\n`);
}

/** Alamat publik API: env PUBLIC_API_URL bila ada, jika tidak diambil dari permintaan yang masuk. */
export function publicServerUrl(env: NodeJS.ProcessEnv, req: { protocol: string; get(h: string): string | undefined }) {
  const fixed = (env.PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  return `${req.protocol}://${req.get("host")}`;
}

export function safeFileName(s: string) {
  const t = s.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return t || "kamera";
}

const TEMPLATE_DIR = path.resolve(process.cwd(), "scripts", "bridge-paket");
const BRIDGE_PY = path.resolve(process.cwd(), "scripts", "camera_bridge.py");

export function buildBridgePackage(server: string, key: string): Buffer {
  const t = (f: string) => toCrlf(fs.readFileSync(path.join(TEMPLATE_DIR, f), "utf8"));
  return buildZip([
    { name: "BACA-DULU.txt", data: Buffer.from(t("BACA-DULU.txt"), "utf8") },
    { name: "Mulai.bat", data: Buffer.from(t("Mulai.bat"), "utf8") },
    { name: "Pasang-otomatis.bat", data: Buffer.from(t("Pasang-otomatis.bat"), "utf8") },
    { name: "Hapus-otomatis.bat", data: Buffer.from(t("Hapus-otomatis.bat"), "utf8") },
    { name: "bridge.ini", data: Buffer.from(bridgeIni(server, key), "utf8") },
    { name: "requirements.txt", data: Buffer.from(t("requirements.txt"), "utf8") },
    { name: "camera_bridge.py", data: fs.readFileSync(BRIDGE_PY) },
  ]);
}
