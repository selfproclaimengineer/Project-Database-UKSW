-- Stored procedure for the daily cash closing (BR-602).
-- Loaded after 03_view.sql because it reads v_daily_settlement.
--
-- The cashier counts the cash in the drawer at closing time. The procedure takes the
-- expected cash from v_daily_settlement (cash payments minus expenses paid from the
-- drawer), stores both figures, and the generated column tutup_kas.selisih shows the
-- difference. The primary key (id_cabang, tanggal) refuses a second closing.
-- SECURITY INVOKER (the default): the caller's grants and row level security apply,
-- so a cashier can only close its own branch.

CREATE PROCEDURE tutup_kas_harian(p_cabang text, p_tanggal date, p_kas_fisik integer, p_pegawai text)
LANGUAGE plpgsql AS $$
DECLARE
  seharusnya integer;
BEGIN
  SELECT kas_seharusnya INTO seharusnya
    FROM v_daily_settlement
   WHERE id_cabang = p_cabang AND tanggal = p_tanggal;

  INSERT INTO tutup_kas (id_cabang, tanggal, kas_seharusnya, kas_fisik, id_pegawai)
  VALUES (p_cabang, p_tanggal, COALESCE(seharusnya, 0), p_kas_fisik, p_pegawai);
END $$;

GRANT EXECUTE ON PROCEDURE tutup_kas_harian(text, date, integer, text) TO endar_kasir, endar_pengelola;
