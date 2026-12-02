-- Endar Footwear: PostgreSQL reference schema for the EERD in docs/eerd/eerd.drawio.
-- Supertype/subtype hierarchies use one table per subtype with a shared primary key
-- (the subtype PK is also an FK to its supertype). The running system stores the same
-- data in Google Sheets; see docs/eerd/pemetaan-sheets.md.

CREATE TYPE peran_pegawai AS ENUM ('owner', 'manager', 'staf');
CREATE TYPE jenis_mutasi AS ENUM ('jual', 'restock', 'opname', 'transfer', 'tukar');
CREATE TYPE alasan_opname AS ENUM ('hilang', 'rusak', 'defect', 'giveaway', 'salah_catat', 'batal', 'lainnya');
CREATE TYPE status_treatment AS ENUM ('diterima', 'dikerjakan', 'selesai', 'diambil');
CREATE TYPE metode_bayar AS ENUM ('tunai', 'qris', 'transfer', 'edc');
CREATE TYPE status_nota AS ENUM ('aktif', 'batal');
CREATE TYPE kategori_treatment AS ENUM ('Main', 'Flash', 'Special');

CREATE TABLE cabang (
  id_cabang  text PRIMARY KEY,
  nama       text NOT NULL,
  alamat     text NOT NULL DEFAULT '',
  telepon    text NOT NULL DEFAULT '',
  aktif      boolean NOT NULL DEFAULT true,
  -- composite attribute lokasi(lat, lng, radius_m); 0 = not set, attendance from anywhere
  lat        numeric(9, 6) NOT NULL DEFAULT 0,
  lng        numeric(9, 6) NOT NULL DEFAULT 0,
  radius_m   integer NOT NULL DEFAULT 0 CHECK (radius_m >= 0),
  kota       text NOT NULL DEFAULT '',
  instagram  text NOT NULL DEFAULT ''
);

-- Supertype PIHAK: overlapping (flags may combine), total (at least one flag).
CREATE TABLE pihak (
  id_pihak      text PRIMARY KEY,
  nama          text NOT NULL,
  telepon       text NOT NULL DEFAULT '',
  is_pegawai    boolean NOT NULL DEFAULT false,
  is_pelanggan  boolean NOT NULL DEFAULT false,
  is_pemasok    boolean NOT NULL DEFAULT false,
  CONSTRAINT pihak_flag_cek CHECK (is_pegawai OR is_pelanggan OR is_pemasok)
);
-- One phone number, one party: stops the same customer being registered twice.
CREATE UNIQUE INDEX pihak_telepon_key ON pihak (telepon) WHERE telepon <> '';

CREATE TABLE pegawai (
  id_pihak   text PRIMARY KEY REFERENCES pihak ON DELETE RESTRICT,
  alamat     text NOT NULL DEFAULT '',
  role       peran_pegawai NOT NULL,
  id_cabang  text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  pin_hash   text NOT NULL,
  pin_salt   text NOT NULL,
  aktif      boolean NOT NULL DEFAULT true
);

-- Subtype of PEGAWAI (disjoint, partial): only owner and manager.
CREATE TABLE pengelola (
  id_pihak  text PRIMARY KEY REFERENCES pegawai ON DELETE RESTRICT
);

CREATE TABLE pelanggan (
  id_pihak         text PRIMARY KEY REFERENCES pihak ON DELETE RESTRICT,
  saldo_cuci_awal  integer NOT NULL DEFAULT 0 CHECK (saldo_cuci_awal >= 0),
  dibuat           timestamp NOT NULL DEFAULT now()
);

CREATE TABLE pemasok (
  id_pihak  text PRIMARY KEY REFERENCES pihak ON DELETE RESTRICT
);

-- Weak entity of PEGAWAI: identified by employee + date.
CREATE TABLE absensi (
  id_absensi  text PRIMARY KEY,
  id_pegawai  text NOT NULL REFERENCES pegawai ON DELETE RESTRICT,
  id_cabang   text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  tanggal     date NOT NULL,
  jam_masuk   time NOT NULL,
  jam_keluar  time,
  shift       smallint NOT NULL CONSTRAINT absensi_shift_cek CHECK (shift IN (1, 2)),
  CONSTRAINT absensi_pegawai_tanggal_key UNIQUE (id_pegawai, tanggal),
  CONSTRAINT absensi_jam_cek CHECK (jam_keluar IS NULL OR jam_keluar >= jam_masuk)
);

