import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { bridgeIni, buildZip, crc32, newCameraKey, publicServerUrl, safeFileName, toCrlf } from "../src/modules/camera/bridge.package";

describe("crc32", () => {
  it("cocok dengan nilai baku", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
    expect(crc32(Buffer.alloc(0))).toBe(0);
  });
});

describe("buildZip", () => {
  it("menghasilkan zip valid yang bisa diekstrak tanpa galat CRC", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip-"));
    const f = path.join(dir, "t.zip");
    fs.writeFileSync(f, buildZip([
      { name: "a.txt", data: Buffer.from("halo dunia") },
      { name: "Mulai.bat", data: Buffer.from("@echo off\r\n") },
      { name: "kosong.txt", data: Buffer.alloc(0) },
    ]));
    const py = `import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(sorted(z.namelist()), z.read('a.txt').decode())`;
    const out = execFileSync("python3", ["-c", py, f]).toString();
    expect(out).toContain("['Mulai.bat', 'a.txt', 'kosong.txt'] halo dunia");
  });
});

describe("pembantu paket", () => {
  it("bridge.ini memakai CRLF dan memuat server + key", () => {
    const s = bridgeIni("https://api.x.id", "ecc_abc");
    expect(s).toBe("[bridge]\r\nserver=https://api.x.id\r\nkey=ecc_abc\r\n");
  });
  it("toCrlf tidak menggandakan CR", () => {
    expect(toCrlf("a\nb\r\nc")).toBe("a\r\nb\r\nc");
  });
  it("kunci baru berformat ecc_ + 48 hex dan unik", () => {
    const a = newCameraKey();
    expect(a).toMatch(/^ecc_[0-9a-f]{48}$/);
    expect(newCameraKey()).not.toBe(a);
  });
  it("publicServerUrl: env menang, kalau tidak dari permintaan", () => {
    const req = { protocol: "https", get: () => "api.contoh.id" };
    expect(publicServerUrl({ PUBLIC_API_URL: "https://a.id/" }, req)).toBe("https://a.id");
    expect(publicServerUrl({}, req)).toBe("https://api.contoh.id");
  });
  it("safeFileName membersihkan karakter aneh", () => {
    expect(safeFileName("Kamera Ruang Tamu!")).toBe("Kamera-Ruang-Tamu");
    expect(safeFileName("../../x")).toBe("x");
    expect(safeFileName("!!!")).toBe("kamera");
  });
});
