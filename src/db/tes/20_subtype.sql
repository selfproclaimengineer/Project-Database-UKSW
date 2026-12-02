-- Supertype/subtype integrity: the discriminator must match the subtype rows.
-- These are deferred constraint triggers, so harus_gagal forces them to run.

-- MUTASI_STOK (disjoint, total): jenis restock needs exactly one RESTOCK row.
SELECT pg_temp.harus_gagal($$
  INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
  VALUES ('VR0001', 'CB1', 1, 'restock', 'PG0002')
$$, '%subtype mutasi tidak cocok%');

SELECT pg_temp.harus_gagal($$
  WITH m AS (
    INSERT INTO mutasi_stok (id_varian, id_cabang, qty, jenis, id_pegawai)
    VALUES ('VR0001', 'CB1', 1, 'restock', 'PG0002') RETURNING id_mutasi)
  INSERT INTO opname (id_mutasi, alasan) SELECT id_mutasi, 'lainnya' FROM m
$$, '%subtype mutasi tidak cocok%');

-- PIHAK (overlapping, total): a flag needs its subtype row.
SELECT pg_temp.harus_gagal($$
  INSERT INTO pihak (id_pihak, nama, telepon, is_pegawai)
  VALUES ('PH9002', 'Calon Pegawai', '0812-0000-9002', true)
$$, '%subtype pihak tidak cocok%');

-- PEGAWAI to PENGELOLA (disjoint, partial): a manager must be a PENGELOLA ...
SELECT pg_temp.harus_gagal($$
  INSERT INTO pihak (id_pihak, nama, telepon, is_pegawai)
  VALUES ('PG9001', 'Manajer Baru', '0812-0000-9003', true);
  INSERT INTO pegawai (id_pihak, role, id_cabang, pin_salt, pin_hash)
  VALUES ('PG9001', 'manager', 'CB1', 'garam', 'hash')
$$, '%subtype pegawai tidak cocok%');

-- ... and a staf may not be one.
SELECT pg_temp.harus_gagal($$
  INSERT INTO pengelola (id_pihak) VALUES ('PG0003')
$$, '%subtype pegawai tidak cocok%');

-- TRANSAKSI (overlapping, total): each flag needs its subtype row.
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_treatment)
  VALUES ('NT-UJI-002', 'CB1', 'PG0003', 'PL0001', true)
$$, '%subtype transaksi tidak cocok%');

-- NOTA_PENJUALAN to PRE_ORDER: is_po needs a PRE_ORDER row.
SELECT pg_temp.harus_gagal($$
  INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan)
  VALUES ('NT-UJI-003', 'CB1', 'PG0003', 'PL0001', true);
  INSERT INTO nota_penjualan (id_transaksi, is_po) VALUES ('NT-UJI-003', true)
$$, '%subtype transaksi tidak cocok%');

-- Overlap is allowed: one nota with goods and treatment.
INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_penjualan, is_treatment)
VALUES ('NT-UJI-004', 'CB1', 'PG0003', 'PL0001', true, true);
INSERT INTO nota_penjualan (id_transaksi) VALUES ('NT-UJI-004');
INSERT INTO nota_treatment (id_transaksi) VALUES ('NT-UJI-004');
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;
SELECT pg_temp.cek(EXISTS (SELECT 1 FROM nota_penjualan JOIN nota_treatment USING (id_transaksi)
                           WHERE id_transaksi = 'NT-UJI-004'), 'nota overlapping diterima');
