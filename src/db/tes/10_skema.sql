-- Declarative constraints: CHECK, UNIQUE, composite PK, generated column.

-- Discount may not exceed the selling price.
SELECT pg_temp.harus_gagal($$
  INSERT INTO artikel (id_artikel, kategori, merek, nama, harga_jual, potongan)
  VALUES ('AR9001', 'Sepatu', 'UJI', 'Uji Potongan', 500000, 600000)
$$, '%artikel_potongan_cek%');

-- Total completeness of PIHAK: at least one role flag.
SELECT pg_temp.harus_gagal($$
  INSERT INTO pihak (id_pihak, nama, telepon, is_pegawai, is_pelanggan, is_pemasok)
  VALUES ('PH9001', 'Tanpa Peran', '0812-0000-9001', false, false, false)
$$, '%pihak_flag_cek%');

-- Total completeness of TRANSAKSI: goods, treatment, or both.
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, is_treatment)
  VALUES ('NT-UJI-001', 'CB1', 'PG0003', 'PL0001', false, false)
$$, '%transaksi_flag_cek%');

-- Brand + name identifies an article (second candidate key).
SELECT pg_temp.harus_gagal($$
  INSERT INTO artikel (id_artikel, kategori, merek, nama, harga_jual)
  VALUES ('AR9002', 'Sepatu', 'DIADORA', 'Equipe Navy White', 100000)
$$, '%unique%');

-- TUTUP_KAS is a weak entity of CABANG: one closing per branch per day.
INSERT INTO tutup_kas (id_cabang, tanggal, kas_seharusnya, kas_fisik, id_pegawai)
VALUES ('CB1', '2026-01-31', 100000, 95000, 'PG0003');
SELECT pg_temp.cek(
  (SELECT selisih FROM tutup_kas WHERE id_cabang = 'CB1' AND tanggal = '2026-01-31') = -5000,
  'selisih = kas_fisik - kas_seharusnya');
SELECT pg_temp.harus_gagal($$
  INSERT INTO tutup_kas (id_cabang, tanggal, kas_seharusnya, kas_fisik, id_pegawai)
  VALUES ('CB1', '2026-01-31', 1, 1, 'PG0003')
$$, '%tutup_kas_pkey%');

-- A sale line needs a non-zero quantity.
SELECT pg_temp.harus_gagal($$
  INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
  VALUES ('DJ9001', 'NT-20261101-001', 'VR0001', 0, 1000)
$$, '%detail_penjualan_qty_cek%');

-- One phone number belongs to one party (duplicate customers); empty phone is allowed.
SELECT pg_temp.harus_gagal($$
  INSERT INTO pihak (id_pihak, nama, telepon, is_pelanggan)
  VALUES ('PL9001', 'Pelanggan Kembar', '0812-0000-0101', true)
$$, '%pihak_telepon_key%');

-- total = subtotal - potongan (a refund in an exchange is a negative potongan).
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, potongan, total)
VALUES ('NT-UJI-005', 'CB1', 'PG0003', 'PL0001', true, 100000, 10000, 90000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-005');
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, potongan, total)
  VALUES ('NT-UJI-006', 'CB1', 'PG0003', 'PL0001', true, 100000, 10000, 110000)
$$, '%transaksi_total_cek%');

-- BR-103: one attendance row per employee per day, and clock-out after clock-in.
SELECT pg_temp.harus_gagal($$
  INSERT INTO absensi (id_absensi, id_pegawai, id_cabang, tanggal, jam_masuk, shift)
  VALUES ('AB9001', 'PG0003', 'CB1', '2026-11-01', '13:00', 2)
$$, '%absensi_pegawai_tanggal_key%');
SELECT pg_temp.harus_gagal($$
  INSERT INTO absensi (id_absensi, id_pegawai, id_cabang, tanggal, jam_masuk, jam_keluar, shift)
  VALUES ('AB9002', 'PG0003', 'CB1', '2026-11-03', '17:00', '08:00', 1)
$$, '%absensi_jam_cek%');

-- BR-301: one variant per article and size.
SELECT pg_temp.harus_gagal($$
  INSERT INTO varian (id_varian, id_artikel, ukuran) VALUES ('VR9001', 'AR0001', '42')
$$, '%varian_artikel_ukuran_key%');

-- BR-305: a stock-opname row must state its reason.
SELECT pg_temp.harus_gagal($$
  WITH m AS (
    INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
    VALUES ('VR0004', 'CB1', -1, 'opname', 'PG0002') RETURNING id_mutasi)
  INSERT INTO opname (id_mutasi, alasan) SELECT id_mutasi, NULL FROM m
$$, '%alasan%');

-- BR-401: a treatment belongs to one of the three official categories.
SELECT pg_temp.harus_gagal($$
  INSERT INTO jenis_treatment (id_jenis, nama, kategori, harga, durasi_menit)
  VALUES ('JT9001', 'Cuci Kilat', 'Express', 20000, 60)
$$, '%kategori_treatment%');

-- BR-402: the same treatment is listed once per pair of shoes.
SELECT pg_temp.harus_gagal($$
  INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT9001', 'IT0001', 'JT0002', 40000)
$$, '%detail_treatment_item_jenis_key%');

-- BR-501: only the store's payment methods are accepted.
SELECT pg_temp.harus_gagal($$
  INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
  VALUES ('BY9001', 'NT-20261101-002', 'CB1', 40000, 'kartu_kredit', 'PG0003')
$$, '%metode_bayar%');
