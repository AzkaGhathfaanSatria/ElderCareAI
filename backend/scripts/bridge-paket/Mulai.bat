@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title ElderCare AI - Penghubung Kamera
echo ============================================
echo   ElderCare AI - Penghubung Kamera
echo   Biarkan jendela ini terbuka selama kamera dipantau.
echo ============================================
echo.

rem --- 1. Cari Python (abaikan "python" palsu bawaan Windows Store) ---
set "PY="
py -3 -c "import sys" >nul 2>&1 && set "PY=py -3"
if not defined PY (
  python -c "import sys" >nul 2>&1 && set "PY=python"
)
if not defined PY call :cari_python
if not defined PY (
  echo Python belum terpasang. Mencoba memasang otomatis lewat winget...
  winget install -e --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements
  call :cari_python
)
if not defined PY (
  echo.
  echo Python belum bisa dipasang otomatis.
  echo Pasang manual dari https://www.python.org/downloads/ ^(centang "Add Python to PATH"^),
  echo lalu klik dua kali Mulai.bat lagi.
  pause
  exit /b 1
)

rem --- 2. Pasang komponen sekali saja ---
if not exist ".siap" (
  echo Memasang komponen yang dibutuhkan ^(sekali saja, butuh internet^)...
  %PY% -m pip install --disable-pip-version-check -r requirements.txt
  if errorlevel 1 (
    echo.
    echo Gagal memasang komponen. Periksa koneksi internet, lalu klik Mulai.bat lagi.
    pause
    exit /b 1
  )
  echo ok> .siap
)

rem --- 3. Jalankan; bila putus, sambungkan lagi otomatis ---
:jalan
%PY% camera_bridge.py --config bridge.ini
set "RC=!errorlevel!"
if "!RC!"=="3" (
  echo.
  echo Kunci kamera ditolak server. Unduh paket baru dari halaman Perangkat di web.
  pause
  exit /b 3
)
echo.
echo Terputus ^(kode !RC!^). Menyambung lagi dalam 10 detik...
timeout /t 10 /nobreak >nul
goto jalan

:cari_python
for %%P in ("%LOCALAPPDATA%\Programs\Python\Python312\python.exe" "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" "%ProgramFiles%\Python312\python.exe" "%ProgramFiles%\Python311\python.exe") do (
  if exist %%P if not defined PY set "PY=%%~P"
)
if defined PY set "PY="!PY!""
exit /b 0
