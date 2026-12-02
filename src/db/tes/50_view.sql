-- Derived attributes live in views, computed on demand and never stored.

SELECT pg_temp.cek((SELECT harga_akhir FROM v_harga_akhir WHERE id_artikel = 'AR0001') = 450000,
                   'harga_akhir = harga_jual - potongan');

-- Payment status of a nota with total 100000.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-B01', 'CB1', 'PG0003', 'PL0001', true, 100000, 100000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-B01');
SELECT pg_temp.cek((SELECT status_bayar FROM v_status_bayar WHERE id_transaksi = 'NT-UJI-B01') = 'belum_bayar',
                   'tanpa pembayaran = belum_bayar');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-UB1', 'NT-UJI-B01', 'CB1', 50000, 'tunai', 'PG0003');
SELECT pg_temp.cek((SELECT status_bayar FROM v_status_bayar WHERE id_transaksi = 'NT-UJI-B01') = 'dp',
                   'bayar sebagian = dp');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-UB2', 'NT-UJI-B01', 'CB1', 50000, 'qris', 'PG0003');
SELECT pg_temp.cek((SELECT status_bayar FROM v_status_bayar WHERE id_transaksi = 'NT-UJI-B01') = 'lunas',
                   'bayar penuh = lunas');

-- Treatment nota status (BR-404) with two pairs, paid up front.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_treatment, subtotal, total)
VALUES ('NT-UJI-T02', 'CB1', 'PG0003', 'PL0002', true, 60000, 60000);
INSERT INTO nota_treatment (id_transaksi) VALUES ('NT-UJI-T02');
INSERT INTO item_treatment (id_item, id_transaksi, merek) VALUES ('IT-UA', 'NT-UJI-T02', 'NIKE'), ('IT-UB', 'NT-UJI-T02', 'PUMA');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-UT2', 'NT-UJI-T02', 'CB1', 60000, 'tunai', 'PG0003');
UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT-UA';
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT-UA';
SELECT pg_temp.cek((SELECT status_nota FROM v_status_nota_treatment WHERE id_transaksi = 'NT-UJI-T02') = 'proses',
                   'satu selesai, satu diterima = proses');
UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT-UB';
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT-UB';
SELECT pg_temp.cek((SELECT status_nota FROM v_status_nota_treatment WHERE id_transaksi = 'NT-UJI-T02') = 'ready_to_contact',
                   'semua selesai = ready_to_contact');
UPDATE item_treatment SET status = 'diambil' WHERE id_transaksi = 'NT-UJI-T02';
SELECT pg_temp.cek((SELECT status_nota FROM v_status_nota_treatment WHERE id_transaksi = 'NT-UJI-T02') = 'selesai',
                   'semua diambil = selesai');

-- Daily settlement (BR-602) for a fresh date at CB2.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-D01', '2026-12-24 10:00', 'CB2', 'PG0004', 'PL0001', true, 250000, 250000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-D01');
INSERT INTO pembayaran (id_pembayaran, id_transaksi, waktu, id_cabang, nominal, metode, id_pegawai) VALUES
  ('BY-UD1', 'NT-UJI-D01', '2026-12-24 10:00', 'CB2', 200000, 'tunai', 'PG0004'),
  ('BY-UD2', 'NT-UJI-D01', '2026-12-24 10:05', 'CB2', 50000, 'qris', 'PG0004');
INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai, disetujui_oleh) VALUES
  ('PE-UD1', '2026-12-24', 'CB2', 30000, 'Sikat', 'PG0004', 'PG0002'),
  ('PE-UD2', '2026-12-24', 'CB2', 600000, 'Lemari', 'PG0004', 'PG0002');
SELECT pg_temp.cek((SELECT tunai = 200000 AND qris = 50000 AND pengeluaran_laci = 30000 AND kas_seharusnya = 170000
                    FROM v_daily_settlement WHERE tanggal = '2026-12-24' AND id_cabang = 'CB2'),
                   'settlement: kas seharusnya = tunai - pengeluaran di bawah 500000');
