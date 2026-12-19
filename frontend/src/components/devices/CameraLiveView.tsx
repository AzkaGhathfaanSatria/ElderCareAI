"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  type CameraStream,
  getCameraMjpegUrl,
  getCameraPose,
  getCameraStream,
  getCameraStreamTicket,
  startCameraStream,
  stopCameraStream,
} from "../../services/backendApi";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import PoseOverlay from "./PoseOverlay";

const STATE_LABEL: Record<
  CameraStream["state"],
  { text: string; variant: "success" | "warning" | "danger" | "neutral" }
> = {
  running: { text: "Streaming", variant: "success" },
  starting: { text: "Menghubungkan...", variant: "warning" },
  error: { text: "Error", variant: "danger" },
  stopped: { text: "Berhenti", variant: "neutral" },
};

const BRIDGE_LABEL = { text: "Terhubung (bridge)", variant: "success" } as const;

const MAX_RECONNECT = 5;

interface CameraLiveViewProps {
  deviceId: string;
  /** Hanya keluarga yang boleh mulai/hentikan stream dan membuka pengaturan. */
  canManage: boolean;
}

function useTabVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/**
 * Livecam satu kamera (MJPEG). Koneksi video hanya dibuka saat tab terlihat dan stream aktif,
 * karena backend menghitung penonton per koneksi dan browser membatasi koneksi per host.
 */
