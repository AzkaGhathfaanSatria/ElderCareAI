#!/usr/bin/env python3
"""
Penghubung kamera -> ElderCare AI (POST /ingest/camera).

Mengambil gambar dari kamera sungguhan, mengecilkannya, lalu mengirim satu frame per request
dengan device key kamera. Frame TIDAK pernah ditulis ke disk oleh program ini.

Pasang:   pip install opencv-python requests
Contoh:
  webcam laptop      python camera_bridge.py --key ecc_xxx --source 0
  kamera IP (RTSP)   python camera_bridge.py --key ecc_xxx --source rtsp://user:pass@192.168.1.10:554/stream1
  HP (app IP Webcam) python camera_bridge.py --key ecc_xxx --source http://192.168.1.20:8080/video
  uji dari file      python camera_bridge.py --key ecc_xxx --source rekaman.mp4 --count 20

Opsi: --url (default http://localhost:4000)  --fps (default 1)  --width (default 640, 0 = asli)
      --quality JPEG 1-100 (default 80)  --count berhenti setelah N frame (default 0 = terus)  --preview tampilkan jendela
Key juga bisa lewat variabel lingkungan DEVICE_KEY.

Mode yang dikelola server (dipakai halaman Perangkat, tidak perlu dijalankan manual):
  CAMERA_SOURCE = alamat RTSP (lewat environment, bukan argumen, agar password tidak terlihat di daftar proses)
  CAMERA_ID + INTERNAL_TOKEN = pengganti --key
  --probe : coba buka stream & ambil satu gambar, cetak PROBE_OK / PROBE_FAIL, lalu keluar (kode 0 / 1)
Kode keluar 3 = server menolak kredensial (tidak perlu dicoba ulang).

Mode paket (dari tombol "Unduh paket bridge" di web): python camera_bridge.py --config bridge.ini
  bridge.ini hanya berisi server + key. IP/username/password CCTV diambil dari server (diisi di web),
  port/path dicari otomatis. Kode keluar 4 = pengaturan di web berubah (jalankan ulang).
"""
import argparse
import configparser
import json
import os
import re
import socket
import sys
import threading
import time

try:
    import cv2
    import requests
except ImportError:
    sys.exit("Pasang dulu: pip install opencv-python requests")


def parse_args():
    p = argparse.ArgumentParser(description="Kirim frame kamera ke ElderCare AI")
    p.add_argument("--key", default=os.environ.get("DEVICE_KEY"), help="device key kamera (ecc_...)")
    p.add_argument("--source", default=os.environ.get("CAMERA_SOURCE", "0"), help="indeks webcam, URL RTSP/HTTP, atau path file video")
    p.add_argument("--url", default="http://localhost:4000")
    p.add_argument("--fps", type=float, default=1.0, help="frame per detik yang dikirim (1-2 disarankan)")
    p.add_argument("--width", type=int, default=640)
    p.add_argument("--quality", type=int, default=80)
    p.add_argument("--count", type=int, default=0)
    p.add_argument("--preview", action="store_true")
    p.add_argument("--probe", action="store_true", help="hanya uji buka stream lalu keluar")
    p.add_argument("--config", help="berkas bridge.ini (server + key); sumber kamera diambil dari server")
    a = p.parse_args()
    a.from_server = False
    if a.config:
        cp = configparser.ConfigParser()
        if not cp.read(a.config, encoding="utf-8-sig") or not cp.has_option("bridge", "key"):
            p.error(f"{a.config} tidak ditemukan atau isinya tidak lengkap (butuh server dan key)")
        a.url = cp.get("bridge", "server", fallback=a.url).strip()
        a.key = cp.get("bridge", "key").strip()
        a.from_server = True
    a.internal = bool(os.environ.get("INTERNAL_TOKEN") and os.environ.get("CAMERA_ID"))
    if not a.key and not a.internal and not a.probe:
        p.error("--key wajib (didapat saat mendaftarkan kamera)")
    if a.fps <= 0:
        p.error("--fps harus > 0")
    return a


os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")


def open_capture(source):
    if source.isdigit():
        idx = int(source)
        return cv2.VideoCapture(idx, cv2.CAP_DSHOW) if os.name == "nt" else cv2.VideoCapture(idx)
    return cv2.VideoCapture(source)


def open_capture_timed(source, ms=5000):
    """Buka stream dengan batas waktu (untuk uji/deteksi), agar port yang tidak membalas tidak membuat macet."""
    try:
        return cv2.VideoCapture(source, cv2.CAP_FFMPEG, [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, ms, cv2.CAP_PROP_READ_TIMEOUT_MSEC, ms])
    except Exception:
        return open_capture(source)


