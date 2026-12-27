"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useEldersOverviewQuery } from "../../hooks/useElderCareQuery";
import { useSession } from "../../hooks/useSession";
import { useUnreadNotifications } from "../../hooks/useUnreadNotifications";
import { ecgStatusFor } from "../../lib/healthStatus";
import { getInitials } from "../../lib/initials";
import { roleLabel } from "../../lib/userDisplay";
import { getDevices, logout } from "../../services/backendApi";
import BrandMark from "../ui/BrandMark";

interface TopNavProps {
  hasNotification?: boolean;
}

/** Titik hijau berdenyut: ada kamera yang sedang mengirim gambar. */
function LiveDot() {
  return (
    <span className="relative flex h-2 w-2" role="img" aria-label="Kamera sedang live">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-safe opacity-60 motion-reduce:animate-none" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-safe" />
    </span>
  );
}

function TopNav({ hasNotification = false }: TopNavProps) {
  const router = useRouter();
  const pathname = usePathname();

  const sessionQuery = useSession();
  const queryClient = useQueryClient();
  const user = sessionQuery.data;
  // Sumber kebenaran lonceng: notifikasi belum dibaca. Prop hanya dipakai selagi data belum termuat.
  const unread = useUnreadNotifications(Boolean(user));
  // Titik lonceng bergantung pada data klien (cache query), jadi baru dirender setelah mount
  // supaya HTML server dan klien sama saat hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showBell = mounted && (unread === undefined ? hasNotification : unread > 0);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (sessionQuery.isPending) return;
    if (!user) {
      router.replace(`/login?redirectTo=${encodeURIComponent(pathname)}`);
      return;
    }
    if (pathname.startsWith("/admin") && user.role !== "admin") router.replace("/dashboard");
    if (
      (pathname.startsWith("/dashboard") ||
        pathname.startsWith("/elderly") ||
        pathname.startsWith("/notifications") ||
        pathname.startsWith("/cameras") ||
        pathname.startsWith("/access") ||
        pathname.startsWith("/devices")) &&
      user.role === "admin"
    )
      router.replace("/admin");
    if (pathname.startsWith("/devices") && user.role !== "keluarga") router.replace("/dashboard");
    if (pathname.startsWith("/access") && user.role !== "keluarga") router.replace("/dashboard");
  }, [pathname, router, sessionQuery.isPending, user]);

  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isProfileOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileOpen]);

  const accountMenuItems: Array<{ label: string; path: string; icon: ReactNode }> = [
    {
      label: "Profil Saya",
      path: "/profile",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 20c.8-3.2 3.1-5 7-5s6.2 1.8 7 5" />
        </svg>
      ),
    },
    {
      label: "Pengaturan",
      path: "/settings",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 13a7.97 7.97 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a8 8 0 0 0-1.7-1L14.9 3h-4l-.4 2.9a8 8 0 0 0-1.7 1l-2.5-1-2 3.4L6.4 11a7.97 7.97 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a8 8 0 0 0 1.7 1l.4 2.9h4l.4-2.9a8 8 0 0 0 1.7-1l2.5 1 2-3.4z" />
        </svg>
      ),
    },
  ];

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setIsProfileOpen(false);

    try {
      await logout();
    } finally {
      // Buang cache sesi lama SEBELUM pindah halaman, biar TopNav di
      // halaman login/dashboard berikutnya nggak sempat nampilin identitas
      // user yang barusan logout.
      queryClient.setQueryData(["session"], null);
      router.push("/login");
    }
  };

  const gridIcon = (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </svg>
  );

  const monitoringMenuItems: Array<{
    label: string;
    path: string | null;
    icon: ReactNode;
    roles?: Array<"keluarga" | "tenaga_medis">;
    /** "utama" tampil di bar; "lainnya" masuk menu Lainnya. */
    group: "utama" | "lainnya";
  }> = [
    {
      label: "Dashboard",
      group: "utama",
      path: "/dashboard",
      icon: gridIcon,
    },
    {
      label: "Data Lansia",
      group: "utama",
      path: "/elderly",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="3" />
          <path d="M5 20c.8-3.2 3.1-5 7-5s6.2 1.8 7 5" />
        </svg>
      ),
    },
    {
      label: "Livecam",
      group: "utama",
      path: "/cameras",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="M23 7l-7 5 7 5V7z" />
          <rect x="1" y="5" width="15" height="14" rx="2" />
        </svg>
      ),
    },
    {
      label: "Riwayat",
      group: "lainnya",
      path: "/riwayat",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l2.5 2" />
        </svg>
      ),
    },
    {
      label: "Perangkat",
      group: "utama",
      path: "/devices",
      roles: ["keluarga"],
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="12" height="8" rx="1.5" />
          <path d="M7 17h4" />
          <circle cx="19" cy="9" r="3" />
        </svg>
      ),
    },
    {
      label: "Izin Akses",
      group: "lainnya",
      path: "/access",
      roles: ["keluarga"],
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <rect x="4" y="10" width="16" height="10" rx="1.5" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
      ),
    },
  ];

  const adminMenuItems: Array<{
    label: string;
    path: string;
    icon: ReactNode;
    group: "utama" | "lainnya";
  }> = [
    {
      label: "Dashboard Admin",
      group: "utama",
      path: "/admin",
      icon: gridIcon,
    },
    {
      label: "Manajemen Pengguna",
      group: "utama",
      path: "/admin/users",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <circle cx="9" cy="8" r="3" />
          <path d="M2.5 19c.7-3 2.9-4.6 6.5-4.6s5.8 1.6 6.5 4.6" />
          <path d="M16.5 8.5a2.5 2.5 0 1 1 0-5" />
          <path d="M17.5 14.6c2.4.3 4 1.6 4.5 4.4" />
        </svg>
      ),
    },
    {
      label: "Manajemen Perangkat",
      group: "utama",
      path: "/admin/devices",
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="12" height="8" rx="1.5" />
          <path d="M7 17h4" />
          <circle cx="19" cy="9" r="3" />
          <path d="M19 12v2m0 4h.01" />
        </svg>
      ),
    },
  ];

  const isAdmin = user?.role === "admin";

  const allItems = isAdmin
    ? adminMenuItems
    : monitoringMenuItems.filter(
        (item) =>
          !item.roles || (user && item.roles.includes(user.role as "keluarga" | "tenaga_medis")),
      );
  const mainItems = allItems.filter((item) => item.group === "utama");
  const moreItems = allItems.filter((item) => item.group === "lainnya");

  const bellIcon = (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  );

  // Status seluruh keluarga untuk garis di tepi bawah bar: darurat > waspada > aman.
  const overview = useEldersOverviewQuery(Boolean(user) && !isAdmin);
  // Titik "live" di menu Livecam: ada kamera yang mengirim gambar dalam semenit terakhir.
  const devices = useQuery({
    queryKey: ["devices"],
    queryFn: getDevices,
    enabled: Boolean(user) && !isAdmin,
    refetchInterval: 20_000,
  });
  const adaKameraLive = (devices.data ?? []).some(
    (d) =>
      /^c-\d+$/.test(d.id) && d.lastSeen && Date.now() - new Date(d.lastSeen).getTime() < 60_000,
  );
  const statuses = (overview.data ?? []).map((item) =>
    ecgStatusFor(item.health, item.alert, item.elderly.wearableStatus === "Terhubung"),
  );
  const overall: "darurat" | "waspada" | "aman" | "netral" = statuses.includes("darurat")
    ? "darurat"
    : statuses.includes("waspada")
      ? "waspada"
      : statuses.length > 0
        ? "aman"
        : "netral";
  const STRIPE: Record<"darurat" | "waspada" | "aman" | "netral", { cls: string; label: string }> =
    {
      darurat: { cls: "bg-danger animate-pulse-soft", label: "Ada lansia dalam kondisi darurat" },
      waspada: { cls: "bg-warn", label: "Ada lansia yang perlu dicek" },
      aman: { cls: "bg-safe", label: "Semua lansia stabil" },
      netral: { cls: "bg-white/15", label: "Status belum tersedia" },
    };

  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Jakarta",
        }),
      );
    tick();
    const id = window.setInterval(tick, 20_000);
    return () => window.clearInterval(id);
  }, []);

  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isMoreOpen) return;
    const down = (event: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setIsMoreOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMoreOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [isMoreOpen]);

  // HP: ada bar tab di bawah layar, jadi isi halaman perlu ruang tambahan di bawahnya.
  useEffect(() => {
    document.body.classList.add("has-bottom-nav");
    return () => document.body.classList.remove("has-bottom-nav");
  }, []);

  const unreadCount = unread && unread > 0 ? unread : 0;
  const notifActive = pathname === "/notifications";
  const moreActive = moreItems.some((item) => item.path === pathname);
  const go = (path: string | null) => {
    setIsMoreOpen(false);
    if (path) router.push(path);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-sidebar text-white">
        <div className="flex h-16 items-center gap-6 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => router.push(isAdmin ? "/admin" : "/dashboard")}
            className="flex shrink-0 items-center gap-3"
            aria-label="ElderCare AI, ke halaman utama"
          >
            <BrandMark size={34} tone="accent" />
            <span className="hidden font-display text-lg font-semibold sm:block">ElderCare AI</span>
          </button>

          <nav aria-label="Navigasi utama" className="hidden h-full items-stretch md:flex">
            {mainItems.map((item) => {
              const isActive = item.path !== null && pathname === item.path;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => go(item.path)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex items-center gap-2 whitespace-nowrap px-4 text-sm font-medium transition-colors ${
                    isActive ? "text-white" : "text-white/65 hover:text-white"
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {item.path === "/cameras" && mounted && adaKameraLive && <LiveDot />}
                  {isActive && (
                    <span
                      className="absolute inset-x-3 bottom-0 h-[3px] bg-accent-light"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}

            {moreItems.length > 0 && (
              <div className="relative flex" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setIsMoreOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={isMoreOpen}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap px-4 text-sm font-medium transition-colors ${
                    moreActive ? "text-white" : "text-white/65 hover:text-white"
                  }`}
                >
                  Lainnya
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`h-3.5 w-3.5 transition-transform ${isMoreOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                  {moreActive && (
                    <span
                      className="absolute inset-x-3 bottom-0 h-[3px] bg-accent-light"
                      aria-hidden="true"
                    />
                  )}
                </button>
                {isMoreOpen && (
                  <div
                    role="menu"
                    aria-label="Menu lainnya"
                    className="absolute left-0 top-full w-52 border border-border border-t-2 border-t-ink bg-surface py-1.5 text-ink shadow-[var(--shadow-card-lg)]"
                  >
                    {moreItems.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        onClick={() => go(item.path)}
                        className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition hover:bg-paper ${
                          item.path === pathname
                            ? "font-semibold text-accent-dark"
                            : "text-ink-soft"
                        }`}
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            {clock && (
              <p
                className="angka hidden px-2 text-sm text-white/70 lg:block"
                title="Waktu Indonesia Barat"
              >
                {clock} WIB
              </p>
            )}

            {!isAdmin && (
              <button
                type="button"
                aria-label={
                  unreadCount > 0
                    ? `Buka notifikasi, ${unreadCount} belum dibaca`
                    : "Buka notifikasi"
                }
                aria-current={notifActive ? "page" : undefined}
                onClick={() => router.push("/notifications")}
                className={`relative hidden rounded-md p-2 transition-colors md:block ${
                  notifActive
                    ? "bg-white/15 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {bellIcon}
                {mounted && unreadCount > 0 && (
                  <span className="angka absolute -right-0.5 -top-0.5 flex min-w-[1.15rem] items-center justify-center rounded-sm bg-danger px-1 text-[11px] font-semibold leading-[1.15rem] text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
                {mounted && unreadCount === 0 && showBell && (
                  <span
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger"
                    role="status"
                    aria-label="Ada notifikasi baru"
                  />
                )}
              </button>
            )}

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setIsProfileOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isProfileOpen}
                className="flex items-center gap-3 rounded-md py-1 pl-1 pr-2 transition-colors hover:bg-white/10"
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/15 text-sm font-bold text-white"
                  aria-hidden="true"
                >
                  {user ? getInitials(user.name) : "…"}
                </div>

                <div className="hidden text-left sm:block">
                  <p className="text-sm font-semibold leading-tight text-white">
                    {user?.name ?? "Memuat..."}
                  </p>
                  <p className="text-xs text-white/60">{user ? roleLabel[user.role] : ""}</p>
                </div>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className={`hidden h-3.5 w-3.5 shrink-0 text-white/60 transition-transform sm:block ${
                    isProfileOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {isProfileOpen && (
                <div
                  role="menu"
                  aria-label="Menu profil"
                  className="absolute right-0 top-[calc(100%+8px)] w-60 overflow-hidden border border-border border-t-2 border-t-ink bg-surface text-ink shadow-[var(--shadow-card-lg)]"
                >
                  <div className="border-b border-border px-4 py-3">
                    <p className="text-sm font-semibold text-ink-soft">{user?.name}</p>
                    <p className="mt-0.5 break-all text-xs text-muted">
                      {user ? roleLabel[user.role] : ""}, {user?.email}
                    </p>
                  </div>

                  <div className="py-1.5">
                    {accountMenuItems.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileOpen(false);
                          router.push(item.path);
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-ink-soft transition hover:bg-paper"
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="border-t border-border py-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-danger transition hover:bg-danger/8 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      >
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <path d="M16 17l5-5-5-5" />
                        <path d="M21 12H9" />
                      </svg>
                      {isLoggingOut ? "Keluar..." : "Keluar"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Garis status seluruh keluarga: hijau stabil, kuning perlu dicek, merah berdenyut saat darurat. */}
        <div
          role="img"
          aria-label={STRIPE[overall].label}
          title={STRIPE[overall].label}
          className={`h-[3px] w-full ${STRIPE[overall].cls}`}
        />
      </header>

      {/* HP: bar tab di bawah layar */}
      <nav
        aria-label="Navigasi HP"
        className="fixed inset-x-0 bottom-0 z-40 grid border-t border-white/10 bg-sidebar text-white md:hidden"
        style={{
          gridTemplateColumns: `repeat(${mainItems.length + (isAdmin ? 0 : 1) + (moreItems.length > 0 ? 1 : 0)}, minmax(0, 1fr))`,
        }}
      >
        {mainItems.map((item) => {
          const isActive = item.path !== null && pathname === item.path;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => go(item.path)}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-medium ${
                isActive
                  ? "border-t-[3px] border-accent-light pt-[7px] text-white"
                  : "border-t-[3px] border-transparent pt-[7px] text-white/60"
              }`}
            >
              <span className="relative flex h-6 items-center">
                {item.icon}
                {item.path === "/cameras" && mounted && adaKameraLive && (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-safe ring-2 ring-sidebar" />
                )}
              </span>
              <span className="max-w-full truncate">
                {item.label
                  .replace("Dashboard Admin", "Beranda")
                  .replace("Manajemen ", "")
                  .replace("Data Lansia", "Lansia")}
              </span>
            </button>
          );
        })}
        {!isAdmin && (
          <button
            type="button"
            onClick={() => router.push("/notifications")}
            aria-current={notifActive ? "page" : undefined}
            className={`relative flex flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-medium ${
              notifActive
                ? "border-t-[3px] border-accent-light pt-[7px] text-white"
                : "border-t-[3px] border-transparent pt-[7px] text-white/60"
            }`}
          >
            <span className="relative flex h-6 items-center">
              {bellIcon}
              {mounted && unreadCount > 0 && (
                <span className="angka absolute -right-2 -top-1 min-w-4 rounded-sm bg-danger px-1 text-[10px] font-semibold leading-4 text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </span>
            Notifikasi
          </button>
        )}
        {moreItems.length > 0 && (
          <div className="relative flex">
            <button
              type="button"
              onClick={() => setIsMoreOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={isMoreOpen}
              className={`flex w-full flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-medium ${
                moreActive || isMoreOpen
                  ? "border-t-[3px] border-accent-light pt-[7px] text-white"
                  : "border-t-[3px] border-transparent pt-[7px] text-white/60"
              }`}
            >
              <span className="flex h-6 items-center">
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.8" />
                  <circle cx="12" cy="12" r="1.8" />
                  <circle cx="19" cy="12" r="1.8" />
                </svg>
              </span>
              Lainnya
            </button>
            {isMoreOpen && (
              <div
                role="menu"
                aria-label="Menu lainnya"
                className="absolute bottom-full right-1 mb-1 w-48 border border-border border-t-2 border-t-ink bg-surface py-1.5 text-ink shadow-[var(--shadow-card-lg)]"
              >
                {moreItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    onClick={() => go(item.path)}
                    className={`flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm hover:bg-paper ${
                      item.path === pathname ? "font-semibold text-accent-dark" : "text-ink-soft"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>
    </>
  );
}

export default TopNav;
