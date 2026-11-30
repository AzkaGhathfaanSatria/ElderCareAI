"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import CameraLiveView from "../components/devices/CameraLiveView";
import ElderSelector from "../components/elderly/ElderSelector";
import Footer from "../components/layout/Footer";
import TopNav from "../components/layout/TopNav";
import Badge from "../components/ui/Badge";
import Card from "../components/ui/Card";
import EmptyStateMessage from "../components/ui/EmptyStateMessage";
import { useSelectedElder } from "../hooks/useSelectedElder";
import { useSession } from "../hooks/useSession";
import { type BackendDevice, getDevices } from "../services/backendApi";

const CAMERA_ID = /^c-\d+$/;

const cameraLabel = (camera: BackendDevice) => String(camera.deviceId ?? camera.name ?? camera.id);

function CameraMonitoring() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const session = useSession();
  const selection = useSelectedElder();
  const devicesQuery = useQuery({ queryKey: ["devices"], queryFn: getDevices });

  const canManage = session.data?.role === "keluarga";
  const selectedElder = selection.elders.find((elder) => elder.id === selection.selectedId);

  const cameras = useMemo(
    () =>
      (devicesQuery.data ?? []).filter(
        (device) => CAMERA_ID.test(device.id) && device.elderId === selection.selectedId,
      ),
    [devicesQuery.data, selection.selectedId],
  );

  const requestedCamera = params.get("kamera") ?? "";
  const activeCamera = cameras.find((camera) => camera.id === requestedCamera) ?? cameras[0];

  const selectCamera = (id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("kamera", id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const isLoading = selection.isLoading || devicesQuery.isPending;

  return (
    <div className="min-h-screen bg-paper">
      <TopNav />

      <main className="min-w-0">
        <div className="p-4 sm:p-6 lg:p-8">
          <header className="mb-6">
            <h1 className="font-serif text-2xl text-ink sm:text-3xl">Livecam</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
              Pantau kondisi lansia secara langsung dari kamera CCTV. Deteksi jatuh oleh AI
              ditampilkan di atas video.
            </p>
          </header>

          <ElderSelector
            elders={selection.elders}
            selectedId={selection.selectedId}
            onSelect={selection.select}
          />

          {isLoading ? (
            <Card className="p-6">
              <p className="text-sm text-muted">Memuat kamera...</p>
            </Card>
          ) : devicesQuery.isError ? (
            <Card className="p-6" role="alert">
              <p className="text-sm text-danger">
                {devicesQuery.error instanceof Error
                  ? devicesQuery.error.message
                  : "Gagal memuat daftar kamera."}
              </p>
            </Card>
          ) : !selection.selectedId ? (
            <Card className="p-6">
              <EmptyStateMessage message="Belum ada lansia yang dapat dipantau." />
            </Card>
          ) : cameras.length === 0 ? (
            <Card className="p-6 text-center">
              <h2 className="font-serif text-lg text-ink">Belum ada kamera</h2>
              <p className="mt-1 text-sm text-muted">
                {selectedElder?.name ?? "Lansia ini"} belum memiliki kamera CCTV terdaftar.
              </p>
              {canManage && (
                <Link
                  href="/devices"
                  className="mt-3 inline-block text-sm font-medium text-accent-dark underline underline-offset-2"
                >
                  Daftarkan kamera di halaman Perangkat
                </Link>
              )}
            </Card>
          ) : (
            <Card className="p-4 sm:p-6">
              {cameras.length > 1 && (
                <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Pilih kamera">
                  {cameras.map((camera) => {
                    const isActive = camera.id === activeCamera?.id;
                    return (
                      <button
                        key={camera.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => selectCamera(camera.id)}
                        className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${
                          isActive
                            ? "border-ink bg-ink text-surface"
                            : "border-border bg-surface text-ink-soft hover:bg-ink/5"
                        }`}
                      >
                        {cameraLabel(camera)}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeCamera && (
                <>
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-lg text-ink">{cameraLabel(activeCamera)}</h2>
                    {activeCamera.location && activeCamera.location !== "Belum diatur" && (
                      <Badge variant="info">{activeCamera.location}</Badge>
                    )}
                    {selectedElder && (
                      <span className="text-sm text-muted">{selectedElder.name}</span>
                    )}
                  </div>
                  <CameraLiveView
                    key={activeCamera.id}
                    deviceId={activeCamera.id}
                    canManage={canManage}
                  />
                </>
              )}
            </Card>
          )}
        </div>

        <Footer />
      </main>
    </div>
  );
}

export default CameraMonitoring;