class LatestFrame:
    """Baca kamera terus-menerus di thread, simpan hanya frame terbaru (buang antrean usang pada RTSP)."""

    def __init__(self, source):
        self.source, self.cap = source, open_capture(source)
        self.frame, self.preview_frame, self.lock, self.stop = None, None, threading.Lock(), False
        self.last_ok = time.time()
        threading.Thread(target=self._run, daemon=True).start()

    def _run(self):
        while not self.stop:
            if not self.cap.isOpened():
                self._reopen()
                continue
            ok, frame = self.cap.read()
            if ok:
                with self.lock:
                    self.frame = frame
                    self.preview_frame = frame
                self.last_ok = time.time()
            else:
                time.sleep(0.2)
                if time.time() - self.last_ok > 10:  # kamera putus > 10 detik: sambungkan ulang
                    self._reopen()

    def _reopen(self):
        print("! Kamera terputus, mencoba menyambung ulang...", flush=True)
        self.cap.release()
        time.sleep(3)
        self.cap = open_capture(self.source)
        self.last_ok = time.time()

    def get(self):
        with self.lock:
            f, self.frame = self.frame, None
        return f

    def get_preview(self):
        with self.lock:
            f, self.preview_frame = self.preview_frame, None
        return f


class FilePreview:
    """Sumber file: putar file pada kecepatan aslinya hanya untuk jalur video Livecam (demo/uji).
    Analisis AI tetap membaca file sendiri; keduanya berjalan seiring waktu nyata."""

    def __init__(self, path):
        self.path, self.lock, self.preview_frame, self.stop = path, threading.Lock(), None, False
        threading.Thread(target=self._run, daemon=True).start()

    def _run(self):
        cap = cv2.VideoCapture(self.path)
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        t0, n = time.time(), 0
        while not self.stop:
            ok, frame = cap.read()
            if not ok:
                break
            with self.lock:
                self.preview_frame = frame
            n += 1
            delay = t0 + n / fps - time.time()
            if delay > 0:
                time.sleep(delay)
        cap.release()

    def get_preview(self):
        with self.lock:
            f, self.preview_frame = self.preview_frame, None
        return f


