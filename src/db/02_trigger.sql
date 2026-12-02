-- Rules a CHECK or FK cannot express: subtype integrity, the stock ledger,
-- Pre-Order hand-over, the treatment status machine and the audit trail.
-- In the live system each of these lives in Apps Script; see docs/eerd/pemetaan-sheets.md.

-- True when the payments for a nota cover its total.
CREATE FUNCTION sudah_lunas(p_id text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT COALESCE((SELECT sum(nominal) FROM pembayaran WHERE id_transaksi = p_id), 0)
         >= (SELECT total FROM transaksi WHERE id_transaksi = p_id)
$$;

-- ---------------------------------------------------------------------------
-- Supertype/subtype integrity. Deferred constraint triggers: the supertype row and
-- its subtype row are inserted by two statements, so the check runs at COMMIT.
-- ---------------------------------------------------------------------------

-- MUTASI_STOK (disjoint, total): exactly one subtype row, the one jenis names.
CREATE FUNCTION cek_subtype_mutasi() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  id bigint;
  j jenis_mutasi;
  n integer;
  cocok boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN id := OLD.id_mutasi; ELSE id := NEW.id_mutasi; END IF;
  SELECT jenis INTO j FROM mutasi_stok WHERE id_mutasi = id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT (SELECT count(*) FROM restock     WHERE id_mutasi = id)
       + (SELECT count(*) FROM opname      WHERE id_mutasi = id)
       + (SELECT count(*) FROM mutasi_jual WHERE id_mutasi = id)
       + (SELECT count(*) FROM transfer    WHERE id_mutasi = id)
       + (SELECT count(*) FROM tukar       WHERE id_mutasi = id) INTO n;
  cocok := CASE j
    WHEN 'restock'  THEN EXISTS (SELECT 1 FROM restock     WHERE id_mutasi = id)
    WHEN 'opname'   THEN EXISTS (SELECT 1 FROM opname      WHERE id_mutasi = id)
    WHEN 'jual'     THEN EXISTS (SELECT 1 FROM mutasi_jual WHERE id_mutasi = id)
    WHEN 'transfer' THEN EXISTS (SELECT 1 FROM transfer    WHERE id_mutasi = id)
    WHEN 'tukar'    THEN EXISTS (SELECT 1 FROM tukar       WHERE id_mutasi = id)
  END;
  IF n <> 1 OR NOT cocok THEN
    RAISE EXCEPTION 'subtype mutasi tidak cocok: id_mutasi % jenis %', id, j;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR UPDATE ON mutasi_stok
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();
CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR DELETE ON restock
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();
CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR DELETE ON opname
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();
CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR DELETE ON mutasi_jual
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();
CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR DELETE ON transfer
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();
CREATE CONSTRAINT TRIGGER subtype_mutasi AFTER INSERT OR DELETE ON tukar
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_mutasi();

-- PIHAK (overlapping, total): each flag is true exactly when its subtype row exists.
CREATE FUNCTION cek_subtype_pihak() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  id text;
  p pihak;
BEGIN
  IF TG_OP = 'DELETE' THEN id := OLD.id_pihak; ELSE id := NEW.id_pihak; END IF;
  SELECT * INTO p FROM pihak WHERE id_pihak = id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p.is_pegawai   <> EXISTS (SELECT 1 FROM pegawai   WHERE id_pihak = id)
  OR p.is_pelanggan <> EXISTS (SELECT 1 FROM pelanggan WHERE id_pihak = id)
  OR p.is_pemasok   <> EXISTS (SELECT 1 FROM pemasok   WHERE id_pihak = id) THEN
    RAISE EXCEPTION 'subtype pihak tidak cocok: %', id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER subtype_pihak AFTER INSERT OR UPDATE ON pihak
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pihak();
CREATE CONSTRAINT TRIGGER subtype_pihak AFTER INSERT OR DELETE ON pegawai
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pihak();
CREATE CONSTRAINT TRIGGER subtype_pihak AFTER INSERT OR DELETE ON pelanggan
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pihak();
CREATE CONSTRAINT TRIGGER subtype_pihak AFTER INSERT OR DELETE ON pemasok
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pihak();

-- PEGAWAI to PENGELOLA (disjoint, partial): a PENGELOLA row exists exactly for owner and manager.
CREATE FUNCTION cek_subtype_pegawai() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  id text;
  r peran_pegawai;
BEGIN
  IF TG_OP = 'DELETE' THEN id := OLD.id_pihak; ELSE id := NEW.id_pihak; END IF;
  SELECT role INTO r FROM pegawai WHERE id_pihak = id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF (r IN ('owner', 'manager')) <> EXISTS (SELECT 1 FROM pengelola WHERE id_pihak = id) THEN
    RAISE EXCEPTION 'subtype pegawai tidak cocok: % berperan %', id, r;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER subtype_pegawai AFTER INSERT OR UPDATE ON pegawai
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pegawai();
CREATE CONSTRAINT TRIGGER subtype_pegawai AFTER INSERT OR DELETE ON pengelola
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_pegawai();

-- TRANSAKSI (overlapping, total) and NOTA_PENJUALAN to PRE_ORDER (disjoint, partial).
CREATE FUNCTION cek_subtype_transaksi() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  id text;
  t transaksi;
  po boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN id := OLD.id_transaksi; ELSE id := NEW.id_transaksi; END IF;
  SELECT * INTO t FROM transaksi WHERE id_transaksi = id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT is_po INTO po FROM nota_penjualan WHERE id_transaksi = id;
  IF t.is_penjualan <> EXISTS (SELECT 1 FROM nota_penjualan WHERE id_transaksi = id)
  OR t.is_treatment <> EXISTS (SELECT 1 FROM nota_treatment WHERE id_transaksi = id)
  OR COALESCE(po, false) <> EXISTS (SELECT 1 FROM pre_order WHERE id_transaksi = id) THEN
    RAISE EXCEPTION 'subtype transaksi tidak cocok: %', id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER subtype_transaksi AFTER INSERT OR UPDATE ON transaksi
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_transaksi();
CREATE CONSTRAINT TRIGGER subtype_transaksi AFTER INSERT OR UPDATE OR DELETE ON nota_penjualan
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_transaksi();
CREATE CONSTRAINT TRIGGER subtype_transaksi AFTER INSERT OR DELETE ON nota_treatment
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_transaksi();
CREATE CONSTRAINT TRIGGER subtype_transaksi AFTER INSERT OR DELETE ON pre_order
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cek_subtype_transaksi();

-- ---------------------------------------------------------------------------
-- Stock ledger
-- ---------------------------------------------------------------------------

-- Stock may not go below zero. Two cashiers selling the last unit at the same moment
-- are serialized by a transaction-scoped advisory lock on (varian, cabang): the second
-- waits, then reads the committed sum and is refused. Locks are per variant and branch,
-- so unrelated sales never wait for each other. Two transactions that lock the same
-- pairs in opposite order deadlock; PostgreSQL aborts one with SQLSTATE 40P01 and the
-- client retries it.
CREATE FUNCTION tolak_stok_minus() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  sisa integer;
BEGIN
  IF NEW.qty < 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.id_varian || '/' || NEW.id_cabang));
    SELECT COALESCE(sum(qty), 0) INTO sisa FROM mutasi_stok
     WHERE id_varian = NEW.id_varian AND id_cabang = NEW.id_cabang;
    IF sisa + NEW.qty < 0 THEN
      RAISE EXCEPTION 'stok tidak cukup: % di % tersisa %, diminta %',
        NEW.id_varian, NEW.id_cabang, sisa, -NEW.qty;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER stok_tidak_minus BEFORE INSERT ON mutasi_stok
  FOR EACH ROW EXECUTE FUNCTION tolak_stok_minus();

