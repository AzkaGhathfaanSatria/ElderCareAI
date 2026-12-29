/**
 * Ilustrasi kerangka tubuh dalam tiga momen: berdiri, kehilangan keseimbangan, jatuh.
 * Menggambarkan cara kamera "membaca" posisi tubuh. Bukan rekaman nyata.
 */
const FIGURE = (
  <g strokeLinecap="round" strokeLinejoin="round" fill="none">
    <circle cx="30" cy="18" r="7" />
    <path d="M30 26V58M30 34L17 50M30 34L43 50M30 58L21 90M30 58L39 90" />
  </g>
);

const JOINTS: Array<[number, number]> = [
  [30, 18],
  [30, 34],
  [17, 50],
  [43, 50],
  [30, 58],
  [21, 90],
  [39, 90],
];

const POSES = [
  { x: 0, rotate: 0, label: "Berdiri", color: "#e6bd7e" },
  { x: 112, rotate: 26, label: "Kehilangan keseimbangan", color: "#f0c25a" },
  { x: 215, rotate: 84, label: "Jatuh terdeteksi", color: "#e8806a" },
] as const;

function PoseJatuh() {
  return (
    <figure>
      <svg
        viewBox="0 0 345 132"
        className="h-auto w-full"
        role="img"
        aria-label="Tiga gambar kerangka tubuh: berdiri, miring kehilangan keseimbangan, lalu tergeletak"
      >
        <line x1="0" y1="92" x2="345" y2="92" stroke="#ffffff" strokeOpacity=".25" />
        {POSES.map((pose) => (
          <g
            key={pose.label}
            transform={`translate(${pose.x} 0) rotate(${pose.rotate} 30 91)`}
            stroke={pose.color}
            strokeWidth="3"
          >
            {FIGURE}
            {JOINTS.map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" fill={pose.color} stroke="none" />
            ))}
          </g>
        ))}
        {POSES.map((pose) => (
          <text
            key={pose.label}
            x={pose.x + (pose.rotate > 60 ? 58 : 30)}
            y="120"
            textAnchor="middle"
            fill="#ffffff"
            fillOpacity=".75"
            fontSize="12.5"
          >
            {pose.label}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">Ilustrasi cara kamera membaca posisi tubuh.</figcaption>
    </figure>
  );
}

export default PoseJatuh;
