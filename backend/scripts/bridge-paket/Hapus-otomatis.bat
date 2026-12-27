@echo off
chcp 65001 >nul
title ElderCare AI - Batalkan jalan otomatis
schtasks /delete /tn "ElderCare AI Bridge" /f >nul 2>&1
if errorlevel 1 (
  echo Tidak ada tugas otomatis yang terpasang.
) else (
  echo Jalan otomatis dibatalkan. Penghubung tidak lagi mulai sendiri.
  echo Jendela penghubung yang sedang terbuka tidak ikut tertutup; tutup sendiri bila perlu.
)
pause
