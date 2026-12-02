-- Least privilege and row level security.
--   endar_kasir      staf at the counter: reads what a sale needs, records sales,
--                    payments, treatment and attendance for its own branch only.
--   endar_pengelola  owner and manager: every branch, prices, approvals.
-- The application server connects as a login role that is a member of one of these
-- and sets app.cabang after the PIN login. End users never get a SQL connection.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'endar_kasir') THEN
    CREATE ROLE endar_kasir NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'endar_pengelola') THEN
    CREATE ROLE endar_pengelola NOLOGIN;
  END IF;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

-- Cashier: read the catalogue and its branch's records; PIN hashes stay hidden.
GRANT SELECT ON cabang, pihak, pelanggan, pemasok, artikel, varian, jenis_treatment,
  transaksi, nota_penjualan, pre_order, nota_treatment, detail_penjualan, pembayaran,
  item_treatment, detail_treatment, mutasi_stok, restock, opname, mutasi_jual, transfer,
  tukar, pengeluaran, tutup_kas, absensi,
  v_stok, v_harga_akhir, v_status_bayar, v_status_nota_treatment, v_daily_settlement
  TO endar_kasir;
GRANT SELECT (id_pihak, role, id_cabang, aktif) ON pegawai TO endar_kasir;

-- Cashier: record new facts. No UPDATE on prices, no DELETE anywhere.
GRANT INSERT ON pihak, transaksi, nota_penjualan, pre_order, nota_treatment,
  detail_penjualan, pembayaran, item_treatment, detail_treatment, mutasi_stok, opname,
  mutasi_jual, transfer, tukar, tutup_kas, absensi TO endar_kasir;
GRANT INSERT (id_pihak, dibuat) ON pelanggan TO endar_kasir;  -- saldo_cuci_awal is for pengelola
GRANT INSERT (id_pengeluaran, tanggal, id_cabang, nominal, deskripsi, id_pegawai)
  ON pengeluaran TO endar_kasir;  -- disetujui_oleh: a cashier cannot approve its own expense
GRANT INSERT (id_mutasi, id_pemasok) ON restock TO endar_kasir;  -- harga_beli is for pengelola
GRANT UPDATE (waktu_serah) ON pre_order TO endar_kasir;
GRANT UPDATE (status) ON item_treatment TO endar_kasir;
GRANT UPDATE (jam_keluar) ON absensi TO endar_kasir;

-- Manager and owner: read and change everything, still no DELETE (history is kept).
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO endar_pengelola;

GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO endar_kasir, endar_pengelola;

-- Row level security: a cashier sees and writes only rows of the branch in app.cabang.
-- When app.cabang is not set the policy matches nothing (default deny).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transaksi', 'pembayaran', 'mutasi_stok', 'pengeluaran', 'tutup_kas', 'absensi'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY cabang_sendiri ON %I TO endar_kasir
                     USING (id_cabang = current_setting('app.cabang', true))
                     WITH CHECK (id_cabang = current_setting('app.cabang', true))$p$, t);
    EXECUTE format('CREATE POLICY semua_cabang ON %I TO endar_pengelola USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
