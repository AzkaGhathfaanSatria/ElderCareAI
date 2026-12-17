import { buildPola, isAnomalous, score, toHourRows, median, periodOf, type HourRow, type RawReading } from "../src/modules/baseline/baseline.stats";

const H = 3600_000;
const base = Date.UTC(2026, 10, 1, 0, 0, 0); // 07:00 WIB
function hours(n: number, f: (h: number) => Partial<HourRow>): HourRow[] {
  return Array.from({ length: n }, (_, i) => {
    const hour = Math.floor(base / H) + i;
    return { hour, heart_rate: null, oxygen_level: null, temperature: null, heart_rate_variability: null, steps: null, distance_m: null, calories_kcal: null, ...f(hour) };
  });
}

describe("baseline.stats", () => {
  it("median", () => { expect(median([3, 1, 2])).toBe(2); expect(median([1, 2, 3, 4])).toBe(2.5); });

  it("periodOf memakai WIB", () => {
    expect(periodOf(Math.floor(Date.UTC(2026, 10, 1, 0, 0) / H))).toBe(1); // 07:00 WIB
    expect(periodOf(Math.floor(Date.UTC(2026, 10, 1, 18, 0) / H))).toBe(0); // 01:00 WIB
  });

  it("toHourRows: vital dirata-rata, aktivitas dijumlahkan, kosong tetap null", () => {
    const t = (m: number) => new Date(base + m * 60_000);
    const mk = (m: number, o: Partial<RawReading>): RawReading => ({ timestamp: t(m), detakJantung: null, oxygenLevel: null, temperature: null, heartRateVariability: null, steps: null, distanceMeters: null, caloriesKcal: null, ...o });
    const [row] = toHourRows([mk(1, { detakJantung: 70, steps: 100 }), mk(30, { detakJantung: 80, steps: 50, caloriesKcal: 4 })]);
    expect(row!.heart_rate).toBe(75);
    expect(row!.steps).toBe(150);
    expect(row!.oxygen_level).toBeNull();
  });

  it("fitur dengan data < 24 jam tidak dinilai", () => {
    const pola = buildPola(hours(10, () => ({ heart_rate: 70 })));
    expect(pola.fitur.heart_rate).toBeUndefined();
    expect(score(pola, "heart_rate", 150, 0)).toBeNull();
  });

  it("HR 150 anomali, HR 72 normal; skala tidak nol walau data konstan", () => {
    const rows = hours(72, (h) => ({ heart_rate: 70 + (h % 3) }));
    const pola = buildPola(rows);
    expect(isAnomalous(pola, score(pola, "heart_rate", 150, rows[0]!.hour)!)).toBe(true);
    expect(isAnomalous(pola, score(pola, "heart_rate", 72, rows[0]!.hour)!)).toBe(false);
  });

  it("SpO2 hanya anomali bila rendah", () => {
    const rows = hours(72, (h) => ({ oxygen_level: 96 + (h % 2) }));
    const pola = buildPola(rows);
    expect(isAnomalous(pola, score(pola, "oxygen_level", 88, rows[0]!.hour)!)).toBe(true);
    expect(isAnomalous(pola, score(pola, "oxygen_level", 100, rows[0]!.hour)!)).toBe(false);
  });

  it("langkah dinilai per bagian hari: 0 langkah saat tidur normal, tapi tidak di siang aktif", () => {
    const rows = hours(24 * 10, (h) => ({ steps: periodOf(h) === 0 ? 0 : 400 + (h % 5) * 20 }));
    const pola = buildPola(rows);
    const malam = rows.find((r) => periodOf(r.hour) === 0)!.hour;
    const siang = rows.find((r) => periodOf(r.hour) === 2)!.hour;
    expect(isAnomalous(pola, score(pola, "steps", 0, malam)!)).toBe(false);
    expect(isAnomalous(pola, score(pola, "steps", 0, siang)!)).toBe(true);
  });
});

import { decide, type Candidate } from "../src/modules/baseline/baseline.stats";
import type { WearableScore } from "../src/integrations/aiClient";

describe("decide (konfirmasi AI)", () => {
  const dev = (key: "heart_rate" | "steps") => ({ key, value: 130, normal: 70, z: 9, arah: "tinggi" as const });
  const cands: Candidate[] = [{ vec: 0, dev: dev("heart_rate") }, { vec: 1, dev: dev("steps") }];
  const sc = (anomali: boolean, sangat = false): WearableScore => ({ skor_iso: 1, anomali, sangat_anomali: sangat, fitur_penyebab: "heart_rate" });

  it("kandidat statistik hanya lolos bila AI mengonfirmasi", () => {
    const r = decide(cands, [sc(true), sc(false)]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "stat", cand: { vec: 0 } });
  });
  it("AI mati (null): statistik tetap lolos", () => {
    expect(decide(cands, null)).toHaveLength(2);
  });
  it("AI menemukan pola sangat janggal tanpa kandidat statistik", () => {
    const r = decide([], [sc(true, true)]);
    expect(r).toEqual([{ kind: "ai", vec: 0, fitur: "heart_rate" }]);
  });
  it("AI sangat janggal pada vektor yang sudah punya kandidat tidak menggandakan alert", () => {
    expect(decide([cands[0]!], [sc(true, true)])).toHaveLength(1);
  });
});
