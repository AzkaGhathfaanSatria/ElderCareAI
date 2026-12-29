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

/** Pola satu putaran: lebar dan tinggi tiap detak. Darurat tidak beraturan. */
function pattern(status: EcgStatus): [number, number][] {
  if (status === "darurat")
    return [
      [74, 17],
      [96, 9],
      [58, 19],
      [110, 12],
      [66, 16],
    ];
  if (status === "waspada") return [[84, 14]];
  return [[124, 15]];
}

/**
 * Garis detak untuk dua putaran identik berturut-turut. Panjang satu putaran selalu bilangan
 * bulat dari pola, jadi saat digeser setengah lebar garis tersambung mulus tanpa loncatan.
 */
export function ecgLoop(status: EcgStatus): { d: string; width: number } {
  if (status === "offline") return { d: `M0,${MID} L1440,${MID}`, width: 1440 };
  const pat = pattern(status);
  const cycle = pat.reduce((sum, [w]) => sum + w, 0);
  const repeats = Math.max(1, Math.round(720 / cycle));
  const half = cycle * repeats;
  let d = `M0,${MID}`;
  let x = 0;
  for (let n = 0; n < 2 * repeats; n++) {
    for (const [w, a] of pat) {
      d += ` ${beat(x, w, a)}`;
      x += w;
    }
  }
  return { d, width: half * 2 };
}

/** Detik untuk satu putaran garis melintasi kotak: makin gawat, makin cepat. */
const SWEEP_SECONDS: Record<EcgStatus, number> = {
  aman: 7,
  waspada: 3.6,
  darurat: 1.8,
  offline: 0,
};

/**
 * Garis detak sebagai penanda status: bergerak pelan saat aman, lebih cepat saat waspada,
 * dan cepat tidak beraturan saat darurat. Ini gambaran status, bukan rekaman EKG sungguhan.
 */
function EcgTrace({ status, className = "", label }: EcgTraceProps) {
  const color = COLOR[status];
  const { d, width } = ecgLoop(status);
  const seconds = SWEEP_SECONDS[status];
  return (
    <div className={`overflow-hidden ${className}`} role="img" aria-label={label ?? LABEL[status]}>
      <svg
        viewBox={`0 0 ${width} ${H}`}
        preserveAspectRatio="none"
        className={`h-full w-[200%] ${seconds > 0 ? "animate-ekg-sweep" : ""}`}
        style={seconds > 0 ? { animationDuration: `${seconds}s` } : undefined}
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
