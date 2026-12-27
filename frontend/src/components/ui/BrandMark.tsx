interface BrandMarkProps {
  /** Sisi kotak logo dalam piksel. */
  size?: number;
  /** Warna latar kotak: cokelat tua (default) atau aksen. */
  tone?: "ink" | "accent";
  /** Kelas radius, mis. "rounded-lg". */
  rounded?: string;
  className?: string;
}

/**
 * Logo ElderCare AI: pasangan lansia berpelukan dalam hati, dinaungi atap pelindung, di atas garis denyut nadi.
 */
function BrandMark({
  size = 40,
  tone = "ink",
  rounded = "rounded-md",
  className = "",
}: BrandMarkProps) {
  const background = tone === "accent" ? "bg-accent" : "bg-ink";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${background} ${rounded} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        aria-hidden="true"
        width={Math.round(size * 0.8)}
        height={Math.round(size * 0.8)}
        viewBox="0 0 32 32"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4.5 26.5V15a11.5 11.5 0 0 1 23 0v11.5" stroke="#9aa9ff" strokeWidth="1.9" />
        <image href="/logo-mark.png" x="5.5" y="6.5" width="21" height="21" />
        <path d="M1.5 29h6.5l1.6-2.4 2.2 4.4 1.8-2H30.5" stroke="#ff6a55" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

export default BrandMark;
