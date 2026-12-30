import Link from "next/link";

import HeroKartu from "../components/landing/HeroKartu";
import LandingNav from "../components/landing/LandingNav";
import LembarJagaDemo from "../components/landing/LembarJagaDemo";
import PoseJatuh from "../components/landing/PoseJatuh";
import SehariBersama from "../components/landing/SehariBersama";
import BrandMark from "../components/ui/BrandMark";

const fiturLain = [
  {
    title: "Semua lansia, satu layar",
    description:
      "Yang perlu perhatian selalu di urutan teratas, lengkap dengan detak, oksigen, dan aktivitas.",
  },
  {
    title: "Peringatan sampai ke HP",
    description:
      "Notifikasi masuk ke dashboard dan HP keluarga, dengan jeda agar kejadian yang sama tidak berulang-ulang.",
  },
  {
    title: "Hubungkan jam lewat QR",
    description:
      "Scan sekali dari aplikasi mobile, lalu data dari Health Connect mengalir sendiri.",
  },
  {
    title: "Akses sesuai peran",
    description:
      "Keluarga melihat lansianya sendiri, tenaga medis hanya yang diizinkan, admin mengurus sistem.",
  },
  {
    title: "Aplikasi Android",
    description:
      "Lihat kondisi, terima peringatan, dan kelola jam dari HP, di mana pun keluarga berada.",
  },
];

const steps = [
  [
    "1",
    "Hubungkan perangkat",
    "Daftarkan wearable dan kamera, lalu hubungkan jam dengan scan QR dari aplikasi mobile.",
  ],
  [
    "2",
    "Data dianalisis",
    "Backend memproses data wearable dan hasil computer vision secara berkala.",
  ],
  [
    "3",
    "Risiko dinilai",
    "AI dan alert engine membantu menentukan kondisi yang perlu diperhatikan.",
  ],
  [
    "4",
    "Keluarga mendapat kabar",
    "Peringatan tampil di dashboard dan dikirim sebagai push notification ke HP.",
  ],
];

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-x-clip bg-paper text-ink">
      <LandingNav />

      <section
        id="tentang"
        className="mx-auto max-w-7xl px-5 pb-14 pt-10 sm:px-8 lg:px-10 lg:pb-20 lg:pt-14"
      >
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div>
            <h1 className="text-5xl font-semibold sm:text-6xl lg:text-[4.1rem] lg:leading-[1.05]">
              Tetap dekat, meski tidak selalu di samping.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-ink-soft">
              ElderCare AI membantu keluarga dan tenaga medis memantau kondisi lansia melalui
              wearable, kamera, dan analisis AI dalam satu sistem yang terintegrasi.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="rounded-md bg-accent px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
              >
                Buat akun
              </Link>
              <Link
                href="/login"
                className="rounded-md border border-ink/30 px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-ink/5"
              >
                Masuk
              </Link>
            </div>
            <p className="mt-6 max-w-md text-xs leading-5 text-muted">
              Dibangun untuk mendukung pemantauan dini, bukan menggantikan diagnosis atau keputusan
              medis.
            </p>
          </div>
          <HeroKartu />
        </div>

        <div className="mt-14">
          <LembarJagaDemo />
        </div>
      </section>

      <SehariBersama />

      <section id="fitur" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <h2 className="max-w-2xl text-4xl font-semibold sm:text-5xl">
            Dibuat supaya keluarga cukup melihat yang penting.
          </h2>
          <p className="max-w-sm leading-7 text-muted">
            Tampilannya dirancang sederhana: yang darurat selalu di atas, sisanya tidak mengganggu.
          </p>
        </div>
        <div className="mt-12 grid gap-6 lg:grid-cols-[1.05fr_1fr]">
          <div className="flex flex-col justify-between bg-sidebar p-7 text-white sm:p-9">
            <div>
              <p className="text-sm font-medium text-accent-light">Fitur utama</p>
              <h3 className="mt-2 text-3xl font-semibold sm:text-4xl">Deteksi jatuh berbasis AI</h3>
              <p className="mt-4 max-w-md leading-7 text-white/75">
                Kamera membaca kerangka tubuh, jam tangan membaca detak dan gerakan. Bila keduanya
                menunjukkan pola jatuh, keluarga langsung diberi tahu.
              </p>
            </div>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              {[
                ["2 sumber", "kamera dan jam tangan"],
                ["5 detik", "postur jatuh harus bertahan"],
                ["Ya / Alarm palsu", "keluarga yang memastikan"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="font-display text-xl font-semibold text-accent-light">{k}</dt>
                  <dd className="mt-1 text-sm leading-5 text-white/65">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-10">
              <PoseJatuh />
            </div>
          </div>

          <ul className="flex flex-col justify-between">
            {fiturLain.map((feature) => (
              <li
                key={feature.title}
                className="border-l-4 border-l-accent/70 py-4 pl-5 transition-colors hover:border-l-accent hover:bg-surface sm:pl-6"
              >
                <h3 className="text-xl font-semibold">{feature.title}</h3>
                <p className="mt-1 leading-7 text-muted">{feature.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="alur" className="bg-sidebar text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <h2 className="max-w-2xl text-4xl font-semibold sm:text-5xl">
              Dari data menjadi tindakan yang lebih cepat.
            </h2>
            <p className="max-w-sm leading-7 text-white/70">
              Setelah perangkat terhubung, semua langkah ini berjalan otomatis tanpa perlu dipantau
              terus-menerus.
            </p>
          </div>
          <ol className="mt-16 grid gap-10 md:grid-cols-4">
            {steps.map(([number, title, description]) => (
              <li key={number} className="relative border-t-2 border-white/25 pt-6">
                <span className="angka absolute -top-4 left-0 flex size-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                  {number}
                </span>
                <h3 className="text-2xl font-semibold">{title}</h3>
                <p className="mt-3 leading-7 text-white/70">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-accent text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-5 py-14 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10 lg:py-16">
          <div>
            <h2 className="max-w-2xl text-4xl font-semibold sm:text-5xl">
              Mulai dari satu lansia. Sisanya menyusul.
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-8 text-white/85">
              Buat akun, daftarkan jam atau kamera, dan keluarga bisa langsung ikut memantau.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/register"
              className="rounded-md bg-white px-6 py-3.5 text-sm font-semibold text-accent-dark transition-colors hover:bg-paper"
            >
              Buat akun
            </Link>
            <Link
              href="/login"
              className="text-sm font-semibold underline underline-offset-4 hover:text-white/80"
            >
              Sudah punya akun? Masuk
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 text-xs text-muted sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <div className="flex items-center gap-3">
            <BrandMark size={32} />
            <span>ElderCare AI © 2026</span>
          </div>
          <p>Sistem deteksi jatuh lansia multimodal berbasis wearable dan computer vision.</p>
        </div>
      </footer>
    </main>
  );
}
