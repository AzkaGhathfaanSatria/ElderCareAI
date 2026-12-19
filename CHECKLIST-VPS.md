# Checklist untuk admin VPS (ElderCareAI)

Detail langkah ada di `DEPLOY.md`. Halaman ini ringkasan untuk dicentang.

## A. Sebelum mulai
- [ ] VPS Linux (Ubuntu 22.04/24.04) minimal 2 vCPU, 4 GB RAM, 30 GB disk (disarankan 8 GB RAM bila kamera >2).
- [ ] Dua domain/subdomain sudah dibeli: **WEB_DOMAIN** (web) dan **API_DOMAIN** (server API).
- [ ] DNS record **A** keduanya mengarah ke IP VPS (cek: `nslookup API_DOMAIN`).
- [ ] Port **80 dan 443** terbuka di panel penyedia VPS dan firewall (`ufw allow 22,80,443/tcp`; port **1935/tcp** juga bila memakai mode push CCTV (`ufw allow 1935/tcp`).

## B. Pemasangan
- [ ] Pasang Docker + Compose plugin; tambah swap bila RAM <= 4 GB.
- [ ] `git clone` repo ke server; pastikan `docker-compose.yml`, `Caddyfile`, `.env.example` ada di folder utama.
- [ ] `cp .env.example .env` lalu isi **di server** (jangan kirim lewat chat/email, jangan commit):
  - [ ] `DB_PASSWORD` (huruf+angka), `JWT_SECRET`, `CAMERA_SECRET_KEY` (masing-masing `openssl rand -hex 32`)
  - [ ] `WEB_DOMAIN`, `API_DOMAIN`, `ACME_EMAIL`
- [ ] `docker compose build` (pertama kali 10-20 menit) lalu `docker compose up -d`.
- [ ] Buat admin pertama: `docker compose exec backend npm run create-admin -- email "Password" "Nama"`.

## C. Cek berhasil
- [ ] `https://API_DOMAIN/health` -> `"database":"ok","ai":"ok"`.
- [ ] `https://WEB_DOMAIN` terbuka (gembok HTTPS valid) dan admin bisa login.
- [ ] Daftar akun Keluarga, tambah satu lansia, daftarkan kamera + wearable (halaman Perangkat).
- [ ] Uji kamera dari rumah/laptop dengan video: lihat `bridge/BRIDGE.md`: jalankan `camera_bridge.py --source rekaman.mp4 --url https://API_DOMAIN --key ecc_...` (tanpa `--count`), lalu buka Livecam: harus tampil lencana "Terhubung (bridge)", video, dan kotak AI.
- [ ] Aplikasi mobile: alamat server `https://API_DOMAIN`, pairing ulang jam.

## D. Setelah live
- [ ] Jadwalkan backup harian database (perintah ada di `DEPLOY.md` bagian 8).
- [ ] Catat tempat penyimpanan `.env` (hanya admin yang tahu).
- [ ] Jalankan hanya **satu** salinan backend dan **satu** worker AI (status disimpan di memori).
- [ ] Setelah mengubah `API_DOMAIN`: `docker compose build frontend && docker compose up -d frontend`.

## E. Yang harus diserahkan pengembang ke admin
Alamat repo GitHub, file ini + `DEPLOY.md`, folder `bridge/`, dan (terpisah, lewat jalur aman) akun admin awal. **Bukan** nilai rahasia `.env`: admin membuatnya sendiri.
