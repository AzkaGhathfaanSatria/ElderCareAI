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
