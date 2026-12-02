-- Pre-Order down payment (BR-502, store answer D2) and the daily cash closing
-- procedure (BR-602).

-- A Pre-Order's first payment is exactly half the total (rounded up) or the full total.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-DP1', 'CB1', 'PG0003', 'PL0001', true, 1200000, 1200000);
INSERT INTO nota_penjualan (id_transaksi, is_po) VALUES ('NT-UJI-DP1', true);
INSERT INTO pre_order (id_transaksi) VALUES ('NT-UJI-DP1');

SELECT pg_temp.harus_gagal($$
  INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
  VALUES ('BY-DP0', 'NT-UJI-DP1', 'CB1', 500000, 'tunai', 'PG0003')
$$, '%DP Pre-Order%');

INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-DP1', 'NT-UJI-DP1', 'CB1', 600000, 'tunai', 'PG0003');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-DP2', 'NT-UJI-DP1', 'CB1', 600000, 'qris', 'PG0003');
SELECT pg_temp.cek((SELECT status_bayar FROM v_status_bayar WHERE id_transaksi = 'NT-UJI-DP1') = 'lunas',
                   'DP 50% lalu pelunasan = lunas');

-- An ordinary sale may still be paid in parts.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-DP2', 'CB1', 'PG0003', 'PL0001', true, 100000, 100000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-DP2');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-DP3', 'NT-UJI-DP2', 'CB1', 30000, 'tunai', 'PG0003');
SELECT pg_temp.cek((SELECT status_bayar FROM v_status_bayar WHERE id_transaksi = 'NT-UJI-DP2') = 'dp',
                   'nota biasa boleh dibayar sebagian');

-- Daily cash closing: the procedure takes the expected cash from v_daily_settlement.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-TK1', '2026-12-25 10:00', 'CB1', 'PG0003', 'PL0001', true, 100000, 100000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-TK1');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, waktu, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-TK1', 'NT-UJI-TK1', '2026-12-25 10:00', 'CB1', 100000, 'tunai', 'PG0003');
INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai)
VALUES ('PE-TK1', '2026-12-25', 'CB1', 20000, 'Lem', 'PG0003');

CALL tutup_kas_harian('CB1', '2026-12-25', 75000, 'PG0003');
SELECT pg_temp.cek((SELECT kas_seharusnya = 80000 AND selisih = -5000 FROM tutup_kas
                    WHERE id_cabang = 'CB1' AND tanggal = '2026-12-25'),
                   'tutup kas: seharusnya 100000 - 20000, fisik 75000, selisih -5000');

-- A day without any transaction closes with zero expected cash.
CALL tutup_kas_harian('CB2', '2026-12-26', 0, 'PG0004');
SELECT pg_temp.cek((SELECT kas_seharusnya FROM tutup_kas WHERE id_cabang = 'CB2' AND tanggal = '2026-12-26') = 0,
                   'hari tanpa transaksi: kas seharusnya 0');

-- One closing per branch per day.
SELECT pg_temp.harus_gagal($$ CALL tutup_kas_harian('CB1', '2026-12-25', 80000, 'PG0003') $$,
                           '%tutup_kas_pkey%');

-- SECURITY INVOKER: a cashier at CB1 cannot close another branch.
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true);
SELECT pg_temp.harus_gagal($$ CALL tutup_kas_harian('CB2', '2026-12-27', 0, 'PG0003') $$,
                           '%row-level security%');
RESET ROLE;