-- The ledger is history: corrections are new rows (opname), never edits.
CREATE FUNCTION tolak_ubah_ledger() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger stok append-only: % ditolak, catat koreksi sebagai opname', TG_OP;
END $$;

CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON mutasi_stok
  FOR EACH ROW EXECUTE FUNCTION tolak_ubah_ledger();
CREATE TRIGGER ledger_tanpa_truncate BEFORE TRUNCATE ON mutasi_stok
  FOR EACH STATEMENT EXECUTE FUNCTION tolak_ubah_ledger();

-- A sale line writes its own stock row: qty > 0 sells (jual), qty < 0 is the returned
-- pair of an exchange (tukar). Pre-Order lines wait for the hand-over (serah_po).
-- A returned pair must be the bought variant, and never more than was bought.
CREATE FUNCTION catat_jual() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  t record;
  asal record;
  m bigint;
BEGIN
  SELECT tr.waktu, tr.id_cabang, tr.id_pegawai, np.is_po INTO t
    FROM transaksi tr JOIN nota_penjualan np USING (id_transaksi)
   WHERE tr.id_transaksi = NEW.id_transaksi;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'nota % tidak ditemukan', NEW.id_transaksi;
  END IF;
  IF NEW.qty < 0 THEN
    SELECT id_varian, qty INTO asal FROM detail_penjualan WHERE id_detail = NEW.ref_detail;
    IF asal.qty <= 0 OR asal.id_varian <> NEW.id_varian THEN
      RAISE EXCEPTION 'barang tukar harus varian % dari baris beli %', asal.id_varian, NEW.ref_detail;
    END IF;
    IF (SELECT -sum(d.qty) FROM detail_penjualan d JOIN transaksi tr USING (id_transaksi)
         WHERE d.ref_detail = NEW.ref_detail AND tr.status = 'aktif') > asal.qty THEN
      RAISE EXCEPTION 'barang ini sudah ditukar: baris % hanya berisi % pasang', NEW.ref_detail, asal.qty;
    END IF;
  END IF;
  IF t.is_po THEN RETURN NULL; END IF;
  INSERT INTO mutasi_stok (waktu, id_varian, id_cabang, qty, jenis, id_pegawai)
  VALUES (t.waktu, NEW.id_varian, t.id_cabang, -NEW.qty,
          CASE WHEN NEW.qty > 0 THEN 'jual' ELSE 'tukar' END::jenis_mutasi, t.id_pegawai)
  RETURNING id_mutasi INTO m;
  IF NEW.qty > 0 THEN
    INSERT INTO mutasi_jual (id_mutasi, id_detail) VALUES (m, NEW.id_detail);
  ELSE
    INSERT INTO tukar (id_mutasi, id_detail) VALUES (m, NEW.id_detail);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER jual_kurangi_stok AFTER INSERT ON detail_penjualan
  FOR EACH ROW EXECUTE FUNCTION catat_jual();