def encode(frame, width, quality):
    h, w = frame.shape[:2]
    if width and w > width:
        frame = cv2.resize(frame, (width, int(h * width / w)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return buf.tobytes() if ok else None


def probe(source):
    """Buka stream & tunggu satu gambar. Tidak mengirim apa pun ke server.
    Jika CAMERA_CANDIDATES (JSON list URL) diisi, tiap kandidat dicoba berurutan (deteksi otomatis port/path)."""
    raw = os.environ.get("CAMERA_CANDIDATES")
    cands = json.loads(raw) if raw else [source]
    wait = 8 if len(cands) > 1 else 20
    open_ms = int(os.environ.get("CAMERA_OPEN_MS", "12000"))
    hung = 0
    for i, url in enumerate(cands):
        t0 = time.time()
        cap = open_capture_timed(url, open_ms)
        took = (time.time() - t0) * 1000
        if cap.isOpened():
            end = time.time() + wait
            while time.time() < end:
                ok, frame = cap.read()
                if ok and frame is not None:
                    h, w = frame.shape[:2]
                    print(f"PROBE_OK {i} {w}x{h}", flush=True)
                    cap.release()
                    sys.exit(0)
                time.sleep(0.3)
        cap.release()
        # Percobaan yang habis waktu (bukan ditolak cepat) berarti port tidak membalas RTSP; jangan buang waktu.
        hung = hung + 1 if (not cap.isOpened() and took >= open_ms * 0.9) else 0
        if len(cands) > 1 and hung >= 4:
            print("PROBE_FAIL Port terbuka tetapi tidak membalas sebagai kamera RTSP.", flush=True)
            sys.exit(1)
    print("PROBE_FAIL Tidak ada alamat stream yang cocok atau tidak ada gambar yang diterima.", flush=True)
    sys.exit(1)


COMMON_PATHS = [
    "/Streaming/Channels/101", "/cam/realmonitor?channel=1&subtype=0", "/stream1", "/h264Preview_01_main",
    "/stream", "/live/ch00_0", "/11", "/1", "/Streaming/Channels/1", "/Streaming/Channels/102", "/live",
    "/onvif1", "/axis-media/media.amp", "/videoMain", "/ch0_0.h264", "",
]


def build_rtsp(c, port, path):
    from urllib.parse import quote
    auth = ""
    if c.get("user"):
        auth = quote(c["user"], safe="") + (":" + quote(c["pass"], safe="") if c.get("pass") else "") + "@"
    p = (path if path.startswith("/") else "/" + path) if path else ""
    return f"rtsp://{auth}{c['host']}:{port}{p}"


def tcp_open(host, port, timeout=2.0):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def rtsp_status(host, port, path, timeout=3.0):
    """Kirim satu permintaan DESCRIBE mentah dan kembalikan kode jawaban kamera (mis. 200, 401, 404),
    atau None bila tidak ada jawaban RTSP. Hanya untuk diagnosis, tidak membuka video."""
    p = (path if path.startswith("/") else "/" + path) if path else ""
    req = (f"DESCRIBE rtsp://{host}:{port}{p} RTSP/1.0\r\nCSeq: 1\r\n"
           "Accept: application/sdp\r\nUser-Agent: ElderCareBridge\r\n\r\n").encode()
    try:
        with socket.create_connection((host, port), timeout=timeout) as sk:
            sk.settimeout(timeout)
            sk.sendall(req)
            line = sk.recv(256).split(b"\r\n", 1)[0].decode("latin-1", "replace")
    except OSError:
        return None
    parts = line.split()
    if len(parts) >= 2 and parts[0].startswith("RTSP/") and parts[1].isdigit():
        return int(parts[1])
    return None


def jelaskan_kegagalan(host, hasil, ada_login):
    """Ringkasan bahasa awam dari jawaban kamera tiap percobaan: hasil = {(port, path): kode}."""
    kode = [k for k in hasil.values()]
    if not kode or all(k is None for k in kode):
        return ("Port terbuka, tetapi kamera tidak menjawab sebagai RTSP. Kemungkinan itu bukan port video. "
                "Cek di aplikasi/halaman kamera port RTSP-nya, lalu isi di Pengaturan lanjutan di web.")
    hitung = {}
    for k in kode:
        hitung[k] = hitung.get(k, 0) + 1
    ringkas = ", ".join(f"{'tanpa jawaban' if k is None else k}: {n}x" for k, n in sorted(hitung.items(), key=lambda x: str(x[0])))
    if any(k == 401 for k in kode):
        return (f"Kamera menjawab tetapi menolak login ({ringkas}). Periksa username dan password CCTV di web. "
                "Beberapa kamera memakai akun khusus RTSP, bukan akun aplikasi.")
    if all(k == 404 for k in kode if k is not None):
        return (f"Kamera aktif tetapi tidak mengenali satu pun alamat umum ({ringkas}). Cari alamat RTSP "
                "kamera ini (lihat buku manual, atau cari 'RTSP <merek kamera>'), lalu tempel di kolom "
                "'URL RTSP lengkap' di Pengaturan lanjutan pada web.")
    if any(k in (406, 454, 400, 461) for k in kode):
        return (f"Kamera menolak permintaan ({ringkas}). Biasanya alamat/jalur stream-nya salah atau RTSP belum "
                "diaktifkan di kamera. Aktifkan RTSP di pengaturan kamera, atau tempel alamat RTSP lengkap "
                "dari manual kamera di Pengaturan lanjutan pada web.")
    return (f"Kamera menjawab dengan kode tak terduga ({ringkas}). Salin pesan ini saat meminta bantuan.")


def resolve_source(c):
    """Ubah pengaturan dari server menjadi URL RTSP yang benar. Port/path kosong dicari otomatis
    (hasilnya diingat di bridge-cache.json agar mulai berikutnya cepat)."""
    host = c["host"]
    if "://" in host:  # sudah URL lengkap (mis. http://.../video)
        return host
    cache_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge-cache.json")
    cache = {}
    try:
        with open(cache_file, encoding="utf-8") as f:
            cache = json.load(f)
    except (OSError, ValueError):
        pass
    ports = [c["port"]] if c.get("port") else [554, 8554]
    if c.get("port") and c.get("path") is not None:
        return build_rtsp(c, c["port"], c["path"])
    hit = cache.get(host)
    if hit and (not c.get("port") or hit.get("port") == c["port"]):
        return build_rtsp(c, hit["port"], c.get("path") or hit.get("path", ""))
    while True:
        open_ports = [p for p in ports if tcp_open(host, p)]
        if not open_ports:
            print(f"! Kamera tidak terjangkau di {host} (port {'/'.join(map(str, ports))} tertutup). "
                  "Periksa IP di web dan pastikan komputer ini satu jaringan dengan kamera. Mencoba lagi...", flush=True)
            time.sleep(15)
            continue
        paths = [c["path"]] if c.get("path") else COMMON_PATHS
        print(f"Mencari alamat stream kamera otomatis di {host} (bisa sampai 1-2 menit)...", flush=True)
        hasil = {}
        for port in open_ports:
            for path in paths:
                url = build_rtsp(c, port, path)
                hasil[(port, path)] = rtsp_status(host, port, path)
                cap = open_capture_timed(url, 8000)
                ok = False
                if cap.isOpened():
                    end = time.time() + 6
                    while time.time() < end:
                        r, fr = cap.read()
                        if r and fr is not None:
                            ok = True
                            break
                        time.sleep(0.3)
                cap.release()
                if ok:
                    try:
                        cache[host] = {"port": port, "path": path}
                        with open(cache_file, "w", encoding="utf-8") as f:
                            json.dump(cache, f)
                    except OSError:
                        pass
                    print(f"Stream ditemukan (port {port}{', ' + path if path else ''}).", flush=True)
                    return url
        print("! Kamera terjangkau tetapi stream tidak bisa dibuka.", flush=True)
        print("  " + jelaskan_kegagalan(host, hasil, bool(c.get("user"))), flush=True)
        print(f"  (Jawaban kamera per percobaan: {len(hasil)} alamat dicoba di port {'/'.join(map(str, open_ports))}.) "
              "Mencoba lagi dalam 20 detik...", flush=True)
        time.sleep(20)


def fetch_config(a, once=False):
    """Ambil pengaturan kamera dari server. Menunggu sampai IP kamera diisi di web."""
    url = a.url.rstrip("/") + "/ingest/camera/config"
    shown = False
    while True:
        try:
            r = requests.get(url, headers={"X-Device-Key": a.key}, timeout=15)
        except requests.RequestException as e:
            if once:
                return None
            print(f"! Server belum terjangkau ({type(e).__name__}); mencoba lagi...", flush=True)
            time.sleep(10)
            continue
        if r.status_code == 401:
            print("Kunci kamera ditolak (401). Unduh paket baru dari halaman Perangkat di web.", flush=True)
            if once:
                os._exit(3)
            sys.exit(3)
        if r.status_code == 200:
            return r.json()
        if once:
            return None
        if not shown or r.status_code != 409:
            try:
                msg = r.json().get("message", "")
            except ValueError:
                msg = f"server membalas {r.status_code}"
            print(f"... {msg}", flush=True)
            shown = True
        time.sleep(15)


def watch_config(a, current):
    """Bila pengaturan kamera di web berubah, keluar (kode 4) supaya Mulai.bat menjalankan ulang dengan pengaturan baru."""
    sig = lambda c: (c["host"], c.get("port"), c.get("user"), c.get("pass"), c.get("path"), c.get("fps"))
    base = sig(current)
    while True:
        time.sleep(30)
        c = fetch_config(a, once=True)
        if c is not None and sig(c) != base:
            print("Pengaturan kamera di web berubah; memuat ulang...", flush=True)
            os._exit(4)


def main():
    a = parse_args()
    if a.from_server:
        cfg = fetch_config(a)
        a.source = resolve_source(cfg)
        a.fps = float(cfg.get("fps") or 1.0)
        threading.Thread(target=watch_config, args=(a, cfg), daemon=True).start()
    if a.probe:
        probe(a.source)
    endpoint = a.url.rstrip("/") + "/ingest/camera"
    if a.internal:
        headers = {"Content-Type": "image/jpeg", "X-Internal-Token": os.environ["INTERNAL_TOKEN"], "X-Camera-Id": os.environ["CAMERA_ID"]}
    else:
        headers = {"Content-Type": "image/jpeg", "X-Device-Key": a.key}
    period = 1.0 / a.fps
    is_file = os.path.isfile(a.source)
    if not is_file and not a.source.isdigit() and "://" not in a.source:
        sys.exit(f"File tidak ditemukan: {a.source}")

    cap = None if not is_file else open_capture(a.source)
    live = None if is_file else LatestFrame(a.source)
    if is_file and not cap.isOpened():
        sys.exit(f"Tidak bisa membuka file: {a.source}")
    video_fps = (cap.get(cv2.CAP_PROP_FPS) or 25) if is_file else 0
    step = max(1, round(video_fps / a.fps)) if is_file else 1

    file_prev = FilePreview(a.source) if is_file and a.count == 0 else None
    prev_src = live if live is not None else file_prev
    preview_stop = threading.Event()
    preview_state = {"active": False}

    def preview_loop():
        base = a.url.rstrip("/")
        sess = requests.Session()
        preview_period = 1.0 / 15.0  # jalur livecam murni ~15 FPS (terpisah dari inferensi AI)
        last_poll = 0.0
        while not preview_stop.is_set() and prev_src is not None:
            now = time.time()
            if not preview_state["active"]:
                if now - last_poll >= 0.8:
                    last_poll = now
                    try:
                        pr = sess.get(f"{base}/ingest/camera/preview-status", headers=headers, timeout=3)
                        if pr.status_code == 200:
                            preview_state["active"] = bool(pr.json().get("previewActive"))
                    except requests.RequestException:
                        pass
                time.sleep(0.15)
                continue

            started_p = time.time()
            pf = prev_src.get_preview()
            if pf is not None:
                pjpg = encode(pf, min(a.width or 640, 640), min(a.quality, 70))
                if pjpg is not None:
                    try:
                        pr = sess.post(f"{base}/ingest/camera/preview", data=pjpg, headers=headers, timeout=3)
                        if pr.status_code == 200:
                            preview_state["active"] = bool(pr.json().get("previewActive"))
                    except requests.RequestException:
                        time.sleep(0.3)
                        continue
            time.sleep(max(0.005, preview_period - (time.time() - started_p)))

    if prev_src is not None and a.count == 0:
        threading.Thread(target=preview_loop, daemon=True).start()

    sent = falls = alerts = errors = 0
    total_latency = 0.0
    shown_source = re.sub(r"//[^@/]+@", "//***@", a.source)  # sembunyikan user:password (di luar f-string agar jalan di Python < 3.12)
    print(f"Mengirim ke {endpoint} setiap {period:.1f} dtk dari '{shown_source}' - Ctrl+C untuk berhenti", flush=True)

    try:
        while a.count == 0 or sent < a.count:
            started = time.time()
            if is_file:
                frame = None
                for _ in range(step):
                    ok, f = cap.read()
                    if not ok:
                        print("File video selesai.")
                        raise KeyboardInterrupt
                    frame = f
            else:
                frame = live.get()
                if frame is None:  # belum ada frame baru
                    time.sleep(0.2)
                    if time.time() - live.last_ok > 15:
                        print("! Belum ada gambar dari kamera. Periksa --source.", flush=True)
                    continue

            jpg = encode(frame, a.width, a.quality)
            if jpg is None:
                continue
            if a.preview:
                h, w = frame.shape[:2]
                shown = cv2.resize(frame, (960, int(h * 960 / w))) if w > 960 else frame
                cv2.imshow("camera_bridge (q = keluar)", shown)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    raise KeyboardInterrupt

            try:
                t0 = time.time()
                r = requests.post(endpoint, data=jpg, headers=headers, timeout=20)
                lat = time.time() - t0
            except requests.RequestException as e:
                errors += 1
                print(f"! Gagal mengirim ({type(e).__name__}); mencoba lagi...", flush=True)
                time.sleep(min(5, period * 2))
                continue

            if r.status_code == 401:
                print("Device key / token ditolak (401). Periksa --key atau buat key baru di aplikasi.", flush=True)
                sys.exit(3)
            if r.status_code != 200:
                errors += 1
                msg = r.json().get("message", "") if r.headers.get("content-type", "").startswith("application/json") else ""
                print(f"! Server membalas {r.status_code} {msg}", flush=True)
                time.sleep(min(5, period * 2))
                continue

            sent += 1
            total_latency += lat
            body = r.json()
            if body.get("previewActive") is not None:
                preview_state["active"] = bool(body.get("previewActive"))
            if body.get("fall"):
                falls += 1
            if body.get("alertRaised"):
                alerts += 1
            kelas = ", ".join(f"{d['kelas']} {d['confidence']}" for d in body.get("deteksi", [])) or "tidak ada orang terdeteksi"
            if body.get("fall"):
                tag = f"JATUH {body.get('fallFrames', '?')}/{body.get('windowFrames', '?')}" + (" bertahan" if body.get("confirmed") else "")
            else:
                tag = "aman"
            print(f"#{sent:<4} {tag:<12} {lat:.2f}s  [{kelas}]{'  >>> ALERT DIKIRIM' if body.get('alertRaised') else ''}", flush=True)
            if lat > period:
                print(f"  (pengiriman {lat:.1f}s lebih lambat dari {period:.1f}s; turunkan --fps atau --width)", flush=True)

            time.sleep(max(0.0, period - (time.time() - started)))
    except KeyboardInterrupt:
        pass
    finally:
        preview_stop.set()
        if live:
            live.stop = True
        if cap:
            cap.release()
        if a.preview:
            cv2.destroyAllWindows()
        avg = total_latency / sent if sent else 0
        print(f"\nSelesai: {sent} frame terkirim, {falls} frame jatuh, {alerts} alert, {errors} error, rata-rata {avg:.2f}s/frame")


if __name__ == "__main__":
    main()
