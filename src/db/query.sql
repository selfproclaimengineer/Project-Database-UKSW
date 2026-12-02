-- Reporting queries for the monthly recap (BR-603) and net income (BR-604).
-- Run after `npm run db:muat`:
--   psql -h localhost -U postgres -d endar_demo -f db/query.sql
-- Cancelled notas (status 'batal') are left out everywhere.
\pset footer off

\echo 'Q1. Stok per varian per cabang (BR-302)'
SELECT a.merek, a.nama, v.ukuran, s.id_cabang, s.stok
  FROM v_stok s
  JOIN varian v USING (id_varian)
  JOIN artikel a USING (id_artikel)
 ORDER BY a.merek, a.nama, v.ukuran, s.id_cabang;

\echo 'Q2. Penjualan produk per merek per bulan (BR-603 butir 1)'
SELECT to_char(t.waktu, 'YYYY-MM') AS bulan, a.merek,
       sum(d.qty) AS unit, sum(d.qty * d.harga_satuan) AS omzet
  FROM detail_penjualan d
  JOIN transaksi t USING (id_transaksi)
  JOIN varian v USING (id_varian)
  JOIN artikel a USING (id_artikel)
 WHERE t.status = 'aktif'
 GROUP BY 1, 2
 ORDER BY 1, omzet DESC;

\echo 'Q3. Treatment per kategori per bulan (BR-603 butir 2)'
SELECT to_char(t.waktu, 'YYYY-MM') AS bulan, j.kategori,
       count(*) AS jumlah, sum(dt.harga) AS omzet
  FROM detail_treatment dt
  JOIN jenis_treatment j USING (id_jenis)
  JOIN item_treatment i USING (id_item)
  JOIN transaksi t ON t.id_transaksi = i.id_transaksi
 WHERE t.status = 'aktif'
 GROUP BY 1, 2
 ORDER BY 1, 2;

\echo 'Q4. Pengeluaran per cabang per bulan (BR-603 butir 3)'
SELECT to_char(tanggal, 'YYYY-MM') AS bulan, id_cabang,
       count(*) AS jumlah, sum(nominal) AS total,
       count(*) FILTER (WHERE disetujui_oleh IS NULL) AS belum_disetujui
  FROM pengeluaran
 GROUP BY 1, 2
 ORDER BY 1, 2;

\echo 'Q5. Kehadiran pegawai per bulan (BR-603 butir 4)'
SELECT to_char(ab.tanggal, 'YYYY-MM') AS bulan, p.nama, pg.role,
       count(*) AS hari_hadir,
       count(*) FILTER (WHERE ab.jam_keluar IS NULL) AS tanpa_jam_keluar
  FROM absensi ab
  JOIN pegawai pg ON pg.id_pihak = ab.id_pegawai
  JOIN pihak p ON p.id_pihak = ab.id_pegawai
 GROUP BY 1, 2, 3
 ORDER BY 1, 2;

\echo 'Q6. Pendapatan bersih bulanan (BR-604)'
WITH produk AS (
  SELECT to_char(t.waktu, 'YYYY-MM') AS bulan, sum(d.qty * d.harga_satuan) AS omzet
    FROM detail_penjualan d JOIN transaksi t USING (id_transaksi)
   WHERE t.status = 'aktif' GROUP BY 1
), treatment AS (
  SELECT to_char(t.waktu, 'YYYY-MM') AS bulan, sum(dt.harga) AS omzet
    FROM detail_treatment dt
    JOIN item_treatment i USING (id_item)
    JOIN transaksi t ON t.id_transaksi = i.id_transaksi
   WHERE t.status = 'aktif' GROUP BY 1
), keluar AS (
  SELECT to_char(tanggal, 'YYYY-MM') AS bulan, sum(nominal) AS total
    FROM pengeluaran GROUP BY 1
)
SELECT bulan,
       COALESCE(p.omzet, 0) AS omzet_produk,
       COALESCE(t.omzet, 0) AS omzet_treatment,
       COALESCE(k.total, 0) AS pengeluaran,
       COALESCE(p.omzet, 0) + COALESCE(t.omzet, 0) - COALESCE(k.total, 0) AS pendapatan_bersih
  FROM produk p
  FULL JOIN treatment t USING (bulan)
  FULL JOIN keluar k USING (bulan)
 ORDER BY bulan;

\echo 'Q7. Rekap harian per cabang dan metode bayar (BR-602)'
SELECT * FROM v_daily_settlement ORDER BY tanggal, id_cabang;

\echo 'Q8. Status nota treatment dan status bayar (BR-403, BR-404)'
SELECT n.id_transaksi, s.status_nota, b.total, b.dibayar, b.status_bayar
  FROM nota_treatment n
  JOIN v_status_nota_treatment s USING (id_transaksi)
  JOIN v_status_bayar b USING (id_transaksi)
 ORDER BY 1;