-- Pre-Order (BR-502): goods leave the shelf only when the customer collects them,
-- and only once the nota is fully paid. Hand-over happens once.
CREATE FUNCTION serah_po() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  t record;
  d record;
  m bigint;
BEGIN
  IF OLD.waktu_serah IS NOT NULL THEN
    RAISE EXCEPTION 'PO sudah diserahkan pada %', OLD.waktu_serah;
  END IF;
  IF NEW.waktu_serah IS NULL THEN RETURN NEW; END IF;
  IF NOT sudah_lunas(NEW.id_transaksi) THEN
    RAISE EXCEPTION 'PO % belum lunas', NEW.id_transaksi;
  END IF;
  SELECT id_cabang, id_pegawai INTO t FROM transaksi WHERE id_transaksi = NEW.id_transaksi;
  FOR d IN SELECT id_detail, id_varian, qty FROM detail_penjualan
            WHERE id_transaksi = NEW.id_transaksi AND qty > 0 LOOP
    INSERT INTO mutasi_stok (waktu, id_varian, id_cabang, qty, jenis, id_pegawai)
    VALUES (NEW.waktu_serah, d.id_varian, t.id_cabang, -d.qty, 'jual', t.id_pegawai)
    RETURNING id_mutasi INTO m;
    INSERT INTO mutasi_jual (id_mutasi, id_detail) VALUES (m, d.id_detail);
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER po_serah BEFORE UPDATE OF waktu_serah ON pre_order
  FOR EACH ROW EXECUTE FUNCTION serah_po();

