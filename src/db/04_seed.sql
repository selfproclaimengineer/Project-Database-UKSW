-- Invented sample data (no real customers, phones use 0812-0000-NNNN).
-- Tests rely on: CB1, CB2; PG0001 owner, PG0002 manager, PG0003 staf (also a customer),
-- PG0004 staf CB2; PL0001, PL0002; SP0001; AR0001/VR0001 with stock 5 at CB1;
-- JT0001 Cleaning, JT0002 Deep Cleaning.
-- One transaction: subtype checks are deferred to COMMIT, and sale lines write their
-- stock rows through the jual_kurangi_stok trigger.

BEGIN;

INSERT INTO cabang (id_cabang, nama, kota, instagram) VALUES
  ('CB1', 'Endar Footwear Semarang', 'Semarang', '@endar.demo'),
  ('CB2', 'Endar Footwear Salatiga', 'Salatiga', '@endar.demo');

INSERT INTO pihak (id_pihak, nama, telepon, is_pegawai, is_pelanggan, is_pemasok) VALUES
  ('PG0001', 'Owner Demo',     '0812-0000-0001', true,  false, false),
  ('PG0002', 'Manajer Demo',   '0812-0000-0002', true,  false, false),
  ('PG0003', 'Staf Semarang',  '0812-0000-0003', true,  true,  false),  -- overlap: employee and customer
  ('PG0004', 'Staf Salatiga',  '0812-0000-0004', true,  false, false),
  ('PL0001', 'Pelanggan Satu', '0812-0000-0101', false, true,  false),
  ('PL0002', 'Pelanggan Dua',  '0812-0000-0102', false, true,  false),
  ('SP0001', 'Pemasok Demo',   '0812-0000-0201', false, false, true);

-- PIN hash = SHA-256(salt || PIN), as in the Apps Script backend. Demo PINs only.
INSERT INTO pegawai (id_pihak, role, id_cabang, pin_salt, pin_hash) VALUES
  ('PG0001', 'owner',   'CB1', 'garam-1', encode(sha256(convert_to('garam-1' || '111111', 'UTF8')), 'hex')),
  ('PG0002', 'manager', 'CB1', 'garam-2', encode(sha256(convert_to('garam-2' || '222222', 'UTF8')), 'hex')),
  ('PG0003', 'staf',    'CB1', 'garam-3', encode(sha256(convert_to('garam-3' || '333333', 'UTF8')), 'hex')),
  ('PG0004', 'staf',    'CB2', 'garam-4', encode(sha256(convert_to('garam-4' || '444444', 'UTF8')), 'hex'));
INSERT INTO pengelola (id_pihak) VALUES ('PG0001'), ('PG0002');
INSERT INTO pelanggan (id_pihak, dibuat) VALUES
  ('PG0003', '2026-10-01'), ('PL0001', '2026-10-01'), ('PL0002', '2026-10-05');
INSERT INTO pemasok (id_pihak) VALUES ('SP0001');

INSERT INTO artikel (id_artikel, kategori, merek, nama, harga_jual, potongan) VALUES
  ('AR0001', 'Sepatu',    'DIADORA',     'Equipe Navy White', 500000, 50000),
  ('AR0002', 'Sepatu',    'NEW BALANCE', '574 Grey',          1200000, 0),
  ('AR0003', 'Kaos kaki', 'ENDAR',       'Kaos Kaki Putih',   25000,  0);
INSERT INTO varian (id_varian, id_artikel, ukuran) VALUES
  ('VR0001', 'AR0001', '42'), ('VR0002', 'AR0001', '43'), ('VR0003', 'AR0002', '42'), ('VR0004', 'AR0003', '');

INSERT INTO jenis_treatment (id_jenis, nama, kategori, harga, harga_bebas, durasi_menit) VALUES
  ('JT0001', 'Cleaning',      'Main',    30000, false, 1440),
  ('JT0002', 'Deep Cleaning', 'Main',    40000, false, 4320),
  ('JT0003', 'Reglue',        'Special', 50000, true,  10080);

