# Panduan deploy ElderCareAI ke VPS

Untuk pengelola server. Semua layanan berjalan lewat Docker Compose. Hanya port **80 dan 443** (Caddy) yang terbuka ke luar.

## 1. Kebutuhan

| | Minimum | Disarankan |
|---|---|---|
| RAM | 4 GB (aktifkan swap 2-4 GB) | 8 GB |
| CPU | 2 vCPU | 4 vCPU |
| Disk | 30 GB | 40-60 GB |
| OS | Ubuntu 22.04 / 24.04 | |

Tanpa GPU. Layanan AI (PyTorch + 2 model YOLO) berat di RAM dan build pertama memakan waktu 10-20 menit.
Domain: dua subdomain, **record A** keduanya ke IP VPS, misalnya `eldercare.contoh.com` (web) dan `api.eldercare.contoh.com` (API).

## 2. Persiapan server (sekali)

```bash
# Docker + Compose
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER      # lalu login ulang

# Firewall: hanya SSH, HTTP, HTTPS
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp && sudo ufw allow 1935/tcp   # 1935 hanya bila memakai mode push CCTV
sudo ufw enable

# Swap 4 GB (bila RAM <= 4 GB)
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Pasang

```bash
git clone https://github.com/AzkaGhathfaanSatria/ElderCareAI.git
cd ElderCareAI
cp .env.example .env
nano .env                      # isi semua nilai (lihat bagian 4)
docker compose build
docker compose up -d
docker compose ps              # semua "running"; backend jadi "healthy" setelah +- 1-2 menit
```

Migrasi database berjalan otomatis setiap backend start.

## 4. Mengisi `.env`

| Variabel | Isi |
|---|---|
| `WEB_DOMAIN`, `API_DOMAIN` | domain web dan domain API (tanpa `https://`) |
| `ACME_EMAIL` | email untuk sertifikat HTTPS |
| `DB_PASSWORD` | huruf dan angka saja, acak (`openssl rand -hex 16`) |
| `JWT_SECRET` | acak, min 32 karakter (`openssl rand -hex 32`) |
| `CAMERA_SECRET_KEY` | acak, berbeda dari JWT_SECRET. **Jangan diganti setelah ada kamera terdaftar** (sandi kamera di DB tidak bisa dibaca lagi) |
| `RANGKA_MODEL` | `yolov8s-pose.pt` (bawaan) atau `yolov8n-pose.pt` bila CPU lemah |
| `SMTP_*`, `MAIL_FROM` | opsional, untuk email reset password |
| `FCM_SERVICE_ACCOUNT_JSON` | opsional, kunci Firebase agar push notification ke HP aktif (JSON satu baris, lihat `.env.example`). Jangan commit |

Simpan `.env` dan catat rahasianya di tempat aman. File ini tidak boleh masuk Git (sudah ada di `.gitignore`).

## 5. Akun admin pertama

Pendaftaran admin lewat web sengaja dimatikan. Buat dari server:

```bash
docker compose exec backend npm run create-admin -- email@contoh.com "PasswordMin8Karakter" "Nama Admin"
```

## 6. Cek berhasil

1. `https://API_DOMAIN/health` menjawab `"success":true,"database":"ok","ai":"ok"`.
2. `https://WEB_DOMAIN` terbuka dan bisa login.
3. `docker compose logs backend --tail 50` tanpa peringatan `JWT_SECRET kurang dari 32 karakter` atau `CORS_ORIGINS belum diisi`.

## 7. Hal yang sering salah

- **Web tidak bisa login / memanggil `localhost:4000`.** `NEXT_PUBLIC_BACKEND_URL` ditanam saat build. Setelah mengubah `API_DOMAIN`: `docker compose build frontend && docker compose up -d frontend`.
- **Kamera / YOLO tidak jalan (503).** `ai-service` harus dibangun dengan `INSTALL_POSE=true` (sudah diatur di compose ini). Jangan membangun dari Dockerfile-nya sendiri tanpa argumen itu.
- **RAM habis.** `ai-service` sengaja 1 worker. Jangan menaikkan jumlah worker atau menjalankan 2 salinan backend: beberapa status (frame kamera terakhir, penghitung jatuh) disimpan di memori satu proses.
- **Sertifikat HTTPS gagal.** DNS kedua domain belum mengarah ke VPS, atau port 80/443 terblokir. Lihat `docker compose logs caddy`.
- **Kamera di rumah tidak terjangkau.** Backend di VPS tidak bisa membuka alamat RTSP lokal (`192.168.x.x`), dan tombol "Pengaturan stream > Mulai" tidak dipakai di VPS. Jalankan **camera bridge** di komputer rumah: lihat `bridge/BRIDGE.md` (bagian 10).

