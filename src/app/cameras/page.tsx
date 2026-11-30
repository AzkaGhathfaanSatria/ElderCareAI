import type { Metadata } from "next";
import { Suspense } from "react";

import PageLoadingFallback from "../../components/ui/PageLoadingFallback";
import CameraMonitoring from "../../features/CameraMonitoring";

export const metadata: Metadata = {
  title: "Livecam | ElderCare AI",
  description: "Pantau lansia secara langsung dari kamera CCTV dengan deteksi jatuh oleh AI.",
};

export default function CamerasPage() {
  return (
    <Suspense fallback={<PageLoadingFallback />}>
      <CameraMonitoring />
    </Suspense>
  );
}
