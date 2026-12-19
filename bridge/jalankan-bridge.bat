@echo off
chcp 65001 >nul
title ElderCare AI - Camera Bridge
rem ===== ISI TIGA BARIS INI =====
set "SERVER=https://api.contoh.com"
set "KEY=ecc_ISI_DENGAN_KEY_KAMERA"
set "SOURCE=rtsp://user:password@192.168.1.10:554/stream1"
rem Frame analisis per detik (1 sudah cukup; maksimal 2).
set "FPS=1"
rem ==============================

set "SCRIPT=%~dp0camera_bridge.py"
if not exist "%SCRIPT%" set "SCRIPT=%~dp0..\backend\scripts\camera_bridge.py"
if not exist "%SCRIPT%" (
  echo camera_bridge.py tidak ditemukan. Salin file itu ke folder ini.
  pause
  exit /b 1
)
where py >nul 2>nul && (set "PY=py") || (set "PY=python")

:loop
echo [%date% %time%] Menjalankan bridge ke %SERVER% ...
%PY% "%SCRIPT%" --key "%KEY%" --source "%SOURCE%" --url "%SERVER%" --fps %FPS%
if %errorlevel%==3 (
  echo.
  echo KEY ditolak server. Buat key baru di halaman Perangkat lalu isi ulang file ini.
  pause
  exit /b 3
)
echo Bridge berhenti. Mencoba lagi dalam 10 detik... (tutup jendela ini untuk berhenti)
timeout /t 10 /nobreak >nul
goto loop