## 8. Operasional

**Backup database** (jadwalkan harian lewat cron):

```bash
docker compose exec -T db pg_dump -U eldercare eldercare | gzip > /backup/eldercare-$(date +%F).sql.gz
```

Restore:

```bash
gunzip -c /backup/eldercare-TANGGAL.sql.gz | docker compose exec -T db psql -U eldercare eldercare
```

**Update versi:**

```bash
git pull
docker compose build
docker compose up -d
```

**Log:** `docker compose logs -f backend` (juga `ai-service`, `caddy`). **Restart:** `docker compose restart backend`.
Semua layanan memakai `restart: unless-stopped`, jadi hidup lagi sendiri setelah VPS reboot.

## 9. Aplikasi mobile

Tidak ada perubahan kode di server. Di aplikasi: layar login > "Alamat server" > isi `https://API_DOMAIN`, lalu pairing ulang jam dari halaman Perangkat (kolom server QR diisi `https://API_DOMAIN`).

## 10. Kamera di rumah lansia (camera bridge)

Server di VPS tidak bisa menjangkau IP CCTV rumah. Pengguna cukup: isi IP/username/password CCTV di web (Perangkat > Pengaturan stream), tekan **Unduh paket bridge**, ekstrak di komputer rumah yang satu jaringan dengan CCTV, klik dua kali `Mulai.bat`. Rinciannya di `bridge/BRIDGE.md`.

Yang perlu diperhatikan admin:
- `PUBLIC_API_URL` di compose harus alamat API publik (sudah diisi dari `API_DOMAIN`); alamat ini ditulis ke paket yang diunduh.
- Endpoint `GET /ingest/camera/config` (header `X-Device-Key`) mengembalikan IP/username/password CCTV kepada pemegang kunci kamera itu; pastikan akses HTTPS (Caddy sudah).
- Komputer rumah harus menyala dan online agar kamera terpantau.

## 11. CCTV yang bisa "push" langsung ke VPS (opsional, tanpa komputer perantara)

Beberapa CCTV/IP camera punya menu **RTMP / Live stream push / Publish**. Kamera semacam itu bisa mengirim gambar sendiri ke VPS, jadi komputer bridge di rumah tidak perlu. Kamera tanpa fitur ini tetap memakai camera bridge (bagian 10).

Yang sudah disiapkan di paket ini: service `mediamtx` (compose), `mediamtx.yml`, dan blokir `/internal/*` di Caddy. Syaratnya:

1. Port **1935/tcp** terbuka di firewall dan panel VPS.
2. DNS `API_DOMAIN` mengarah ke IP VPS (sudah, untuk API).
3. `docker compose up -d --build` ulang (service `mediamtx` ikut menyala).

Cara pakai per kamera (di web):
1. **Perangkat → Pasangkan Perangkat**, tipe Kamera, simpan **kunci perangkat** (`ecc_...`). Hilang? Pakai **Putar ulang kunci**.
2. Buka **Pengaturan stream** kamera itu → kotak "Mode push" → tekan **Pakai mode push**.
3. Di menu CCTV isi: URL `rtmp://API_DOMAIN:1935/cam-<id>` (persis seperti tampil di kotak itu), username `cam`, password = kunci perangkat. Beberapa kamera hanya punya satu kolom URL: pakai `rtmp://API_DOMAIN:1935/cam-<id>?user=cam&pass=<kunci>`.
4. Tekan **Mulai** di web. Livecam dan deteksi jatuh jalan seperti biasa.

Catatan keamanan: RTMP biasa **tidak terenkripsi**, jadi kunci perangkat terkirim apa adanya di internet. Risikonya terbatas (kunci hanya bisa mengirim gambar untuk kamera itu, tidak bisa membaca data), tetapi putar ulang kunci bila dicurigai bocor. Port 8554 (RTSP) tidak dibuka ke luar; hanya backend yang bisa membaca stream.

Tidak memakai fitur ini? Hapus service `mediamtx` dan dua baris `MEDIAMTX_HOST`/`PUSH_PUBLIC_HOST` di compose; kotak "Mode push" otomatis hilang.
