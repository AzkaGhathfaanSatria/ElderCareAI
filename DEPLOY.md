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
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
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

Kamera tidak ditambahkan lewat IP di server, melainkan lewat bridge yang berjalan di rumah dan mengirim gambar ke `https://API_DOMAIN`.
Langkah lengkap, skrip Windows `jalankan-bridge.bat`, dan pemecahan masalah ada di `bridge/BRIDGE.md`.
Ringkasnya: daftarkan kamera di web (Perangkat > Pasangkan Perangkat, tipe Kamera) untuk mendapat device key `ecc_...`, lalu di komputer rumah:

```bash
pip install opencv-python requests
python camera_bridge.py --key ecc_XXXX --source "rtsp://user:pass@IP:554/stream1" --url https://API_DOMAIN
```

Komputer itu harus menyala terus. Bila bridge mati, deteksi jatuh berhenti dan kamera tampil "Terputus".

Daftar centang ringkas untuk admin: `CHECKLIST-VPS.md`.
