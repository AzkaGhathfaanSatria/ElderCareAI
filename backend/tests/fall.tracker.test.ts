import { currentVerdict, recordFrame, resetFallTracker, type FallTrackerConfig } from "../src/modules/camera/fall.tracker";

const cfg: FallTrackerConfig = { sustainSec: 5, ratio: 0.7, minSamples: 3, minSpanRatio: 0.6 };
const T0 = 1_000_000;

/** Kirim frame tiap 1 detik dengan pola fall (true/false) mulai T0. */
function feed(cam: number, pattern: boolean[]) {
  let v = { confirmed: false, fallFrames: 0, windowFrames: 0 };
  pattern.forEach((f, i) => { v = recordFrame(cam, f, T0 + i * 1000, cfg); });
  return v;
}

describe("fall.tracker", () => {
  beforeEach(() => resetFallTracker());

  it("kedipan sesaat (1-2 frame Fall di antara frame normal) tidak dikonfirmasi", () => {
    expect(feed(1, [false, false, true, false, false, false, true, false, false, false]).confirmed).toBe(false);
  });

  it("kedipan berulang yang tersebar tidak terakumulasi jadi alarm", () => {
    const v = feed(1, [true, false, false, true, false, false, true, false, false, true]);
    expect(v.confirmed).toBe(false);
  });

  it("postur Fall yang bertahan dikonfirmasi", () => {
    const v = feed(1, [false, false, true, true, true, true, true, true]);
    expect(v.confirmed).toBe(true);
    expect(v.fallFrames).toBeGreaterThanOrEqual(4);
  });

  it("belum cukup frame atau belum cukup lama -> belum dikonfirmasi", () => {
    expect(feed(1, [true, true]).confirmed).toBe(false); // < minSamples
    resetFallTracker();
    // 4 frame dalam 0.3 detik (ledakan) -> rentang terlalu pendek
    [0, 100, 200, 300].forEach((ms) => recordFrame(2, true, T0 + ms, cfg));
    expect(recordFrame(2, true, T0 + 350, cfg).confirmed).toBe(false);
  });

  it("satu frame normal di tengah Fall bertahan tidak membatalkan (toleransi 30%)", () => {
    const v = feed(1, [true, true, true, false, true, true]);
    expect(v.confirmed).toBe(true);
  });

  it("kamera berbeda tidak saling mempengaruhi", () => {
    feed(1, [true, true, true, true, true, true]);
    expect(recordFrame(2, true, T0 + 6000, cfg).confirmed).toBe(false);
  });

  it("currentVerdict kedaluwarsa bila tidak ada frame baru", () => {
    feed(1, [true, true, true, true, true, true]);
    expect(currentVerdict(1, T0 + 5000, cfg).confirmed).toBe(true);
    expect(currentVerdict(1, T0 + 60_000, cfg).confirmed).toBe(false);
  });
});
