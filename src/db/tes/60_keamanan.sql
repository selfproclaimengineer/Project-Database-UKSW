-- Duplicate submits, least-privilege roles and row level security.

-- The same form sent twice (same idempotency key) creates one nota only.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, id_permintaan)
VALUES ('NT-UJI-K01', 'CB1', 'PG0003', 'PL0001', true, 'b1f3c6a0-0000-4000-8000-000000000001');
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-K01');
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, id_permintaan)
  VALUES ('NT-UJI-K02', 'CB1', 'PG0003', 'PL0001', true, 'b1f3c6a0-0000-4000-8000-000000000001')
$$, '%id_permintaan%');

-- A cashier at CB1 sees only CB1 notas, cannot rewrite the ledger, prices or PIN hashes.
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true);
SELECT pg_temp.cek((SELECT count(*) FROM transaksi WHERE id_cabang = 'CB2') = 0,
                   'kasir CB1 tidak melihat nota CB2');
SELECT pg_temp.cek((SELECT count(*) FROM transaksi WHERE id_cabang = 'CB1') > 0,
                   'kasir CB1 melihat nota CB1');
SELECT pg_temp.harus_gagal($$ DELETE FROM mutasi_stok $$, '%permission denied%');
SELECT pg_temp.harus_gagal($$ UPDATE artikel SET harga_jual = 1 WHERE id_artikel = 'AR0001' $$, '%permission denied%');
SELECT pg_temp.harus_gagal($$ SELECT pin_hash FROM pegawai $$, '%permission denied%');
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan)
  VALUES ('NT-UJI-K03', 'CB2', 'PG0003', 'PL0001', true)
$$, '%row-level security%');
RESET ROLE;

-- A manager sees every branch.
SET LOCAL ROLE endar_pengelola;
SELECT pg_temp.cek((SELECT count(*) FROM transaksi WHERE id_cabang = 'CB2') > 0,
                   'pengelola melihat nota semua cabang');
RESET ROLE;

-- A cashier cannot approve its own expense or set a customer's opening wash balance.
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true);
SELECT pg_temp.harus_gagal($$
  INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai, disetujui_oleh)
  VALUES ('PE-UK1', '2026-12-01', 'CB1', 10000, 'Sabun', 'PG0003', 'PG0002')
$$, '%permission denied%');
SELECT pg_temp.harus_gagal($$
  INSERT INTO pihak (id_pihak, nama, is_pelanggan) VALUES ('PL-UK1', 'Saldo Palsu', true);
  INSERT INTO pelanggan (id_pihak, saldo_cuci_awal) VALUES ('PL-UK1', 9)
$$, '%permission denied%');
INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai)
VALUES ('PE-UK2', '2026-12-01', 'CB1', 10000, 'Sabun', 'PG0003');
RESET ROLE;