CREATE TABLE artikel (
  id_artikel  text PRIMARY KEY,
  kategori    text NOT NULL CONSTRAINT artikel_kategori_cek CHECK (kategori IN
                ('Sepatu', 'Sandal', 'Kaos kaki', 'Topi', 'Tas', 'Kaos', 'Jaket', 'Tali sepatu', 'Lainnya')),
  merek       text NOT NULL,
  nama        text NOT NULL,
  harga_jual  integer NOT NULL CHECK (harga_jual >= 0),
  potongan    integer NOT NULL DEFAULT 0,
  aktif       boolean NOT NULL DEFAULT true,
  CONSTRAINT artikel_potongan_cek CHECK (potongan BETWEEN 0 AND harga_jual),
  CONSTRAINT artikel_merek_nama_key UNIQUE (merek, nama)
);

-- Weak entity of ARTIKEL: identified by article + size.
CREATE TABLE varian (
  id_varian   text PRIMARY KEY,
  id_artikel  text NOT NULL REFERENCES artikel ON DELETE RESTRICT,
  ukuran      text NOT NULL DEFAULT '',
  aktif       boolean NOT NULL DEFAULT true,
  CONSTRAINT varian_artikel_ukuran_key UNIQUE (id_artikel, ukuran)
);

-- Supertype TRANSAKSI: overlapping, total. id_permintaan is the idempotency key the
-- client sends once per form, so a repeated submit is rejected instead of doubled.
CREATE TABLE transaksi (
  id_transaksi   text PRIMARY KEY,
  waktu          timestamp NOT NULL DEFAULT now(),
  id_cabang      text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  id_pegawai     text NOT NULL REFERENCES pegawai ON DELETE RESTRICT,
  id_pelanggan   text NOT NULL REFERENCES pelanggan ON DELETE RESTRICT,
  is_penjualan   boolean NOT NULL DEFAULT false,
  is_treatment   boolean NOT NULL DEFAULT false,
  subtotal       integer NOT NULL DEFAULT 0,
  potongan       integer NOT NULL DEFAULT 0,  -- negative when an exchange refunds
  total          integer NOT NULL DEFAULT 0 CHECK (total >= 0),
  status         status_nota NOT NULL DEFAULT 'aktif',
  catatan        text NOT NULL DEFAULT '',
  id_permintaan  uuid CONSTRAINT transaksi_id_permintaan_key UNIQUE,
  CONSTRAINT transaksi_flag_cek CHECK (is_penjualan OR is_treatment),
  CONSTRAINT transaksi_total_cek CHECK (total = subtotal - potongan)
);

CREATE TABLE nota_penjualan (
  id_transaksi  text PRIMARY KEY REFERENCES transaksi ON DELETE RESTRICT,
  is_po         boolean NOT NULL DEFAULT false
);

-- Subtype of NOTA_PENJUALAN (disjoint, partial).
CREATE TABLE pre_order (
  id_transaksi  text PRIMARY KEY REFERENCES nota_penjualan ON DELETE RESTRICT,
  waktu_serah   timestamp
);

CREATE TABLE nota_treatment (
  id_transaksi  text PRIMARY KEY REFERENCES transaksi ON DELETE RESTRICT
);

-- Associative entity NOTA_PENJUALAN x VARIAN. A return line (exchange) has a negative
-- qty and points to the original purchase line (recursive relationship).
CREATE TABLE detail_penjualan (
  id_detail     text PRIMARY KEY,
  id_transaksi  text NOT NULL REFERENCES nota_penjualan ON DELETE RESTRICT,
  id_varian     text NOT NULL REFERENCES varian ON DELETE RESTRICT,
  qty           integer NOT NULL,
  harga_satuan  integer NOT NULL CHECK (harga_satuan >= 0),
  ref_detail    text REFERENCES detail_penjualan ON DELETE RESTRICT,
  CONSTRAINT detail_penjualan_qty_cek CHECK (qty <> 0),
  CONSTRAINT detail_penjualan_tukar_cek CHECK ((qty < 0) = (ref_detail IS NOT NULL))
);

CREATE TABLE pembayaran (
  id_pembayaran  text PRIMARY KEY,
  id_transaksi   text NOT NULL REFERENCES transaksi ON DELETE RESTRICT,
  waktu          timestamp NOT NULL DEFAULT now(),
  id_cabang      text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  nominal        integer NOT NULL CHECK (nominal > 0),
  metode         metode_bayar NOT NULL,
  id_pegawai     text NOT NULL REFERENCES pegawai ON DELETE RESTRICT
);

CREATE TABLE jenis_treatment (
  id_jenis      text PRIMARY KEY,
  nama          text NOT NULL CONSTRAINT jenis_treatment_nama_key UNIQUE,
  kategori      kategori_treatment NOT NULL,
  harga         integer NOT NULL CHECK (harga >= 0),
  harga_bebas   boolean NOT NULL DEFAULT false,
  durasi_menit  integer NOT NULL CHECK (durasi_menit > 0),
  aktif         boolean NOT NULL DEFAULT true
);

