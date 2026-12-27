export type EcgStatus = "aman" | "waspada" | "darurat" | "offline";

interface EcgTraceProps {
  status: EcgStatus;
  className?: string;
  /** Teks untuk pembaca layar. Bila kosong dipakai teks bawaan sesuai status. */
  label?: string;
}

const LABEL: Record<EcgStatus, string> = {
  aman: "Irama stabil",
  waspada: "Irama lebih cepat, perlu dipantau",
  darurat: "Irama tidak teratur, peringatan darurat",
  offline: "Tidak ada data masuk",
};

const COLOR: Record<EcgStatus, string> = {
  aman: "var(--color-safe)",
  waspada: "var(--color-warn)",
  darurat: "var(--color-danger)",
  offline: "var(--color-muted)",
};

const H = 40;
const MID = 22;

/** Satu detak: garis datar, gelombang P, kompleks QRS, gelombang T. `w` = lebar satu detak, `a` = tinggi puncak. */
function beat(x: number, w: number, a: number) {
  const u = w / 120;
  const p = (dx: number, y: number) => `L${(x + dx * u).toFixed(1)},${y.toFixed(1)}`;
  return [
    p(26, MID),
    `Q${(x + 31 * u).toFixed(1)},${MID - 6},${(x + 38 * u).toFixed(1)},${MID}`,
    p(46, MID),
    p(50, MID + 3),
    p(55, MID - a),
    p(61, MID + a * 0.55),
    p(65, MID),
    p(72, MID),
    `Q${(x + 82 * u).toFixed(1)},${MID - 9},${(x + 94 * u).toFixed(1)},${MID}`,
    p(w, MID),
  ].join(" ");
}

/** Deretan detak sepanjang `total` satuan. Darurat: lebar dan tinggi tiap detak berbeda-beda. */
export function ecgPath(status: EcgStatus, total = 1440): string {
  if (status === "offline") return `M0,${MID} L${total},${MID}`;
  let d = `M0,${MID}`;
  let x = 0;
  let i = 0;
  const chaos: [number, number][] = [
    [74, 17],
    [96, 9],
    [58, 19],
    [110, 12],
    [66, 16],
  ];
  while (x < total) {
    const [w, a]: [number, number] =
      status === "darurat"
        ? (chaos[i % chaos.length] ?? [74, 17])
        : status === "waspada"
          ? [84, 14]
          : [124, 15];
    d += ` ${beat(x, w, a)}`;
    x += w;
    i += 1;
  }
  return d;
}

/**
 * Garis detak sebagai penanda status. Hanya status darurat yang bergerak, supaya gerakan
 * berarti sesuatu: ada yang perlu dilihat sekarang.
 */
function EcgTrace({ status, className = "", label }: EcgTraceProps) {
  const color = COLOR[status];
  const d = ecgPath(status);
  return (
    <div className={`overflow-hidden ${className}`} role="img" aria-label={label ?? LABEL[status]}>
      <svg
        viewBox={`0 0 1440 ${H}`}
        preserveAspectRatio="none"
        className={`h-full w-[200%] ${status === "darurat" ? "animate-ekg-sweep" : ""}`}
        aria-hidden="true"
      >
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={status === "offline" ? "3 6" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

export default EcgTrace;
