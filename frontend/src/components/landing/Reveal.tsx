import type { ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  /** Dipertahankan agar pemanggil lama tetap jalan; tidak lagi dipakai. */
  delay?: number;
  className?: string;
}

/**
 * Dulu memunculkan setiap bagian dengan efek naik-memudar. Sekarang isi langsung tampil:
 * gerakan dipakai hanya untuk hal yang perlu perhatian (mis. garis detak saat darurat).
 */
function Reveal({ children, className = "" }: RevealProps) {
  return <div className={className}>{children}</div>;
}

export default Reveal;