-- One row = one pair of shoes (or one bag/hat) brought in for treatment.
CREATE TABLE item_treatment (
  id_item           text PRIMARY KEY,
  id_transaksi      text NOT NULL REFERENCES nota_treatment ON DELETE RESTRICT,
  merek             text NOT NULL,
  warna             text NOT NULL DEFAULT '',
  ukuran            text NOT NULL DEFAULT '',
  tali              text NOT NULL DEFAULT '',
  status            status_treatment NOT NULL DEFAULT 'diterima',
  estimasi_selesai  timestamp,
  gratis            boolean NOT NULL DEFAULT false
);

-- Associative entity ITEM_TREATMENT x JENIS_TREATMENT.
CREATE TABLE detail_treatment (
  id_detail  text PRIMARY KEY,
  id_item    text NOT NULL REFERENCES item_treatment ON DELETE RESTRICT,
  id_jenis   text NOT NULL REFERENCES jenis_treatment ON DELETE RESTRICT,
  harga      integer NOT NULL CHECK (harga >= 0),
  CONSTRAINT detail_treatment_item_jenis_key UNIQUE (id_item, id_jenis)
);

-- Supertype MUTASI_STOK: disjoint, total, discriminator jenis. Stock is never stored:
-- stock(varian, cabang) = SUM(qty).
CREATE TABLE mutasi_stok (
  id_mutasi   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu       timestamp NOT NULL DEFAULT now(),
  id_varian   text NOT NULL REFERENCES varian ON DELETE RESTRICT,
  id_cabang   text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  qty         integer NOT NULL CONSTRAINT mutasi_stok_qty_cek CHECK (qty <> 0),
  jenis       jenis_mutasi NOT NULL,
  id_pegawai  text NOT NULL REFERENCES pegawai ON DELETE RESTRICT
);
CREATE INDEX mutasi_stok_varian_cabang_idx ON mutasi_stok (id_varian, id_cabang);

CREATE TABLE restock (
  id_mutasi   bigint PRIMARY KEY REFERENCES mutasi_stok ON DELETE RESTRICT,
  harga_beli  integer CHECK (harga_beli >= 0),  -- filled in later by owner/manager
  id_pemasok  text REFERENCES pemasok ON DELETE RESTRICT
);

CREATE TABLE opname (
  id_mutasi  bigint PRIMARY KEY REFERENCES mutasi_stok ON DELETE RESTRICT,
  alasan     alasan_opname NOT NULL
);

CREATE TABLE mutasi_jual (
  id_mutasi  bigint PRIMARY KEY REFERENCES mutasi_stok ON DELETE RESTRICT,
  id_detail  text NOT NULL CONSTRAINT mutasi_jual_id_detail_key UNIQUE REFERENCES detail_penjualan ON DELETE RESTRICT
);

CREATE TABLE transfer (
  id_mutasi        bigint PRIMARY KEY REFERENCES mutasi_stok ON DELETE RESTRICT,
  id_cabang_lawan  text NOT NULL REFERENCES cabang ON DELETE RESTRICT
);

CREATE TABLE tukar (
  id_mutasi  bigint PRIMARY KEY REFERENCES mutasi_stok ON DELETE RESTRICT,
  id_detail  text NOT NULL CONSTRAINT tukar_id_detail_key UNIQUE REFERENCES detail_penjualan ON DELETE RESTRICT
);

-- disetujui is derived: disetujui_oleh IS NOT NULL. Only a PENGELOLA can approve.
CREATE TABLE pengeluaran (
  id_pengeluaran  text PRIMARY KEY,
  tanggal         date NOT NULL,
  id_cabang       text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  nominal         integer NOT NULL CHECK (nominal > 0),
  deskripsi       text NOT NULL,
  id_pegawai      text NOT NULL REFERENCES pegawai ON DELETE RESTRICT,
  disetujui_oleh  text REFERENCES pengelola ON DELETE RESTRICT
);

-- Weak entity of CABANG: one cash closing per branch per day.
CREATE TABLE tutup_kas (
  id_cabang       text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  tanggal         date NOT NULL,
  kas_seharusnya  integer NOT NULL,
  kas_fisik       integer NOT NULL,
  selisih         integer GENERATED ALWAYS AS (kas_fisik - kas_seharusnya) STORED,
  id_pegawai      text NOT NULL REFERENCES pegawai ON DELETE RESTRICT,
  PRIMARY KEY (id_cabang, tanggal)
);

CREATE TABLE audit_log (
  id_log    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu     timestamp NOT NULL DEFAULT now(),
  tabel     text NOT NULL,
  aksi      text NOT NULL,
  sebelum   jsonb,
  sesudah   jsonb,
  pengguna  text DEFAULT current_setting('app.pegawai', true)
);