-- Opening stock: one restock per variant (supertype row + subtype row in one statement).
WITH m AS (
  INSERT INTO mutasi_stok (waktu, id_varian, id_cabang, qty, jenis, id_pegawai) VALUES
    ('2026-10-31 09:00', 'VR0001', 'CB1', 5,  'restock', 'PG0002'),
    ('2026-10-31 09:00', 'VR0002', 'CB1', 3,  'restock', 'PG0002'),
    ('2026-10-31 09:00', 'VR0003', 'CB2', 2,  'restock', 'PG0002'),
    ('2026-10-31 09:00', 'VR0004', 'CB1', 20, 'restock', 'PG0002')
  RETURNING id_mutasi
)
INSERT INTO restock (id_mutasi, harga_beli, id_pemasok) SELECT id_mutasi, NULL, 'SP0001' FROM m;

-- NT-20261101-001: plain sale, 2 pairs of socks, paid in cash.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-20261101-001', '2026-11-01 10:15', 'CB1', 'PG0003', 'PL0001', true, 50000, 50000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-20261101-001');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ0001', 'NT-20261101-001', 'VR0004', 2, 25000);
INSERT INTO pembayaran (id_pembayaran, id_transaksi, waktu, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY0001', 'NT-20261101-001', '2026-11-01 10:15', 'CB1', 50000, 'tunai', 'PG0003');

-- NT-20261101-002: treatment only, not paid yet.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_treatment, subtotal, total)
VALUES ('NT-20261101-002', '2026-11-01 11:00', 'CB1', 'PG0003', 'PL0002', true, 40000, 40000);
INSERT INTO nota_treatment (id_transaksi) VALUES ('NT-20261101-002');
INSERT INTO item_treatment (id_item, id_transaksi, merek, warna, ukuran, estimasi_selesai)
VALUES ('IT0001', 'NT-20261101-002', 'NIKE', 'Putih', '42', '2026-11-04 11:00');
INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT0001', 'IT0001', 'JT0002', 40000);

-- NT-20261102-001: Pre-Order at CB2 with a 50% down payment; not handed over yet.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-20261102-001', '2026-11-02 14:00', 'CB2', 'PG0004', 'PL0001', true, 1200000, 1200000);
INSERT INTO nota_penjualan (id_transaksi, is_po) VALUES ('NT-20261102-001', true);
INSERT INTO pre_order (id_transaksi) VALUES ('NT-20261102-001');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ0002', 'NT-20261102-001', 'VR0003', 1, 1200000);
INSERT INTO pembayaran (id_pembayaran, id_transaksi, waktu, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY0002', 'NT-20261102-001', '2026-11-02 14:00', 'CB2', 600000, 'transfer', 'PG0004');

-- NT-20261102-002: overlapping nota, one shoe sale plus one cleaning, paid by QRIS.
INSERT INTO transaksi (id_transaksi, waktu, id_cabang, id_pegawai, id_pelanggan, is_penjualan, is_treatment, subtotal, total)
VALUES ('NT-20261102-002', '2026-11-02 16:30', 'CB1', 'PG0003', 'PG0003', true, true, 480000, 480000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-20261102-002');
INSERT INTO nota_treatment (id_transaksi) VALUES ('NT-20261102-002');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ0003', 'NT-20261102-002', 'VR0002', 1, 450000);
INSERT INTO item_treatment (id_item, id_transaksi, merek, warna, ukuran, estimasi_selesai)
VALUES ('IT0002', 'NT-20261102-002', 'ADIDAS', 'Hitam', '41', '2026-11-03 16:30');
INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT0002', 'IT0002', 'JT0001', 30000);
INSERT INTO pembayaran (id_pembayaran, id_transaksi, waktu, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY0003', 'NT-20261102-002', '2026-11-02 16:30', 'CB1', 480000, 'qris', 'PG0003');

INSERT INTO pengeluaran (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai, disetujui_oleh) VALUES
  ('PE0001', '2026-11-01', 'CB1', 15000,  'Air minum galon', 'PG0003', 'PG0002'),
  ('PE0002', '2026-11-02', 'CB2', 650000, 'Rak sepatu',      'PG0004', NULL);

INSERT INTO absensi (id_absensi, id_pegawai, id_cabang, tanggal, jam_masuk, jam_keluar, shift) VALUES
  ('AB0001', 'PG0003', 'CB1', '2026-11-01', '08:58', '17:02', 1),
  ('AB0002', 'PG0004', 'CB2', '2026-11-02', '13:20', '21:00', 2);

INSERT INTO tutup_kas (id_cabang, tanggal, kas_seharusnya, kas_fisik, id_pegawai)
VALUES ('CB1', '2026-11-01', 35000, 35000, 'PG0003');

COMMIT;
