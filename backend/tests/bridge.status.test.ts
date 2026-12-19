import { BRIDGE_AKTIF_MS, isBridgeActive } from "../src/modules/camera/bridge.status";

const NOW = 1_000_000_000_000;
const ago = (ms: number) => new Date(NOW - ms);

describe("isBridgeActive", () => {
  it("aktif bila ada frame baru dan tidak ada worker internal", () => {
    expect(isBridgeActive({ streamEnabled: false, lastSeen: ago(3_000) }, "stopped", NOW)).toBe(true);
  });
  it("tidak aktif bila frame sudah lama", () => {
    expect(isBridgeActive({ streamEnabled: false, lastSeen: ago(BRIDGE_AKTIF_MS + 1) }, "stopped", NOW)).toBe(false);
  });
  it("tidak aktif bila belum pernah ada frame", () => {
    expect(isBridgeActive({ streamEnabled: false, lastSeen: null }, "stopped", NOW)).toBe(false);
  });
  it("bukan bridge bila stream internal dinyalakan atau worker berjalan", () => {
    expect(isBridgeActive({ streamEnabled: true, lastSeen: ago(1_000) }, "stopped", NOW)).toBe(false);
    expect(isBridgeActive({ streamEnabled: false, lastSeen: ago(1_000) }, "running", NOW)).toBe(false);
    expect(isBridgeActive({ streamEnabled: false, lastSeen: ago(1_000) }, "error", NOW)).toBe(false);
  });
  it("mengabaikan lastSeen di masa depan (selisih jam)", () => {
    expect(isBridgeActive({ streamEnabled: false, lastSeen: new Date(NOW + 5_000) }, "stopped", NOW)).toBe(false);
  });
});
