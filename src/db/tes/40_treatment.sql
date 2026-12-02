-- Treatment status moves forward one step at a time; only a PENGELOLA role may move
-- it back; "diambil" (picked up) needs a fully paid nota.

INSERT INTO transaksi (id_transaksi, id_cabang, id_pegawai, id_pelanggan, is_treatment, subtotal, total)
VALUES ('NT-UJI-T01', 'CB1', 'PG0003', 'PL0001', true, 30000, 30000);
INSERT INTO nota_treatment (id_transaksi) VALUES ('NT-UJI-T01');
INSERT INTO item_treatment (id_item, id_transaksi, merek) VALUES ('IT-U1', 'NT-UJI-T01', 'VANS');
INSERT INTO detail_treatment (id_detail, id_item, id_jenis, harga) VALUES ('DT-U1', 'IT-U1', 'JT0001', 30000);

UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT-U1';
SELECT pg_temp.cek((SELECT status FROM item_treatment WHERE id_item = 'IT-U1') = 'dikerjakan',
                   'diterima ke dikerjakan boleh');

SELECT pg_temp.harus_gagal($$
  UPDATE item_treatment SET status = 'diambil' WHERE id_item = 'IT-U1'
$$, '%satu langkah%');

UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT-U1';

-- A cashier may not move the status back.
SET LOCAL ROLE endar_kasir;
SELECT set_config('app.cabang', 'CB1', true);
SELECT pg_temp.harus_gagal($$
  UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT-U1'
$$, '%pengelola%');
RESET ROLE;

-- A manager may, and the change is audited.
CREATE TEMP TABLE audit_awal AS SELECT count(*) AS n FROM audit_log WHERE tabel = 'item_treatment';
SET LOCAL ROLE endar_pengelola;
UPDATE item_treatment SET status = 'dikerjakan' WHERE id_item = 'IT-U1';
RESET ROLE;
SELECT pg_temp.cek((SELECT status FROM item_treatment WHERE id_item = 'IT-U1') = 'dikerjakan',
                   'pengelola boleh memundurkan status');
SELECT pg_temp.cek((SELECT count(*) FROM audit_log WHERE tabel = 'item_treatment') =
                   (SELECT n FROM audit_awal) + 1, 'status mundur tercatat di audit_log');

-- Picked up only when paid.
UPDATE item_treatment SET status = 'selesai' WHERE id_item = 'IT-U1';
SELECT pg_temp.harus_gagal($$
  UPDATE item_treatment SET status = 'diambil' WHERE id_item = 'IT-U1'
$$, '%belum lunas%');
