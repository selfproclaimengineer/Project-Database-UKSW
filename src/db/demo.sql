-- Live demo for the presentation. Run after `npm run db:muat`:
--   psql -h localhost -U postgres -d endar_demo -f db/demo.sql
-- Each step is its own transaction, so a refused step leaves nothing behind.
-- Reload the database with `npm run db:muat` before showing it again.
\set ON_ERROR_STOP 0
\pset footer off
\set VERBOSITY terse
\set QUIET on

\echo '1. Stok VR0001 (DIADORA Equipe Navy White 42) di CB1'
SELECT id_varian, id_cabang, stok FROM v_stok WHERE id_varian = 'VR0001';

\echo '2. Jual 6 pasang padahal stok 5: trigger tolak_stok_minus menolak'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-DEMO-001', 'CB1', 'PG0003', 'PL0001', true, 2700000, 2700000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-DEMO-001');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-DEMO-1', 'NT-DEMO-001', 'VR0001', 6, 450000);
COMMIT;

\echo '3. Jual 2 pasang: diterima, stok turun otomatis lewat catat_jual'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-DEMO-002', 'CB1', 'PG0003', 'PL0001', true, 900000, 900000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-DEMO-002');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-DEMO-2', 'NT-DEMO-002', 'VR0001', 2, 450000);
COMMIT;
SELECT id_varian, id_cabang, stok FROM v_stok WHERE id_varian = 'VR0001';

\echo '4. Mengubah ledger stok: ditolak, koreksi harus berupa baris opname'
UPDATE mutasi_stok SET qty = 10 WHERE id_varian = 'VR0001';

\echo '5. Mutasi restock tanpa baris RESTOCK: ditolak saat COMMIT (subtype disjoint total)'
BEGIN;
INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
VALUES ('VR0001', 'CB1', 10, 'restock', 'PG0002');
COMMIT;

\echo '6. Kasir CB1 hanya melihat nota cabangnya (row level security)'
BEGIN;
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true) AS cabang_kasir;
SELECT id_cabang, count(*) AS jumlah_nota FROM transaksi GROUP BY id_cabang ORDER BY 1;
ROLLBACK;
