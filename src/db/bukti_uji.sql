-- Test scenarios per business rule, shown as psql output for the report
-- (docs/index.md section 4.4). Every scenario runs in its own transaction and ends
-- with ROLLBACK, so the database is unchanged afterwards.
--   npm run db:muat
--   psql -h localhost -U postgres -d endar_demo -f db/bukti_uji.sql
-- The automated version of the same checks is db/tes/ (npm run test:db).
\set ON_ERROR_STOP 0
\set VERBOSITY terse
\set QUIET on
\pset footer off
\set ECHO queries

\echo '=== U01 BR-101, BR-202: satu nomor telepon untuk satu pihak'
BEGIN;
SELECT id_pihak, nama, telepon FROM pihak WHERE telepon = '0812-0000-0101';
INSERT INTO pihak (id_pihak, nama, telepon, is_pelanggan) VALUES ('PL9001', 'Pelanggan Kembar', '0812-0000-0101', true);
ROLLBACK;

\echo '=== U02 BR-102, BR-105: kasir CB1 hanya melihat dan menulis data CB1'
BEGIN;
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true) AS cabang_kasir;
SELECT id_cabang, count(*) AS jumlah_nota FROM transaksi GROUP BY id_cabang;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan) VALUES ('NT-U02', 'CB2', 'PG0003', 'PL0001', true);
ROLLBACK;

\echo '=== U03 BR-102: kasir tidak boleh mengubah harga'
BEGIN;
SET LOCAL ROLE endar_kasir;
UPDATE artikel SET harga_jual = 1000 WHERE id_artikel = 'AR0001';
ROLLBACK;

\echo '=== U04 BR-103: satu absensi per pegawai per hari'
BEGIN;
SELECT id_pegawai, tanggal, jam_masuk, jam_keluar FROM absensi WHERE id_pegawai = 'PG0003';
INSERT INTO absensi (id_absensi, id_pegawai, id_cabang, tanggal, jam_masuk, shift) VALUES ('AB9001', 'PG0003', 'CB1', '2026-11-01', '13:00', 2);
ROLLBACK;

\echo '=== U05 BR-104: transaksi wajib mencatat pegawai yang melayani'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pelanggan, is_penjualan) VALUES ('NT-U05', 'CB1', 'PL0001', true);
ROLLBACK;

\echo '=== U06 BR-301: satu varian per artikel dan ukuran'
BEGIN;
INSERT INTO varian (id_varian, id_artikel, ukuran) VALUES ('VR9001', 'AR0001', '42');
ROLLBACK;

\echo '=== U07 BR-302, BR-303: penjualan mengurangi stok, stok tidak boleh minus'
BEGIN;
SELECT stok FROM v_stok WHERE id_varian = 'VR0001' AND id_cabang = 'CB1';
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total) VALUES ('NT-U07', 'CB1', 'PG0003', 'PL0001', true, 900000, 900000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-U07');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan) VALUES ('DJ-U07a', 'NT-U07', 'VR0001', 2, 450000);
SELECT stok FROM v_stok WHERE id_varian = 'VR0001' AND id_cabang = 'CB1';
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan) VALUES ('DJ-U07b', 'NT-U07', 'VR0001', 4, 450000);
ROLLBACK;

\echo '=== U08 BR-304: restock wajib punya baris RESTOCK (subtype disjoint, total)'
BEGIN;
INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai) VALUES ('VR0001', 'CB1', 10, 'restock', 'PG0002');
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;

\echo '=== U09 BR-305: opname wajib disertai alasan'
BEGIN;
WITH m AS (INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai) VALUES ('VR0004', 'CB1', -1, 'opname', 'PG0002') RETURNING id_mutasi)
INSERT INTO opname (id_mutasi, alasan) SELECT id_mutasi, NULL FROM m;
ROLLBACK;

\echo '=== U10 BR-306, BR-308: transfer antarcabang, ledger tidak boleh diubah'
BEGIN;
WITH m AS (INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai) VALUES ('VR0004', 'CB1', -2, 'transfer', 'PG0003') RETURNING id_mutasi)
INSERT INTO transfer (id_mutasi, id_cabang_lawan) SELECT id_mutasi, 'CB2' FROM m;
WITH m AS (INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai) VALUES ('VR0004', 'CB2', 2, 'transfer', 'PG0004') RETURNING id_mutasi)
INSERT INTO transfer (id_mutasi, id_cabang_lawan) SELECT id_mutasi, 'CB1' FROM m;
SELECT id_cabang, stok FROM v_stok WHERE id_varian = 'VR0004' ORDER BY 1;
UPDATE mutasi_stok SET qty = 100 WHERE id_varian = 'VR0004';
ROLLBACK;

