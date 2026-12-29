"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Mengubah angka secara halus menuju nilai baru (mulai dari 0 saat pertama tampil).
 * Bila pengguna memilih "kurangi gerakan", angka langsung tampil tanpa animasi.
 */
export function useCountUp(target: number, durationMs = 800): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || durationMs <= 0) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      const eased = 1 - (1 - t) ** 3;
      const value = origin + (target - origin) * eased;
      from.current = value;
      setShown(value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return shown;
}

/**
 * Mengembalikan true selama sekitar satu detik setelah `value` berubah
 * (bukan saat tampil pertama kali). Dipakai untuk menyorot data yang baru masuk.
 */
export function useBaruBerubah(value: unknown, durationMs = 1200): boolean {
  const [flash, setFlash] = useState(false);
  const first = useRef(true);
  const last = useRef(value);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      last.current = value;
      return;
    }
    if (Object.is(last.current, value)) return;
    last.current = value;
    setFlash(true);
    const id = setTimeout(() => setFlash(false), durationMs);
    return () => clearTimeout(id);
  }, [value, durationMs]);

  return flash;
}
