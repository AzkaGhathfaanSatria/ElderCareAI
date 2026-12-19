import { applyPushOverride, authorizeMediamtx, pushConfig, pushInfo } from "../src/modules/camera/push";

const conf = { host: "mediamtx", publicHost: "api.contoh.id", rtmpPort: 1935, rtspPort: 8554 };
const TOKEN = "t".repeat(64);
const deps = (map: Record<string, number>) => ({
  internalToken: TOKEN,
  cameraIdForKey: async (k: string) => map[k] ?? null,
});

describe("pushConfig", () => {
  it("nonaktif tanpa MEDIAMTX_HOST", () => {
    expect(pushConfig({})).toBeNull();
    expect(pushConfig({ MEDIAMTX_HOST: "  " })).toBeNull();
  });
  it("membaca env dan memberi default port", () => {
    expect(pushConfig({ MEDIAMTX_HOST: "mediamtx", PUSH_PUBLIC_HOST: "api.x.id" })).toEqual({ host: "mediamtx", publicHost: "api.x.id", rtmpPort: 1935, rtspPort: 8554 });
    expect(pushConfig({ MEDIAMTX_HOST: "m", PUSH_RTMP_PORT: "1936" })?.rtmpPort).toBe(1936);
  });
});

describe("pushInfo", () => {
  it("menyusun URL RTMP per kamera", () => {
    expect(pushInfo(3, null, conf)).toEqual({ host: "mediamtx", rtmpUrl: "rtmp://api.contoh.id/cam-3", username: "cam", path: "cam-3", dipakai: false });
  });
  it("menandai dipakai bila host stream = mediamtx (tanpa membedakan huruf besar)", () => {
    expect(pushInfo(3, "MediaMTX", conf)?.dipakai).toBe(true);
  });
  it("menyertakan port bila bukan 1935 dan null tanpa host publik", () => {
    expect(pushInfo(1, null, { ...conf, rtmpPort: 1936 })?.rtmpUrl).toBe("rtmp://api.contoh.id:1936/cam-1");
    expect(pushInfo(1, null, { ...conf, publicHost: null })?.rtmpUrl).toBeNull();
    expect(pushInfo(1, null, null)).toBeNull();
  });
});

describe("applyPushOverride", () => {
  const base = { host: "mediamtx", port: null, user: "x", pass: "y", path: null };
  it("mengganti kredensial/port/path untuk host mediamtx", () => {
    expect(applyPushOverride(base, 7, TOKEN, conf)).toEqual({ host: "mediamtx", port: 8554, user: "backend", pass: TOKEN, path: "cam-7" });
  });
  it("tidak menyentuh kamera biasa atau saat mode push mati", () => {
    const lain = { ...base, host: "192.168.1.7" };
    expect(applyPushOverride(lain, 7, TOKEN, conf)).toBe(lain);
    expect(applyPushOverride(base, 7, TOKEN, null)).toBe(base);
  });
});

describe("authorizeMediamtx", () => {
  const d = deps({ ecc_kunci3: 3, ecc_kunci4: 4 });
  it("publish: key milik kamera yang sama diizinkan", async () => {
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3", user: "cam", password: "ecc_kunci3" }, d)).toBe(true);
  });
  it("publish: key kamera lain, key salah, user salah, atau tanpa password ditolak", async () => {
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3", user: "cam", password: "ecc_kunci4" }, d)).toBe(false);
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3", user: "cam", password: "salah" }, d)).toBe(false);
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3", user: "admin", password: "ecc_kunci3" }, d)).toBe(false);
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3", user: "cam" }, d)).toBe(false);
  });
  it("path di luar pola cam-<id> ditolak", async () => {
    expect(await authorizeMediamtx({ action: "publish", path: "lain", user: "cam", password: "ecc_kunci3" }, d)).toBe(false);
    expect(await authorizeMediamtx({ action: "publish", path: "cam-3/../x", user: "cam", password: "ecc_kunci3" }, d)).toBe(false);
  });
  it("read: hanya token internal; device key tidak boleh membaca", async () => {
    expect(await authorizeMediamtx({ action: "read", path: "cam-3", user: "backend", password: TOKEN }, d)).toBe(true);
    expect(await authorizeMediamtx({ action: "read", path: "cam-3", user: "backend", password: "x" }, d)).toBe(false);
    expect(await authorizeMediamtx({ action: "read", path: "cam-3", user: "cam", password: "ecc_kunci3" }, d)).toBe(false);
  });
  it("aksi lain (playback, api, ...) ditolak", async () => {
    for (const action of ["playback", "api", "metrics", "pprof", undefined]) {
      expect(await authorizeMediamtx({ action, path: "cam-3", user: "backend", password: TOKEN }, d)).toBe(false);
    }
  });
});