\echo '=== U11 BR-307: barang tukar harus varian yang dibeli'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan) VALUES ('NT-U11', 'CB1', 'PG0003', 'PL0001', true);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-U11');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan, ref_detail) VALUES ('DJ-U11', 'NT-U11', 'VR0001', -1, 450000, 'DJ0003');
ROLLBACK;

\echo '=== U12 BR-401: kategori treatment hanya Main, Flash, Special'
BEGIN;
INSERT INTO jenis_treatment (id_jenis, nama, kategori, harga, durasi_menit) VALUES ('JT9001', 'Cuci Kilat', 'Express', 20000, 60);
ROLLBACK;

\echo '=== U13 BR-402: satu pasang boleh beberapa treatment, tetapi tiap jenis sekali'
BEGIN;
INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT-U13a', 'IT0001', 'JT0003', 50000);
SELECT i.id_item, j.nama, d.harga FROM detail_treatment d JOIN item_treatment i USING (id_item) JOIN jenis_treatment j USING (id_jenis) WHERE i.id_item = 'IT0001';
INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT-U13b', 'IT0001', 'JT0003', 50000);
ROLLBACK;

\echo '=== U14 BR-403: status maju satu langkah'
BEGIN;
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT0001';
ROLLBACK;

\echo '=== U15 BR-403: barang belum boleh diambil jika nota belum lunas'
BEGIN;
UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT0001';
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT0001';
UPDATE item_treatment SET status = 'diambil' WHERE id_item = 'IT0001';
ROLLBACK;

\echo '=== U16 BR-404: semua item selesai, nota menjadi ready_to_contact'
BEGIN;
SELECT * FROM v_status_nota_treatment WHERE id_transaksi = 'NT-20261101-002';
UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT0001';
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT0001';
SELECT * FROM v_status_nota_treatment WHERE id_transaksi = 'NT-20261101-002';
ROLLBACK;

\echo '=== U17 BR-501: metode bayar di luar daftar ditolak'
BEGIN;
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai) VALUES ('BY9001', 'NT-20261101-002', 'CB1', 40000, 'kartu_kredit', 'PG0003');
ROLLBACK;

\echo '=== U18 BR-502: DP Pre-Order harus 50 persen'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total) VALUES ('NT-U18', 'CB1', 'PG0003', 'PL0001', true, 1200000, 1200000);
INSERT INTO nota_penjualan (id_transaksi, is_po) VALUES ('NT-U18', true);
INSERT INTO pre_order (id_transaksi) VALUES ('NT-U18');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai) VALUES ('BY-U18', 'NT-U18', 'CB1', 500000, 'tunai', 'PG0003');
ROLLBACK;

\echo '=== U19 BR-502: barang Pre-Order hanya diserahkan jika lunas'
BEGIN;
SELECT * FROM v_status_bayar WHERE id_transaksi = 'NT-20261102-001';
UPDATE pre_order SET waktu_serah = now() WHERE id_transaksi = 'NT-20261102-001';
ROLLBACK;

\echo '=== U20 BR-502: setelah pelunasan, serah PO mengurangi stok'
BEGIN;
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai) VALUES ('BY-U20', 'NT-20261102-001', 'CB2', 600000, 'qris', 'PG0004');
UPDATE pre_order SET waktu_serah = now() WHERE id_transaksi = 'NT-20261102-001';
SELECT id_varian, id_cabang, stok FROM v_stok WHERE id_varian = 'VR0003';
ROLLBACK;

\echo '=== U21 BR-503: potongan tidak boleh melebihi harga jual'
BEGIN;
UPDATE artikel SET potongan = 600000 WHERE id_artikel = 'AR0001';
ROLLBACK;

\echo '=== U22 BR-601: kasir tidak bisa menyetujui pengeluarannya sendiri'
BEGIN;
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true) AS cabang_kasir;
INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai, disetujui_oleh) VALUES ('PE-U22', '2026-11-03', 'CB1', 10000, 'Sabun', 'PG0003', 'PG0002');
ROLLBACK;

\echo '=== U23 BR-602: prosedur tutup kas harian, sekali per cabang per hari'
BEGIN;
SELECT * FROM v_daily_settlement WHERE id_cabang = 'CB1' AND tanggal = '2026-11-02';
CALL tutup_kas_harian('CB1', '2026-11-02', 5000, 'PG0003');
SELECT * FROM tutup_kas WHERE tanggal = '2026-11-02';
CALL tutup_kas_harian('CB1', '2026-11-02', 0, 'PG0003');
ROLLBACK;

\echo '=== U24 Integritas: formulir yang terkirim dua kali hanya tersimpan sekali'
BEGIN;
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, id_permintaan) VALUES ('NT-U24a', 'CB1', 'PG0003', 'PL0001', true, 'b1f3c6a0-0000-4000-8000-000000000024');
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, id_permintaan) VALUES ('NT-U24b', 'CB1', 'PG0003', 'PL0001', true, 'b1f3c6a0-0000-4000-8000-000000000024');
ROLLBACK;