-- Pre-Order down payment (BR-502, store answer D2): the first payment is exactly
-- half the total, rounded up, or the full total. Later payments settle the rest.
CREATE FUNCTION cek_dp_po() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  tot integer;
  dp integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pre_order WHERE id_transaksi = NEW.id_transaksi)
  OR EXISTS (SELECT 1 FROM pembayaran WHERE id_transaksi = NEW.id_transaksi) THEN
    RETURN NEW;
  END IF;
  SELECT total INTO tot FROM transaksi WHERE id_transaksi = NEW.id_transaksi;
  dp := ceil(tot / 2.0);
  IF NEW.nominal <> dp AND NEW.nominal <> tot THEN
    RAISE EXCEPTION 'DP Pre-Order harus % (50%%) atau lunas %, dibayar %', dp, tot, NEW.nominal;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER dp_po BEFORE INSERT ON pembayaran
  FOR EACH ROW EXECUTE FUNCTION cek_dp_po();

-- ---------------------------------------------------------------------------
-- Treatment status machine (BR-403): forward one step at a time; only a PENGELOLA
-- (database role endar_pengelola) may move back; "diambil" needs a paid nota.
-- The role is checked, not a session variable, because any client can set_config().
-- ---------------------------------------------------------------------------
CREATE FUNCTION cek_status_treatment() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  urutan status_treatment[] := enum_range(NULL::status_treatment);
  lama integer := array_position(urutan, OLD.status);
  baru integer := array_position(urutan, NEW.status);
BEGIN
  IF baru = lama THEN RETURN NEW; END IF;
  IF baru < lama THEN
    IF NOT pg_has_role(current_user, 'endar_pengelola', 'MEMBER') THEN
      RAISE EXCEPTION 'hanya pengelola boleh mundur status (% ke %)', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
  END IF;
  IF baru <> lama + 1 THEN
    RAISE EXCEPTION 'status harus maju satu langkah (% ke %)', OLD.status, NEW.status;
  END IF;
  IF NEW.status = 'diambil' AND NOT sudah_lunas(NEW.id_transaksi) THEN
    RAISE EXCEPTION 'nota belum lunas, % belum boleh diambil', NEW.id_item;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER status_treatment_maju BEFORE UPDATE OF status ON item_treatment
  FOR EACH ROW EXECUTE FUNCTION cek_status_treatment();

-- ---------------------------------------------------------------------------
-- Audit trail: every change to a sensitive row keeps its before and after image.
-- SECURITY DEFINER so cashiers cannot write audit_log directly, only through this.
-- ---------------------------------------------------------------------------
CREATE FUNCTION catat_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO audit_log (tabel, aksi, sebelum, sesudah)
  VALUES (TG_TABLE_NAME, TG_OP, to_jsonb(OLD),
          CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(NEW) END);
  RETURN NULL;
END $$;

CREATE TRIGGER audit AFTER UPDATE OR DELETE ON artikel        FOR EACH ROW EXECUTE FUNCTION catat_audit();
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON absensi        FOR EACH ROW EXECUTE FUNCTION catat_audit();
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON restock        FOR EACH ROW EXECUTE FUNCTION catat_audit();
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON item_treatment FOR EACH ROW EXECUTE FUNCTION catat_audit();
CREATE TRIGGER audit AFTER UPDATE OR DELETE ON pengeluaran    FOR EACH ROW EXECUTE FUNCTION catat_audit();
