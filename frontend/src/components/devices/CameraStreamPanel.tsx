"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { type ChangeEvent, useEffect, useState } from "react";
import {
  type CameraStream,
  type CameraStreamInput,
  downloadBridgePackage,
  getCameraStream,
  saveCameraStream,
  startCameraStream,
  stopCameraStream,
  testCameraStream,
} from "../../services/backendApi";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import TextField from "../ui/TextField";
import { parseRtsp } from "./rtsp";

const EMPTY: CameraStreamInput = {
  host: "",
  port: null,
  username: "",
  password: "",
  path: "",
  fps: 1,
};

const STATE_LABEL: Record<
  CameraStream["state"],
  { text: string; variant: "success" | "warning" | "danger" | "neutral" }
> = {
  running: { text: "Streaming", variant: "success" },
  starting: { text: "Menghubungkan...", variant: "warning" },
  error: { text: "Error", variant: "danger" },
  stopped: { text: "Berhenti", variant: "neutral" },
};

/** True bila alamat adalah IP jaringan rumah/kantor (192.168.x, 10.x, 172.16-31.x) atau localhost. */
function isLocalAddress(host: string): boolean {
  const h = host.trim().toLowerCase();
  if (h === "localhost" || h.endsWith(".local")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** True bila halaman ini dibuka dari server yang berada di internet (bukan komputer/jaringan lokal). */
function pageIsRemote(): boolean {
  if (typeof window === "undefined") return false;
  return !isLocalAddress(window.location.hostname);
}

export default function CameraStreamPanel({
  deviceId,
  elderId,
}: {
  deviceId: string;
  elderId?: string | undefined;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CameraStreamInput>(EMPTY);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "test" | "toggle" | "paket">("");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const query = useQuery({
    queryKey: ["camera-stream", deviceId],
    queryFn: () => getCameraStream(deviceId),
    // status selalu diambil sekali agar tombol menampilkan kondisi stream
    // polling berkala hanya saat panel terbuka
    refetchInterval: open ? 2000 : false,
  });
  const stream = query.data;
  const isStreamActive = Boolean(
    stream && (stream.enabled || stream.state === "running" || stream.state === "starting"),
  );
  const liveHref = elderId
    ? `/cameras?lansia=${encodeURIComponent(elderId)}&kamera=${encodeURIComponent(deviceId)}`
    : `/cameras?kamera=${encodeURIComponent(deviceId)}`;

  // isi form dari server sekali (password tidak pernah dikirim balik)
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (stream && !loaded) {
      if (stream.configured)
        setForm({
          host: stream.host,
          port: stream.port,
          username: stream.username,
          password: "",
          path: stream.path,
          fps: stream.fps,
        });
      setLoaded(true);
    }
  }, [stream, loaded]);

  const set = (key: keyof CameraStreamInput) => (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setForm((f) => ({
      ...f,
      [key]: key === "port" ? (v ? Number(v) : null) : key === "fps" ? Number(v) : v,
    }));
  };

  // Ganti IP = alamat lama tidak berlaku lagi, jadi port & path kembali otomatis.
  const changeHost = (e: ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, host: e.target.value, port: null, path: "" }));

  const refresh = (data: CameraStream) =>
    queryClient.setQueryData(["camera-stream", deviceId], data);
  const errText = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan");

  const handlePaste = (value: string) => {
    setPasted(value);
    const parsed = parseRtsp(value);
    if (parsed) {
      setForm((f) => ({ ...f, ...parsed, port: Number(parsed.port) }));
      setNotice({
        ok: true,
        text: "URL dipecah ke kolom di bawah. Password tidak ditampilkan ulang setelah disimpan.",
      });
    }
  };

  const save = async () => {
    setBusy("save");
    setNotice(null);
    try {
      refresh(await saveCameraStream(deviceId, form));
      setForm((f) => ({ ...f, password: "" }));
      setPasted("");
      setNotice({ ok: true, text: "Pengaturan tersimpan." });
    } catch (e) {
      setNotice({ ok: false, text: errText(e) });
    } finally {
      setBusy("");
    }
  };

  const test = async () => {
    setBusy("test");
    setNotice({
      ok: true,
      text: "Menguji koneksi dan mencari alamat stream otomatis (bisa sampai 1 menit)...",
    });
    try {
      const r = await testCameraStream(deviceId, form);
      setNotice({ ok: r.ok, text: r.message });
    } catch (e) {
      setNotice({ ok: false, text: errText(e) });
    } finally {
      setBusy("");
    }
  };

  const toggle = async () => {
    setBusy("toggle");
    setNotice(null);
    try {
      refresh(
        stream?.enabled ? await stopCameraStream(deviceId) : await startCameraStream(deviceId),
      );
    } catch (e) {
      setNotice({ ok: false, text: errText(e) });
    } finally {
      setBusy("");
    }
  };

  const unduhPaket = async () => {
    if (
      !window.confirm(
        "Paket baru berisi kunci kamera BARU. Penghubung lama di komputer rumah (bila ada) akan berhenti dan perlu diganti dengan paket ini. Lanjutkan?",
      )
    )
      return;
    setBusy("paket");
    setNotice(null);
    try {
      const blob = await downloadBridgePackage(deviceId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bridge-${deviceId}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice({
        ok: true,
        text: "Paket terunduh. Ekstrak di komputer yang satu jaringan dengan CCTV, lalu klik dua kali Mulai.bat (lalu Pasang-otomatis.bat agar jalan sendiri).",
      });
    } catch (e) {
      setNotice({ ok: false, text: errText(e) });
    } finally {
      setBusy("");
    }
  };

  const usePush = async () => {
    if (!stream?.push) return;
    setBusy("save");
    setNotice(null);
    try {
      const next = {
        host: stream.push.host,
        port: null,
        username: "",
        password: "",
        path: "",
        fps: form.fps,
      };
      refresh(await saveCameraStream(deviceId, next));
      setForm(next);
      setNotice({
        ok: true,
        text: "Mode push dipilih. Atur CCTV agar mengirim ke alamat di atas, lalu tekan Mulai.",
      });
    } catch (e) {
      setNotice({ ok: false, text: errText(e) });
    } finally {
      setBusy("");
    }
  };

  const st = STATE_LABEL[stream?.state ?? "stopped"];
  /** Server di internet + IP kamera di jaringan rumah: server tidak bisa menjangkau kamera, wajib lewat bridge. */
  const lewatBridge = form.host.trim() !== "" && isLocalAddress(form.host) && pageIsRemote();
  const canSave = form.host.trim().length > 0;

  return (
    <div className="mt-3 w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-md border border-accent/40 bg-accent/5 px-3 py-1 text-left text-xs font-medium text-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        <span className="flex items-center gap-1.5">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M23 7l-7 5 7 5V7z" />
            <rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
          {open ? "Tutup pengaturan stream" : "Pengaturan stream"}
        </span>
        <span className="flex items-center gap-2">
          {stream && <Badge variant={st.variant}>{st.text}</Badge>}
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-4 rounded-xl border border-border p-4">
          {query.isPending ? (
            <p className="text-sm text-muted">Memuat...</p>
          ) : (
            <>
              <div className="space-y-2 rounded-lg border border-border bg-ink/[0.03] px-3 py-3 text-xs text-muted">
                <p className="text-sm font-medium text-ink">
                  Menyambungkan CCTV biasa (lewat komputer di rumah)
                </p>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>
                    Isi <strong>IP kamera, username, dan password CCTV</strong> di bawah, lalu tekan{" "}
                    <strong>Simpan</strong>.
                  </li>
                  <li>
                    Tekan <strong>Unduh paket bridge</strong>, lalu ekstrak di komputer yang satu
                    jaringan dengan CCTV.
                  </li>
                  <li>
                    Klik dua kali <code>Mulai.bat</code> dan biarkan terbuka. Tidak ada yang perlu
                    diedit. Kalau IP diganti di sini, penghubung menyesuaikan sendiri.
                  </li>
                </ol>
                <Button variant="secondary" size="sm" disabled={busy !== ""} onClick={unduhPaket}>
                  {busy === "paket" ? "Menyiapkan..." : "Unduh paket bridge"}
                </Button>
                {lewatBridge ? (
                  <p className="font-medium text-ink">
                    IP kamera ini ada di jaringan rumah, jadi server di internet tidak bisa
                    menjangkaunya langsung. Cukup pakai paket bridge. Tombol Tes koneksi dan Mulai
                    disembunyikan karena tidak akan berhasil. Setelah penghubung jalan, status di
                    bawah berubah jadi &quot;Terhubung&quot;.
                  </p>
                ) : (
                  <p>
                    Tombol <strong>Mulai</strong> dan <strong>Tes koneksi</strong> di bawah hanya
                    untuk server yang berada di jaringan yang sama dengan kamera. Bila server di
                    internet (VPS), cukup pakai paket bridge. Setelah penghubung jalan, kamera
                    otomatis tampil &quot;Terhubung&quot; dan Livecam bisa dibuka.
                  </p>
                )}
              </div>
              {stream?.push && (
                <div className="space-y-2 rounded-lg border border-accent/40 bg-accent/5 px-3 py-3 text-xs text-muted">
                  <p className="text-sm font-medium text-ink">
                    Mode push: kamera mengirim sendiri ke server
                  </p>
                  <p>
                    Untuk CCTV yang punya fitur kirim <strong>RTMP</strong> (publish/push). Tidak
                    perlu komputer perantara dan tidak perlu IP kamera. Di pengaturan CCTV isi:
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>
                      URL RTMP:{" "}
                      <code className="break-all">
                        {stream.push.rtmpUrl ?? "(alamat publik server belum diatur)"}
                      </code>
                    </li>
                    <li>
                      Username: <code>{stream.push.username}</code>
                    </li>
                    <li>
                      Password: <strong>kunci perangkat</strong> kamera ini (<code>ecc_...</code>,
                      muncul saat Pasangkan Perangkat atau Putar ulang kunci)
                    </li>
                  </ul>
                  <p>
                    Catatan: RTMP tidak terenkripsi, jadi kunci perangkat terkirim apa adanya. Putar
                    ulang kunci bila dicurigai bocor.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy !== "" || stream.push.dipakai}
                    onClick={usePush}
                  >
                    {stream.push.dipakai ? "Mode push sedang dipakai" : "Pakai mode push"}
                  </Button>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id={`host-${deviceId}`}
                  label="IP kamera"
                  value={form.host}
                  onChange={changeHost}
                  placeholder="192.168.1.7"
                />
                <TextField
                  id={`fps-${deviceId}`}
                  label="Frame per detik"
                  type="number"
                  min={0.2}
                  max={2}
                  step={0.1}
                  value={form.fps}
                  onChange={set("fps")}
                />
                <TextField
                  id={`user-${deviceId}`}
                  label="Username"
                  value={form.username}
                  onChange={set("username")}
                  autoComplete="off"
                />
                <TextField
                  id={`pass-${deviceId}`}
                  label="Password"
                  type="password"
                  value={form.password}
                  onChange={set("password")}
                  placeholder={stream?.hasPassword ? "Tersimpan, kosongkan jika tidak diubah" : ""}
                  autoComplete="new-password"
                />
              </div>
              <p className="text-xs text-muted">
                {lewatBridge
                  ? "Port dan alamat stream dicari otomatis oleh penghubung (bridge) di komputer rumah."
                  : "Port dan alamat stream dicari otomatis saat Tes koneksi atau Mulai."}
              </p>
              <details className="text-sm">
                <summary className="cursor-pointer text-muted">
                  Pengaturan lanjutan (biasanya tidak perlu diisi)
                </summary>
                <div className="mt-3 space-y-4">
                  <TextField
                    id={`rtsp-${deviceId}`}
                    label="Tempel URL RTSP lengkap"
                    value={pasted}
                    onChange={(e) => handlePaste(e.target.value)}
                    placeholder="rtsp://user:password@192.168.1.7:8554/Streaming/Channels/101"
                    autoComplete="off"
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id={`port-${deviceId}`}
                      label="Port (kosong = otomatis)"
                      type="number"
                      value={form.port ?? ""}
                      onChange={set("port")}
                      placeholder="otomatis"
                    />
                    <TextField
                      id={`path-${deviceId}`}
                      label="Path stream (kosong = otomatis)"
                      value={form.path}
                      onChange={set("path")}
                      placeholder="otomatis"
                    />
                  </div>
                </div>
              </details>
              <div className="flex flex-wrap items-center gap-2">
                {!lewatBridge && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSave || busy !== ""}
                    onClick={test}
                  >
                    {busy === "test" ? "Menguji..." : "Tes koneksi"}
                  </Button>
                )}
                <Button
                  variant="accent"
                  size="sm"
                  disabled={!canSave || busy !== ""}
                  onClick={save}
                >
                  {busy === "save" ? "Menyimpan..." : "Simpan"}
                </Button>
                {!lewatBridge && (
                  <Button
                    variant={stream?.enabled ? "danger" : "primary"}
                    size="sm"
                    disabled={!stream?.configured || busy !== ""}
                    onClick={toggle}
                  >
                    {stream?.enabled ? "Hentikan" : "Mulai"}
                  </Button>
                )}
                <Badge variant={st.variant}>{st.text}</Badge>
                {stream?.lastSeen && (
                  <span className="text-xs text-muted">
                    Frame terakhir: {new Date(stream.lastSeen).toLocaleTimeString("id-ID")}
                  </span>
                )}
              </div>
              {!stream?.configured && !lewatBridge && (
                <p className="text-xs text-muted">Simpan pengaturan dulu sebelum menekan Mulai.</p>
              )}
              {notice && (
                <p className={`text-sm ${notice.ok ? "text-safe" : "text-danger"}`} role="status">
                  {notice.text}
                </p>
              )}
              {isStreamActive && (
                <p className="text-sm">
                  <Link
                    href={liveHref}
                    className="font-medium text-accent-dark underline underline-offset-2"
                  >
                    Lihat livecam di halaman Livecam →
                  </Link>
                </p>
              )}
              {stream && stream.logs.length > 0 && (
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer">Log worker</summary>
                  <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-ink/[0.04] p-2">
                    {stream.logs.join("\n")}
                  </pre>
                </details>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
