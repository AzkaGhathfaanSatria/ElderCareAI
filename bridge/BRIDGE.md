# Menyambungkan CCTV biasa ke server di internet (camera bridge)

CCTV di rumah tidak bisa dijangkau langsung dari VPS. Jadi satu komputer **di jaringan yang sama dengan CCTV** menjalankan program kecil (bridge) yang mengirim gambar ke server. Cara termudah: pakai paket dari web.

## Cara cepat (disarankan, tanpa edit file)
1. Login ke web → **Perangkat** → (kalau belum ada) **Pasangkan Perangkat**, tipe Kamera.
2. Buka **Pengaturan stream** pada kamera itu. Isi **IP kamera, username, password CCTV**, tekan **Simpan**.
3. Tekan **Unduh paket bridge** (membuat kunci baru; kunci lama otomatis mati).
4. Di komputer rumah: ekstrak zip → klik dua kali **Mulai.bat**. Pertama kali ia memasang Python dan komponen sendiri (butuh internet).
5. Biarkan jendela terbuka. Di web, kamera menjadi "Terhubung (bridge)" dan Livecam bisa dibuka.

IP/username/password CCTV tidak disimpan di komputer rumah; bridge mengambilnya dari server dan menyesuaikan diri bila diubah di web (± 30 detik). Port dan path stream dicari otomatis.

Server memakai alamat dari env `PUBLIC_API_URL` (compose sudah mengisinya dari `API_DOMAIN`) untuk ditulis ke paket.

## Cara manual (untuk teknisi)
Folder ini berisi `jalankan-bridge.bat` yang mengisi `SERVER`, `KEY`, `SOURCE` secara manual, dan `camera_bridge.py --key ... --source ... --url ...`. Kode keluar 3 = kunci ditolak.

## CCTV yang bisa push RTMP
Tanpa komputer perantara: lihat `DEPLOY.md` bagian 11.
