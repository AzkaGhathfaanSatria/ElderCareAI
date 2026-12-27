import Badge from "../ui/Badge";
import EcgTrace from "../ui/EcgTrace";

const momen = [
  {
    jam: "07.00",
    judul: "Pagi yang tenang",
    isi: "Keluarga mendapat ringkasan: tidur cukup, detak normal, tidak ada kejadian semalam.",
    status: "aman",
    nilai: "78",
    badge: <Badge variant="success">Stabil</Badge>,
  },
  {
    jam: "14.20",
    judul: "Ada yang tidak biasa",
    isi: "Detak jantung naik di atas batas. Notifikasi masuk ke HP, tanpa perlu membuka aplikasi.",
    status: "waspada",
    nilai: "130",
    badge: <Badge variant="warning">Detak jantung tinggi</Badge>,
  },
  {
    jam: "22.40",
    judul: "Kabar cepat sampai",
    isi: "Kamera mengenali pola jatuh. Peringatan darurat dikirim lengkap dengan tautan ke kamera.",
    status: "darurat",
    nilai: "112",
    badge: <Badge variant="danger">Jatuh terdeteksi</Badge>,
  },
] as const;

/** Tiga momen dalam satu hari. Semua angka dan nama di sini ilustrasi, bukan data nyata. */
function SehariBersama() {
  return (
    <section className="border-y border-border bg-surface">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="max-w-xl text-3xl font-semibold sm:text-4xl">
            Sehari bersama ElderCare AI
          </h2>
          <p className="text-sm text-muted">Contoh ilustrasi dengan data fiktif</p>
        </div>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {momen.map((m, i) => (
            <li
              key={m.jam}
              className={`flex flex-col border border-border bg-paper p-5 md:min-h-[21rem] ${
                i === 1 ? "md:mt-6" : i === 2 ? "md:mt-12" : ""
              }`}
            >
              <p className="angka text-4xl font-semibold text-accent-dark">{m.jam}</p>
              <h3 className="mt-3 text-2xl font-semibold">{m.judul}</h3>
              <p className="mt-2 leading-7 text-muted">{m.isi}</p>
              <div className="mt-auto pt-6">
                <div className="kertas-ekg border border-border bg-surface px-3 py-2">
                  <EcgTrace status={m.status} className="h-9" />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="angka text-xl font-semibold">
                      {m.nilai}{" "}
                      <span className="font-sans text-xs font-normal text-muted">bpm</span>
                    </p>
                    {m.badge}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default SehariBersama;
