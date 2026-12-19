# Menghubungkan kamera di rumah lansia ke VPS (camera bridge)

Server di VPS tidak bisa membuka alamat kamera di jaringan rumah (`192.168.x.x`). Karena itu
di rumah lansia dijalankan **bridge**: program kecil yang membaca kamera dan mengirim gambarnya
ke VPS lewat internet (HTTPS). Analisis AI dan peringatan jatuh tetap diproses di VPS.

Tombol **Pengaturan stream > Mulai** di halaman Perangkat **tidak dipakai** untuk VPS.

## Yang dibutuhkan di rumah

- Satu komputer yang **menyala terus** (PC/laptop/mini PC, Windows atau Linux) dan satu jaringan dengan kamera.
- Python 3.9+ ([python.org](https://www.python.org/downloads/); centang "Add Python to PATH").
- Internet dengan upload yang stabil. Perkiraan: analisis 1 fps sekitar 50-100 KB/detik; saat Livecam
  dibuka di web, video ~15 fps dikirim tambahan (bisa 5-10 Mbps).
- Alamat RTSP kamera. Cara menguji sebelum dipasang: buka alamat itu di VLC (Media > Open Network Stream).

## Langkah

1. **Daftarkan kamera di web** (login Keluarga): Perangkat > Pasangkan Perangkat > Tipe **Kamera**,
   pilih lansia > **Simpan & Pair**. Salin **device key** yang muncul (`ecc_...`). Key hanya
   ditampilkan di sana; kalau hilang, klik **Buat key baru**.
2. **Siapkan komputer rumah:** salin folder `bridge/` ini dan file `backend/scripts/camera_bridge.py`
   ke komputer itu (satu folder). Lalu di terminal/CMD pada folder itu:
   ```
   pip install -r requirements.txt
   ```
3. **Uji dulu** (tanpa menunggu lama; harus muncul baris `#1 ... [kelas]` dan di akhir "Selesai: N frame terkirim ... 0 error"):
   ```
   python camera_bridge.py --key ecc_XXXX --source "rtsp://user:pass@192.168.1.10:554/stream1" --url https://API_DOMAIN --count 10
   ```
4. **Jalankan terus-menerus (Windows):** buka `jalankan-bridge.bat` dengan Notepad, isi
   `SERVER` (alamat API), `KEY`, dan `SOURCE`, simpan, lalu klik dua kali. Bila internet putus atau kamera
   terputus, skrip mencoba lagi sendiri tiap 10 detik. Agar otomatis jalan saat komputer menyala,
   taruh pintasan `jalankan-bridge.bat` di folder Startup (tekan `Win+R`, ketik `shell:startup`).
   Matikan fitur tidur/hibernasi komputer.
5. **Cek di web:** halaman Perangkat menunjukkan kamera **Terhubung**; halaman Livecam menampilkan
   lencana **Terhubung (bridge)** dan video dengan kotak/kerangka AI. Tombol "Mulai stream" tidak perlu ditekan.
   (Fitur ini butuh versi web terbaru: `backend-bridge-vps` + `frontend-bridge-vps`.)

## Opsi lain untuk `--source`

| Sumber | Contoh |
|---|---|
| Webcam laptop | `--source 0` |
| Kamera IP (RTSP) | `--source "rtsp://user:pass@192.168.1.10:554/stream1"` |
| HP (aplikasi IP Webcam) | `--source http://192.168.1.20:8080/video` |
| Rekaman (uji/demo) | `--source rekaman.mp4`. File diputar pada kecepatan aslinya, video-nya tampil di Livecam, lalu bridge berhenti saat file habis. Dengan `--count 20` bridge berhenti otomatis setelah 20 frame analisis, tetapi **video Livecam tidak dikirim** (mode uji cepat). |

Opsi lain: `--fps` (default 1, maksimal 2 disarankan), `--width` (default 640).

## Bila bermasalah

| Gejala | Penyebab / solusi |
|---|---|
| `401` / "key ditolak" | Key salah atau sudah diganti. Buat key baru di web. |
| "Belum ada gambar dari kamera" | Alamat RTSP/user/password salah, atau komputer tidak satu jaringan dengan kamera. Uji di VLC. |
| Tidak bisa terhubung ke server | Salah `--url` (harus `https://API_DOMAIN`, tanpa port), internet putus, atau DNS belum aktif. |
| Kamera "Terputus" di web | Bridge mati atau komputer tidur. Jalankan ulang. |
| Livecam patah-patah | Upload internet rumah kurang. Turunkan `--width` (mis. 480). |

## Keamanan

- Device key = kunci masuk kamera ke sistem. Jangan dibagikan, jangan diunggah ke GitHub.
- Gambar dari rumah dikirim lewat HTTPS. Pastikan alamat server selalu diawali `https://`.
