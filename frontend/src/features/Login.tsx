"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import BrandMark from "../components/ui/BrandMark";
import EcgTrace from "../components/ui/EcgTrace";
import TextField from "../components/ui/TextField";
import { type LoginInput, LoginSchema } from "../schemas/authSchema";
import { login } from "../services/backendApi";

type LoginFormState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "success" }
  | { status: "error"; message: string };

function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [formState, setFormState] = useState<LoginFormState>({
    status: "idle",
  });

  const loading = formState.status === "submitting";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setFormState({ status: "idle" });

    const formData: LoginInput = {
      email,
      password,
    };

    const validation = LoginSchema.safeParse(formData);

    if (!validation.success) {
      const firstError = validation.error.issues[0]?.message ?? "Data login tidak valid.";

      setFormState({
        status: "error",
        message: firstError,
      });

      return;
    }

    setFormState({ status: "submitting" });

    try {
      const user = await login(validation.data);
      setFormState({ status: "success" });
      queryClient.setQueryData(["session"], user);
      router.push(user.role === "admin" ? "/admin" : "/dashboard");
    } catch (err) {
      const isNetwork = err instanceof TypeError;
      setFormState({
        status: "error",
        message: isNetwork
          ? "Tidak dapat terhubung ke server. Periksa koneksi internet atau coba beberapa saat lagi."
          : err instanceof Error
            ? err.message
            : "Login gagal. Coba lagi.",
      });
    }
  };

  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-[1.05fr_1fr]">
      <aside className="kertas-ekg-gelap relative hidden flex-col justify-between bg-sidebar p-12 text-white lg:flex">
        <Link href="/" className="flex w-fit items-center gap-3" aria-label="ElderCare AI beranda">
          <BrandMark size={44} tone="accent" />
          <span className="font-display text-xl font-semibold">ElderCare AI</span>
        </Link>

        <div>
          <h2 className="max-w-md text-5xl font-semibold leading-[1.05]">
            Yang kamu sayangi, tetap terpantau.
          </h2>
          <p className="mt-5 max-w-sm leading-7 text-white/70">
            Detak, aktivitas, dan kejadian jatuh dalam satu lembar jaga yang bisa dibuka keluarga
            dan tenaga medis.
          </p>
          <EcgTrace status="aman" className="mt-10 h-16 opacity-90" label="Contoh garis detak" />
        </div>

        <p className="text-xs text-white/50">ElderCare AI © 2026</p>
      </aside>

      <div className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Link
            href="/"
            className="group mb-8 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted transition-colors duration-200 hover:text-ink"
          >
            <span aria-hidden="true">←</span>
            Kembali ke beranda
          </Link>

          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark size={40} />
            <span className="font-display text-lg font-semibold text-ink">ElderCare AI</span>
          </div>

          <header className="lembar pt-5">
            <h1 className="text-3xl font-semibold text-ink">Masuk</h1>
            <p className="mt-2 text-muted">Lanjutkan memantau lansia dari akunmu.</p>
          </header>

          <form onSubmit={handleSubmit} noValidate className="mt-7">
            {formState.status === "error" && (
              <div
                role="alert"
                aria-live="polite"
                className="mb-5 flex items-start gap-3 rounded-md border border-danger/30 border-l-4 border-l-danger bg-danger/[0.06] px-4 py-3 text-sm text-danger"
              >
                <p>{formState.message}</p>
              </div>
            )}

            <TextField
              id="email"
              name="email"
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@keluarga.id"
              autoComplete="email"
              aria-label="Email pengguna"
              wrapperClassName="mb-5"
            />

            <TextField
              id="password"
              name="password"
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Masukkan password"
              autoComplete="current-password"
              aria-label="Password pengguna"
              wrapperClassName="mb-2"
            />

            <div className="mb-6 text-right">
              <button
                type="button"
                onClick={() => router.push("/forgot-password")}
                className="text-sm font-medium text-accent-dark underline-offset-2 hover:underline"
              >
                Lupa password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              aria-label="Masuk ke sistem ElderCare AI"
              className="w-full rounded-md bg-accent px-4 py-3.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            Belum memiliki akun?{" "}
            <button
              type="button"
              onClick={() => router.push("/register")}
              className="font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4 transition hover:text-accent-dark"
            >
              Daftar sekarang
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}

export default LoginPage;
