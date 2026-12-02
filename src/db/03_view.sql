-- Derived attributes from the EERD, computed on read and never stored.
-- security_invoker: the caller's grants and row level security apply, not the owner's.

CREATE VIEW v_stok WITH (security_invoker = true) AS
SELECT id_varian, id_cabang, sum(qty)::integer AS stok
  FROM mutasi_stok
 GROUP BY id_varian, id_cabang;

CREATE VIEW v_harga_akhir WITH (security_invoker = true) AS
SELECT id_artikel, merek, nama, harga_jual, potongan, harga_jual - potongan AS harga_akhir
  FROM artikel;

-- BR-501..503: lunas when payments cover the total, dp when partly paid.
CREATE VIEW v_status_bayar WITH (security_invoker = true) AS
SELECT t.id_transaksi, t.total, COALESCE(b.dibayar, 0) AS dibayar,
       CASE WHEN COALESCE(b.dibayar, 0) >= t.total THEN 'lunas'
            WHEN COALESCE(b.dibayar, 0) > 0 THEN 'dp'
            ELSE 'belum_bayar' END AS status_bayar
  FROM transaksi t
  LEFT JOIN (SELECT id_transaksi, sum(nominal)::integer AS dibayar
               FROM pembayaran GROUP BY id_transaksi) b USING (id_transaksi);

-- BR-404: a treatment nota is ready to contact when every pair is done,
-- and finished when every pair has been collected.
CREATE VIEW v_status_nota_treatment WITH (security_invoker = true) AS
SELECT n.id_transaksi,
       CASE WHEN bool_and(i.status = 'diambil') THEN 'selesai'
            WHEN bool_and(i.status IN ('selesai', 'diambil')) THEN 'ready_to_contact'
            ELSE 'proses' END AS status_nota
  FROM nota_treatment n
  LEFT JOIN item_treatment i USING (id_transaksi)
 GROUP BY n.id_transaksi;

-- BR-602: money received per day, branch and method, and the cash expected in the
-- drawer. Expenses under 500000 are paid from the drawer; larger ones by owner transfer.
-- Payments of a cancelled nota do not count, except a Pre-Order's down payment.
CREATE VIEW v_daily_settlement WITH (security_invoker = true) AS
WITH masuk AS (
  SELECT b.waktu::date AS tanggal, b.id_cabang,
         sum(b.nominal) FILTER (WHERE b.metode = 'tunai')::integer    AS tunai,
         sum(b.nominal) FILTER (WHERE b.metode = 'qris')::integer     AS qris,
         sum(b.nominal) FILTER (WHERE b.metode = 'transfer')::integer AS transfer,
         sum(b.nominal) FILTER (WHERE b.metode = 'edc')::integer      AS edc
    FROM pembayaran b
    JOIN transaksi t USING (id_transaksi)
   WHERE t.status = 'aktif' OR EXISTS (SELECT 1 FROM pre_order p WHERE p.id_transaksi = t.id_transaksi)
   GROUP BY 1, 2
), keluar AS (
  SELECT tanggal, id_cabang,
         sum(nominal)::integer AS pengeluaran_total,
         sum(nominal) FILTER (WHERE nominal < 500000)::integer AS pengeluaran_laci
    FROM pengeluaran
   GROUP BY 1, 2
)
SELECT tanggal, id_cabang,
       COALESCE(m.tunai, 0) AS tunai, COALESCE(m.qris, 0) AS qris,
       COALESCE(m.transfer, 0) AS transfer, COALESCE(m.edc, 0) AS edc,
       COALESCE(k.pengeluaran_total, 0) AS pengeluaran_total,
       COALESCE(k.pengeluaran_laci, 0) AS pengeluaran_laci,
       COALESCE(m.tunai, 0) - COALESCE(k.pengeluaran_laci, 0) AS kas_seharusnya
  FROM masuk m
  FULL JOIN keluar k USING (tanggal, id_cabang);
