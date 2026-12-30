import Badge from "../ui/Badge";
import EcgTrace from "../ui/EcgTrace";

/** Kartu "satu lansia" di hero. Semua angka dan nama ilustrasi (data fiktif), bukan data nyata. */
function HeroKartu() {
  return (
    <figure className="relative">
      <div className="border border-border border-t-2 border-t-ink bg-surface shadow-[var(--shadow-card-lg)]">
        <figcaption className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <p className="font-display text-2xl font-semibold leading-tight">Ibu Sumiati</p>
            <p className="text-sm text-muted">74 tahun</p>
          </div>
          <Badge variant="success">Wearable terhubung</Badge>
        </figcaption>

        <div className="kertas-ekg mt-4 border-y border-border px-5 py-4">
          <div className="flex items-end gap-3">
            <p className="angka text-6xl font-semibold leading-none">78</p>
            <span className="pb-1 font-sans text-sm text-muted">bpm</span>
            <svg
              viewBox="0 0 24 24"
              className="mb-1 size-7 shrink-0 animate-denyut text-safe"
              style={{ animationDuration: "0.77s" }}
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 21C12 21 3 14.5 3 8.5A4.5 4.5 0 0 1 12 6.5A4.5 4.5 0 0 1 21 8.5C21 14.5 12 21 12 21Z" />
            </svg>
          </div>
          <EcgTrace status="aman" className="mt-3 h-14" />
        </div>

        <dl className="grid grid-cols-3 divide-x divide-border">
          {[
            ["SpO2", "97%"],
            ["Langkah", "4.210"],
            ["Tidur", "7 jam"],
          ].map(([k, v]) => (
            <div key={k} className="px-5 py-4">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="angka mt-0.5 text-2xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-3 text-xs text-muted">Contoh tampilan dengan data fiktif.</p>
    </figure>
  );
}

export default HeroKartu;