export default function CameraLiveView({ deviceId, canManage }: CameraLiveViewProps) {
  const queryClient = useQueryClient();
  const tabVisible = useTabVisible();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [gaveUp, setGaveUp] = useState(false);
  const [showPose, setShowPose] = useState(true);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const attempts = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const streamQuery = useQuery({
    queryKey: ["camera-stream", deviceId],
    queryFn: () => getCameraStream(deviceId),
    refetchInterval: tabVisible ? 3000 : false,
  });
  const stream = streamQuery.data;
  // Bridge = komputer di rumah mengirim gambar langsung ke server (tanpa worker/stream internal).
  const viaBridge = Boolean(stream?.bridgeAktif);
  const isActive = Boolean(
    stream &&
      (stream.enabled || stream.state === "running" || stream.state === "starting" || viaBridge),
  );

  // Hasil YOLO terbaru untuk overlay: dipoll cepat, tetapi hanya saat video tampil dan overlay menyala.
  const poseQuery = useQuery({
    queryKey: ["camera-pose", deviceId],
    queryFn: () => getCameraPose(deviceId),
    enabled: isActive && tabVisible && ready && showPose,
    refetchInterval: 500,
    gcTime: 0,
  });
  // Hasil yang sudah lama (orang pergi / AI berhenti) tidak digambar agar tidak menempel di layar.
  const pose = poseQuery.data;
  const poseObjek =
    showPose && pose && pose.umurMs !== null && pose.umurMs < 2500 ? pose.objek : [];

  // Tiket hanya diperiksa saat koneksi dibuka, jadi tidak perlu diperbarui berkala:
  // cukup minta tiket baru saat gambar gagal dimuat (mis. koneksi putus).
  const ticketQuery = useQuery({
    queryKey: ["camera-ticket", deviceId],
    queryFn: () => getCameraStreamTicket(deviceId),
    enabled: isActive && tabVisible,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: 1,
  });

  // Komponen di-remount per kamera (lihat key di halaman), jadi cukup bersihkan timer saat dilepas.
  useEffect(
    () => () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
    },
    [],
  );

  const mjpegUrl =
    isActive && tabVisible && ticketQuery.data?.ticket
      ? getCameraMjpegUrl(deviceId, ticketQuery.data.ticket)
      : null;

  const handleImageError = () => {
    setReady(false);
    if (retryTimer.current) clearTimeout(retryTimer.current);
    if (attempts.current >= MAX_RECONNECT) {
      setGaveUp(true);
      return;
    }
    attempts.current += 1;
    const delay = Math.min(1000 * 2 ** attempts.current, 15000);
    retryTimer.current = setTimeout(() => {
      void ticketQuery.refetch();
    }, delay);
  };

  const handleImageLoad = () => {
    attempts.current = 0;
    setGaveUp(false);
    setReady(true);
  };

  const retryNow = () => {
    attempts.current = 0;
    setGaveUp(false);
    void ticketQuery.refetch();
  };

  const toggle = async () => {
    if (!stream) return;
    setBusy(true);
    setError("");
    try {
      const next = stream.enabled
        ? await stopCameraStream(deviceId)
        : await startCameraStream(deviceId);
      queryClient.setQueryData(["camera-stream", deviceId], next);
      // Backend menghapus tiket lama saat stream berhenti, jadi minta tiket baru.
      queryClient.removeQueries({ queryKey: ["camera-ticket", deviceId] });
      attempts.current = 0;
      setGaveUp(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah status stream.");
    } finally {
      setBusy(false);
    }
  };

  if (streamQuery.isPending) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-xl bg-ink/[0.05] text-sm text-muted">
        Memuat kamera...
      </div>
    );
  }

  if (streamQuery.isError || !stream) {
    return (
      <div
        className="rounded-xl border border-danger/25 bg-danger/5 p-4 text-sm text-danger"
        role="alert"
      >
        {streamQuery.error instanceof Error
          ? streamQuery.error.message
          : "Gagal memuat data kamera."}
      </div>
    );
  }

  const st = viaBridge ? BRIDGE_LABEL : STATE_LABEL[stream.state];
  const detections = stream.deteksi ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={st.variant}>{st.text}</Badge>
          {detections.length > 0 ? (
            detections.map((d) => {
              const kelas = d.kelas.toLowerCase();
              const isFall = kelas.includes("fall") && !kelas.startsWith("non");
              return (
                <Badge key={`${d.kelas}-${d.confidence}`} variant={isFall ? "danger" : "success"}>
                  {d.kelas} {(d.confidence * 100).toFixed(0)}%
                </Badge>
              );
            })
          ) : stream.state === "running" || viaBridge ? (
            <Badge variant="neutral">Tidak ada orang terdeteksi</Badge>
          ) : null}
        </div>
        {stream.lastSeen && (
          <span className="text-xs text-muted">
            Frame terakhir: {new Date(stream.lastSeen).toLocaleTimeString("id-ID")}
          </span>
        )}
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        {mjpegUrl && !gaveUp ? (
          // biome-ignore lint/performance/noImgElement: MJPEG (multipart) tidak didukung next/image
          <img
            ref={imgRef}
            key={mjpegUrl}
            src={mjpegUrl}
            alt="Livecam CCTV"
            onLoad={handleImageLoad}
            onError={handleImageError}
            className="h-full w-full object-contain"
          />
        ) : null}

        {ready && showPose && (
          <PoseOverlay
            objek={poseObjek}
            jatuhKonfirmasi={pose?.jatuhKonfirmasi ?? false}
            imgRef={imgRef}
          />
        )}

        {!ready && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center text-sm text-white/80">
            {!isActive ? (
              <>
                <p>
                  {stream.configured
                    ? "Stream kamera belum dinyalakan."
                    : "Kamera ini belum mengirim gambar."}
                </p>
                {canManage && (
                  <p className="max-w-md text-xs text-white/60">
                    Server di internet tidak bisa membuka kamera di jaringan rumah. Jalankan camera
                    bridge di komputer rumah lansia (lihat panduan bridge), atau isi alamat kamera
                    di halaman Perangkat bila server satu jaringan dengan kamera.
                  </p>
                )}
                {canManage && stream.configured && (
                  <Button variant="accent" size="sm" disabled={busy} onClick={toggle}>
                    {busy ? "Memulai..." : "Mulai stream"}
                  </Button>
                )}
                {canManage && !stream.configured && (
                  <Link href="/devices" className="underline underline-offset-2">
                    Atur kamera di halaman Perangkat
                  </Link>
                )}
              </>
            ) : !tabVisible ? (
              <p>Siaran dijeda saat tab tidak terlihat.</p>
            ) : gaveUp ? (
              <>
                <p>Koneksi livecam terputus.</p>
                <Button variant="secondary" size="sm" onClick={retryNow}>
                  Coba lagi
                </Button>
              </>
            ) : (
              <p>Menghubungkan stream livecam...</p>
            )}
          </div>
        )}

        {ready && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-danger" aria-hidden="true" />
            LIVE
          </span>
        )}
      </div>

      {ready && (
        <div className="space-y-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={showPose}
              onChange={(e) => setShowPose(e.target.checked)}
              className="h-3.5 w-3.5 accent-current"
            />
            Tampilkan deteksi AI (YOLO)
          </label>
          {showPose && (
            <p className="text-xs text-muted">
              Kotak = orang terdeteksi beserta kelas dan tingkat keyakinan (hijau = normal, kuning
              "Fall?" = dugaan sesaat, merah = jatuh bertahan dan memicu alarm). Titik dan garis
              kuning = kerangka tubuh (kepala, bahu, siku, pinggul, lutut) yang dipakai AI untuk
              menilai postur.
            </p>
          )}
        </div>
      )}

      {stream.state === "error" && stream.logs.length > 0 && (
        <p className="text-xs text-danger" role="status">
          {stream.logs[stream.logs.length - 1]}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Siaran langsung, tidak direkam dan tidak disimpan oleh sistem.
        </p>
        {canManage && (
          <div className="flex items-center gap-2">
            {isActive && !(viaBridge && !stream.enabled) && (
              <Button variant="danger" size="sm" disabled={busy} onClick={toggle}>
                {busy ? "Memproses..." : "Hentikan stream"}
              </Button>
            )}
            <Link
              href="/devices"
              className="text-xs font-medium text-accent-dark underline underline-offset-2"
            >
              Pengaturan kamera
            </Link>
          </div>
        )}
      </div>

      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
