@echo off
chcp 65001 >nul
cd /d "%~dp0"
title ElderCare AI - Pasang jalan otomatis
echo ============================================
echo   Jalankan penghubung kamera otomatis saat
echo   komputer ini dinyalakan dan Anda masuk Windows.
echo ============================================
echo.
if not exist "bridge.ini" (
  echo File bridge.ini tidak ada. Jalankan dari folder paket yang sudah diekstrak.
  pause
  exit /b 1
)
schtasks /create /tn "ElderCare AI Bridge" /tr "cmd /c start \"\" /min \"%~dp0Mulai.bat\"" /sc onlogon /f >nul
if errorlevel 1 (
  echo Gagal membuat tugas otomatis. Coba klik kanan file ini lalu pilih "Run as administrator".
  pause
  exit /b 1
)
echo Selesai. Mulai sekarang penghubung kamera akan jalan sendiri
echo (jendelanya tampil kecil di taskbar) setiap kali Anda masuk Windows.
echo.
echo Jangan pindahkan atau hapus folder ini, karena tugas otomatis menunjuk ke sini.
echo Untuk membatalkan, klik dua kali Hapus-otomatis.bat.
echo.
set /p JALAN=Jalankan penghubung sekarang? (Y/N): 
if /i "%JALAN%"=="Y" start "" /min "%~dp0Mulai.bat"
exit /b 0
