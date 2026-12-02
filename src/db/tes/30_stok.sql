-- Stock ledger: sales deduct stock through a trigger, stock never goes negative,
-- Pre-Order deducts only at hand-over, exchange returns add stock, the ledger is
-- append-only, and late purchase prices are audited.

-- Plain sale at CB1 (seed: VR0001 has 5 at CB1).
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-S01', 'CB1', 'PG0003', 'PL0001', true, 2250000, 2250000);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-S01');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-U1', 'NT-UJI-S01', 'VR0001', 2, 450000);
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0001' AND id_cabang = 'CB1') = 3,
                   'jual 2 dari 5 menyisakan 3');
SELECT pg_temp.cek((SELECT count(*) FROM mutasi_jual WHERE id_detail = 'DJ-U1') = 1,
                   'satu baris mutasi_jual per baris jual');

INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-U2', 'NT-UJI-S01', 'VR0001', 3, 450000);
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0001' AND id_cabang = 'CB1') = 0,
                   'stok habis menjadi 0');

-- The next unit in the same transaction must be refused.
SELECT pg_temp.harus_gagal($$
  INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
  VALUES ('DJ-U3', 'NT-UJI-S01', 'VR0001', 1, 450000)
$$, '%stok tidak cukup%');

-- One sale line leaves the shelf once: a second jual row for it is refused.
SELECT pg_temp.harus_gagal($$
  WITH m AS (
    INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
    VALUES ('VR0004', 'CB1', -1, 'jual', 'PG0003') RETURNING id_mutasi)
  INSERT INTO mutasi_jual (id_mutasi, id_detail) SELECT id_mutasi, 'DJ-U1' FROM m
$$, '%mutasi_jual_id_detail_key%');

-- Pre-Order: no stock change at order time (seed: VR0002 has 2 left at CB1).
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total)
VALUES ('NT-UJI-P01', 'CB1', 'PG0003', 'PL0001', true, 450000, 450000);
INSERT INTO nota_penjualan (id_transaksi, is_po) VALUES ('NT-UJI-P01', true);
INSERT INTO pre_order (id_transaksi) VALUES ('NT-UJI-P01');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-U4', 'NT-UJI-P01', 'VR0002', 1, 450000);
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0002' AND id_cabang = 'CB1') = 2,
                   'PO tidak mengubah stok saat dipesan');

SELECT pg_temp.harus_gagal($$
  UPDATE pre_order SET waktu_serah = now() WHERE id_transaksi = 'NT-UJI-P01'
$$, '%belum lunas%');

INSERT INTO pembayaran (id_pembayaran, id_transaksi, id_cabang, nominal, metode, id_pegawai)
VALUES ('BY-U1', 'NT-UJI-P01', 'CB1', 450000, 'tunai', 'PG0003');
UPDATE pre_order SET waktu_serah = now() WHERE id_transaksi = 'NT-UJI-P01';
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0002' AND id_cabang = 'CB1') = 1,
                   'serah PO mengurangi stok');

SELECT pg_temp.harus_gagal($$
  UPDATE pre_order SET waktu_serah = now() WHERE id_transaksi = 'NT-UJI-P01'
$$, '%sudah diserahkan%');

-- Exchange: the return line (qty -1, points to DJ-U1) adds the unit back as tukar.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, subtotal, total, catatan)
VALUES ('NT-UJI-X01', 'CB1', 'PG0003', 'PL0001', true, 0, 0, 'Tukar dari NT-UJI-S01');
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-X01');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan, ref_detail)
VALUES ('DJ-U5', 'NT-UJI-X01', 'VR0001', -1, 450000, 'DJ-U1');
INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan)
VALUES ('DJ-U6', 'NT-UJI-X01', 'VR0002', 1, 450000);
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0001' AND id_cabang = 'CB1') = 1,
                   'barang tukar kembali ke stok');
SELECT pg_temp.cek(EXISTS (SELECT 1 FROM mutasi_stok m JOIN tukar t USING (id_mutasi)
                           WHERE t.id_detail = 'DJ-U5' AND m.jenis = 'tukar' AND m.qty = 1),
                   'baris kembali dicatat sebagai tukar, bukan jual');

-- A pair can be returned only once, and only as the variant that was bought.
SELECT pg_temp.harus_gagal($$
  INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan, ref_detail)
  VALUES ('DJ-U7', 'NT-UJI-X01', 'VR0001', -2, 450000, 'DJ-U1')
$$, '%sudah ditukar%');
SELECT pg_temp.harus_gagal($$
  INSERT INTO detail_penjualan (id_detail, id_transaksi, id_varian, qty, harga_satuan, ref_detail)
  VALUES ('DJ-U8', 'NT-UJI-X01', 'VR0002', -1, 450000, 'DJ-U2')
$$, '%varian%');

-- Transfer 1 unit of VR0004 from CB1 (seed: 18 left) to CB2.
WITH m AS (
  INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
  VALUES ('VR0004', 'CB1', -1, 'transfer', 'PG0003') RETURNING id_mutasi)
INSERT INTO transfer (id_mutasi, id_cabang_lawan) SELECT id_mutasi, 'CB2' FROM m;
WITH m AS (
  INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
  VALUES ('VR0004', 'CB2', 1, 'transfer', 'PG0004') RETURNING id_mutasi)
INSERT INTO transfer (id_mutasi, id_cabang_lawan) SELECT id_mutasi, 'CB1' FROM m;
SELECT pg_temp.cek((SELECT stok FROM v_stok WHERE id_varian = 'VR0004' AND id_cabang = 'CB1') = 17
               AND (SELECT stok FROM v_stok WHERE id_varian = 'VR0004' AND id_cabang = 'CB2') = 1,
                   'transfer memindahkan stok antarcabang');

-- The ledger is append-only.
SELECT pg_temp.harus_gagal($$ UPDATE mutasi_stok SET qty = qty WHERE id_varian = 'VR0004' $$, '%append-only%');
SELECT pg_temp.harus_gagal($$ DELETE FROM mutasi_stok WHERE id_varian = 'VR0004' $$, '%append-only%');

-- The purchase price is filled in later on RESTOCK and audited.
UPDATE restock SET harga_beli = 300000 WHERE id_mutasi = (SELECT min(id_mutasi) FROM restock);
SELECT pg_temp.cek((SELECT count(*) FROM audit_log WHERE tabel = 'restock') = 1,
                   'perubahan harga_beli tercatat di audit_log');
