import { toPoseObjects } from "../src/modules/camera/pose.overlay";

describe("toPoseObjects", () => {
  const det = { kelas: "Fall", confidence: 0.91, kotak_xyxy: [64, 48, 320, 432], keypoints: [[128, 96, 0.9], [700, -5, 0.2]] };
  it("menormalkan kotak dan keypoint ke 0..1 dan membatasi di dalam frame", () => {
    const [o] = toPoseObjects({ deteksi: [det], lebar: 640, tinggi: 480 });
    expect(o!.kotak).toEqual([0.1, 0.1, 0.5, 0.9]);
    expect(o!.keypoints![0]).toEqual([0.2, 0.2, 0.9]);
    expect(o!.keypoints![1]).toEqual([1, 0, 0.2]);
  });
  it("tanpa ukuran frame (AI versi lama) mengembalikan kosong, bukan koordinat salah", () => {
    expect(toPoseObjects({ deteksi: [det] })).toEqual([]);
  });
  it("tanpa keypoint -> keypoints null", () => {
    const [o] = toPoseObjects({ deteksi: [{ ...det, keypoints: null }], lebar: 640, tinggi: 480 });
    expect(o!.keypoints).toBeNull();
  });
  it("tidak ada deteksi -> kosong", () => {
    expect(toPoseObjects({ deteksi: [], lebar: 640, tinggi: 480 })).toEqual([]);
  });
});

describe("toPoseObjects dengan model rangka (17 titik COCO)", () => {
  const person = (box: number[]) => ({ confidence: 0.8, kotak_xyxy: box, keypoints: Array.from({ length: 17 }, (_, i) => [box[0]! + i, box[1]! + i, 0.9]) });
  const fall = { kelas: "Fall", confidence: 0.91, kotak_xyxy: [64, 48, 320, 432], keypoints: [[1, 1, 0.9]] };

  it("kelas dari best.pt, titik dari rangka COCO (dipasangkan menurut IoU)", () => {
    const [o] = toPoseObjects({ deteksi: [fall], rangka: [person([70, 50, 310, 430])], lebar: 640, tinggi: 480 });
    expect(o!.kelas).toBe("Fall");
    expect(o!.confidence).toBe(0.91);
    expect(o!.keypoints).toHaveLength(17);
    expect(o!.keypoints![0]![0]).toBeCloseTo(70 / 640, 3);
  });
  it("orang hanya terlihat model rangka -> kelas 'Orang'; deteksi tanpa pasangan -> kotak tanpa titik", () => {
    const res = toPoseObjects({ deteksi: [fall], rangka: [person([500, 300, 600, 470])], lebar: 640, tinggi: 480 });
    expect(res).toHaveLength(2);
    expect(res[0]!.kelas).toBe("Fall");
    expect(res[0]!.keypoints).toBeNull();
    expect(res[1]!.kelas).toBe("Orang");
    expect(res[1]!.keypoints).toHaveLength(17);
  });
  it("satu orang rangka tidak dipakai dua deteksi", () => {
    const res = toPoseObjects({ deteksi: [fall, { ...fall, kelas: "Non-Fall", confidence: 0.4 }], rangka: [person([70, 50, 310, 430])], lebar: 640, tinggi: 480 });
    expect(res.filter((o) => o.keypoints).length).toBe(1);
  });
  it("rangka kosong (model aktif, tidak ada orang) -> hanya deteksi tanpa titik; rangka null -> perilaku lama", () => {
    expect(toPoseObjects({ deteksi: [fall], rangka: [], lebar: 640, tinggi: 480 })[0]!.keypoints).toBeNull();
    expect(toPoseObjects({ deteksi: [fall], rangka: null, lebar: 640, tinggi: 480 })[0]!.keypoints).toHaveLength(1);
  });
});
