-- Aktivitas dari jam pintar: langkah, jarak (meter), kalori total (kkal), per interval pengukuran.
ALTER TABLE "tb_data_wearable"
  ADD COLUMN "steps" INTEGER,
  ADD COLUMN "distance_meters" DOUBLE PRECISION,
  ADD COLUMN "calories_kcal" DOUBLE PRECISION;
