---
title: Laporan Project
nav_order: 1
---

**Kelompok:** Sepatu Super  
**Organisasi/Bisnis:** Endar Footwear dan Endar Treatments (toko sepatu dan jasa cuci sepatu, cabang Semarang dan Salatiga)

## Anggota Kelompok

| Nama | NIM |
|---|---|
| C. Dionisius Utomo | 622024004 |
| Gracia Riyanto | 622024006 |
| Sheren Austrin P. | 622024018 |
| Putri Datumikan S. | 622024020 |

---

## 1. Pendahuluan

### 1.1 Latar Belakang

Endar Footwear menjual sepatu dan aksesori, sedangkan Endar Treatments melayani cuci dan perbaikan sepatu. Toko ini punya dua cabang, Semarang dan Salatiga, dengan empat pegawai di tiap cabang.

Sebelum proyek ini, pencatatan toko tersebar di tiga tempat: nota tulis tangan, buku "Pembukuan Treatments" (tabel tanggal × jenis treatment yang diisi tally), dan spreadsheet stok yang diubah manual. Store manager dan akuntan harus mencocokkan pemasukan dengan pengeluaran harian secara manual. Stok sering tidak sesuai karena perubahan lupa dicatat.

### 1.2 Rumusan Masalah

1. Bagaimana merancang basis data yang mencatat absensi, penjualan, Pre-Order, treatment, stok, dan pengeluaran kedua cabang dalam satu model?
2. Bagaimana aturan bisnis toko (stok tidak boleh minus, uang muka atau down payment (DP) Pre-Order 50%, urutan status treatment, persetujuan pengeluaran) ditegakkan oleh basis data, bukan hanya oleh kedisiplinan pegawai?
3. Bagaimana rekap harian dan rekap bulanan dihasilkan dari data transaksi tanpa hitung manual?

### 1.3 Tujuan

1. Menyusun business rule toko yang spesifik dan bisa diuji.
2. Merancang Enhanced ERD (EERD) dengan hierarki supertype/subtype, lalu menormalisasi skemanya sampai Boyce-Codd normal form (BCNF).
3. Mengimplementasikan skema di PostgreSQL lengkap dengan constraint, trigger, view, stored procedure, dan hak akses.
4. Menguji setiap business rule, termasuk skenario negatif yang membuktikan basis data menolak data yang melanggar.
5. Menyediakan aplikasi yang dipakai pegawai di HP untuk mencatat transaksi harian.

### 1.4 Scope

Termasuk:

- Kepegawaian: data pegawai, tiga peran (owner, manager, staf), absensi per shift.
- Inventori: artikel, varian per ukuran, stok per cabang sebagai ledger mutasi (restock, opname, penjualan, transfer antarcabang, tukar barang).
- Penjualan: nota penjualan, Pre-Order dengan DP, tukar barang, pembayaran (tunai, QRIS, transfer, EDC).
- Treatment: katalog treatment per kategori, banyak pasang dan banyak treatment per nota, status pengerjaan.
- Keuangan: pengeluaran harian dengan persetujuan, tutup kas harian, rekap bulanan, pendapatan bersih.

Tidak termasuk:

- Penggajian pegawai dan akuntansi lengkap (jurnal, neraca).
- Integrasi dengan website pemilik toko dan payment gateway.
- Mode offline. Aplikasi hanya berjalan saat ada internet.
- Program reward cuci gratis (BR-203). Fitur ini dimatikan di aplikasi sejak 16 November 2026; datanya tetap disimpan.

## 2. Pengumpulan Data

Data dikumpulkan dalam empat tahap.

1. **Business rule awal.** Wawancara pertama dilakukan pada 9 Oktober 2026 pukul 10.00 di Endar Salatiga (Jl. Kemiri Bar. No. 34, Sidorejo, Salatiga) dengan narasumber Alvin Andrean, Manager Endar Salatiga. Hasilnya dokumen business rule BR-101 sampai BR-604 dalam enam kategori: kepegawaian, pelanggan, inventori, treatment, transaksi, dan keuangan, serta ERD awal yang dipresentasikan di kelas.

   ![ERD awal dari presentasi pertama](img/erd-awal.png)

   ERD awal ini adalah titik berangkat, bukan desain akhir. Tahap 2 dan 3 mengubahnya menjadi EERD di bab 3:

   | ERD awal (20 tabel) | EERD akhir (27 entitas) |
   |---|---|
   | Tidak ada hierarki supertype/subtype. | Lima hierarki: PIHAK, TRANSAKSI, NOTA_PENJUALAN dengan PRE_ORDER, MUTASI_STOK, dan PEGAWAI dengan PENGELOLA. |
   | PEGAWAI dan PELANGGAN tabel terpisah; pemasok hanya kolom `supplier` di BARANG_PREORDER. | PIHAK overlapping dengan subtype PEGAWAI, PELANGGAN, dan PEMASOK. |
   | Tidak ada entitas cabang. | CABANG menjadi entitas; transaksi, stok, absensi, pengeluaran, dan tutup kas dicatat per cabang. |
   | Kolom `stok` di VARIAN_PRODUK, ditambah tabel RESTOCK dan STOK_OPNAME yang terpisah. | Stok menjadi atribut turunan dari ledger MUTASI_STOK; restock, opname, transfer, jual, dan tukar menjadi subtype. |
   | `jenis_transaksi` di TRANSAKSI dan tabel BARANG_PREORDER. | TRANSAKSI overlapping: NOTA_PENJUALAN dan NOTA_TREATMENT; PRE_ORDER subtype dari NOTA_PENJUALAN. |
   | `status_pembayaran` disimpan di TRANSAKSI. | `[status_bayar]` dihitung dari total pembayaran (view `v_status_bayar`). |
   | LAPORAN_BULANAN dan REKAPITULASI_HARIAN disimpan sebagai tabel. | Rekap dihitung dari data transaksi: view `v_daily_settlement` dan query Q2 sampai Q6. TUTUP_KAS hanya menyimpan kas fisik per cabang per hari. |
   | AKUMULASI_CUCI menyimpan jumlah cuci. | Program reward ditunda (BR-203); yang disimpan hanya `pelanggan.saldo_cuci_awal` dan `item_treatment.gratis`. |
2. **Data fisik toko.** Kelompok memotret nota penjualan, nota treatment, buku "Pembukuan Treatments", dan daftar harga treatment. Dari foto itu ditemukan hal yang tidak tertulis di business rule:
   - toko punya dua cabang sehingga stok dan transaksi harus dicatat per cabang;
   - pembayaran juga memakai EDC, selain tunai, QRIS, dan transfer;
   - ada jenis treatment Stitching yang tidak ada di daftar BR-401;
   - barang yang sudah dibeli tidak bisa diuangkan kembali, tetapi boleh ditukar.

   Foto nota dan buku pembukuan tidak dimasukkan ke repo karena berisi tulisan tangan dan nomor telepon pelanggan.
3. **Pertanyaan lanjutan.** Kelompok menyusun daftar pertanyaan dalam dua versi dengan nomor yang sama (A1 sampai F6): versi teknis untuk tim dan versi bahasa sehari-hari untuk store manager. Keduanya ada di [versi teknis](pengumpulan-data/pertanyaan-teknis.md) dan [versi umum](pengumpulan-data/pertanyaan-umum.md). Store manager menjawab pada 13 Oktober 2026 dan melampirkan daftar treatment dengan harga serta file stok opname kedua cabang. Pertanyaan yang tidak dijawab memakai asumsi default yang dicatat di versi teknis.
4. **Umpan balik pemakaian.** Tim toko mencoba aplikasi dan memberi masukan pada 31 Oktober dan 16 November 2026. Simulasi pemakaian di toko dimulai 17 November 2026.

Jawaban yang paling mengubah rancangan:

| Pertanyaan | Jawaban toko | Dampak ke basis data |
|---|---|---|
| Peran pengguna | owner, store manager, dan shopkeeper; manager punya hak yang sama dengan owner | ENUM `peran_pegawai` dengan nilai owner, manager, staf; subtype PENGELOLA |
| Harga | harga ditetapkan per artikel, bukan per ukuran | `harga_jual` di ARTIKEL, VARIAN hanya membawa ukuran |
| Warna | beda warna dianggap artikel lain | warna masuk ke `nama` ARTIKEL (dibahas di normalisasi 4NF) |
| DP Pre-Order | tepat 50% atau langsung lunas | trigger `cek_dp_po` |
| Tukar barang | boleh ditukar barang lain, tidak boleh diuangkan | subtype TUKAR dan relasi rekursif `ref_detail` |
| Pengeluaran | pengeluaran kasir perlu persetujuan atasan | FK `disetujui_oleh` hanya ke PENGELOLA |

## 3. Perancangan

### 3.1 Business Rule

Tabel ini adalah versi akhir yang dipakai. Beberapa rule dari dokumen awal disesuaikan dengan jawaban store manager; perubahannya ditulis di kolom rule. Rule BR-105, BR-306 sampai BR-308, dan BR-605 ditambahkan dari jawaban toko dan data fisik.

| No. | Business Rule | Implikasi ke Database |
|-----|---------------|-----------------------|
| BR-101 | Setiap pegawai terdaftar unik dengan ID, nama, telepon, alamat, dan peran. | PK `pihak.id_pihak`; subtype `pegawai` dengan PK sekaligus FK ke `pihak`; `role` bertipe ENUM `peran_pegawai`. |
| BR-102 | Ada tiga peran: owner, manager, dan staf. Owner dan manager (pengelola) boleh mengubah harga, menyetujui pengeluaran, dan melihat laporan. Staf hanya mencatat transaksi. (Dokumen awal menyebut dua peran.) | Subtype `pengelola` dijaga constraint trigger `cek_subtype_pegawai`; role database `endar_kasir` dan `endar_pengelola` dengan GRANT per tabel dan per kolom. |
| BR-103 | Pegawai absen sekali per hari, memilih shift 1 atau 2, dan jam keluar tidak boleh sebelum jam masuk. | UNIQUE `absensi_pegawai_tanggal_key`; CHECK `absensi_shift_cek` dan `absensi_jam_cek`. |
| BR-104 | Setiap transaksi, pembayaran, dan mutasi stok mencatat pegawai yang melakukannya. | `id_pegawai NOT NULL REFERENCES pegawai` di `transaksi`, `pembayaran`, `mutasi_stok`. |
| BR-105 | Toko punya dua cabang. Transaksi, stok, absensi, pengeluaran, dan tutup kas dicatat per cabang. Staf hanya melihat dan menulis data cabangnya. | FK `id_cabang NOT NULL`; row level security, policy `cabang_sendiri`. |
| BR-201 | Setiap nota mencatat pelanggannya (nama dan telepon). | `transaksi.id_pelanggan NOT NULL REFERENCES pelanggan`. |
| BR-202 | Satu nomor telepon hanya milik satu pihak, untuk mencegah pelanggan terdaftar ganda. (Dokumen awal memakai gabungan nama dan telepon.) | UNIQUE index parsial `pihak_telepon_key` (telepon kosong dibolehkan). |
| BR-203 | Program reward cuci gratis ditunda. Saldo cuci lama hanya boleh diisi pengelola. | Kolom `pelanggan.saldo_cuci_awal` dan `item_treatment.gratis` disimpan; GRANT kolom tidak memberi kasir hak mengisi `saldo_cuci_awal`. |
| BR-301 | Produk dikelompokkan per artikel (merek dan nama). Satu artikel punya varian per ukuran. Warna yang berbeda adalah artikel lain. | UNIQUE `artikel_merek_nama_key` dan `varian_artikel_ukuran_key`; VARIAN entitas lemah dari ARTIKEL. |
| BR-302 | Stok dihitung per varian per cabang dan tidak boleh minus. Stok 0 berarti habis. | Stok tidak disimpan: `v_stok` = SUM(`mutasi_stok.qty`); trigger `tolak_stok_minus` dengan advisory lock per varian dan cabang. |
| BR-303 | Penjualan biasa mengurangi stok saat nota dibuat. Barang Pre-Order mengurangi stok saat diserahkan. | Trigger `catat_jual` (AFTER INSERT `detail_penjualan`) dan `serah_po` (UPDATE `pre_order.waktu_serah`). |
| BR-304 | Restock mencatat tanggal, varian, jumlah, dan pemasok. Harga beli boleh diisi belakangan oleh pengelola. | Subtype `restock` dari `mutasi_stok`; constraint trigger `cek_subtype_mutasi`; GRANT kolom `harga_beli` hanya untuk pengelola; trigger `catat_audit`. |
| BR-305 | Setiap koreksi stok lewat opname wajib menyebut alasan. | `opname.alasan alasan_opname NOT NULL`. |
| BR-306 | Barang bisa dipindah antarcabang dan tercatat di kedua cabang. | Subtype `transfer` dengan `id_cabang_lawan NOT NULL REFERENCES cabang`. |
| BR-307 | Barang yang sudah dibeli boleh ditukar dengan barang lain, hanya varian yang dibeli dan tidak melebihi jumlah beli. | Relasi rekursif `detail_penjualan.ref_detail`; CHECK `detail_penjualan_tukar_cek`; pemeriksaan di trigger `catat_jual`. |
| BR-308 | Riwayat stok tidak boleh diubah atau dihapus; koreksi dicatat sebagai baris baru. | Trigger `tolak_ubah_ledger` (BEFORE UPDATE, DELETE, TRUNCATE pada `mutasi_stok`). |
| BR-401 | Setiap treatment termasuk salah satu kategori: Main, Flash, atau Special. | ENUM `kategori_treatment`; UNIQUE `jenis_treatment_nama_key`. |
| BR-402 | Satu nota boleh berisi banyak pasang sepatu, dan satu pasang boleh mendapat beberapa treatment. Satu jenis treatment hanya sekali per pasang. | Entitas `item_treatment` (per pasang) dan associative entity `detail_treatment`; UNIQUE `detail_treatment_item_jenis_key`. |
| BR-403 | Status tiap pasang berurutan: diterima, dikerjakan, selesai, diambil. Status maju satu langkah; hanya pengelola yang boleh memundurkan; status diambil hanya jika nota lunas. | ENUM `status_treatment`; trigger `cek_status_treatment`; perubahan dicatat `catat_audit`. |
| BR-404 | Nota treatment menjadi "ready to contact" saat semua pasang selesai. | Atribut turunan di view `v_status_nota_treatment`. |
| BR-501 | Metode bayar: tunai, QRIS, transfer, dan EDC. Satu nota boleh dibayar beberapa kali. | ENUM `metode_bayar`; entitas `pembayaran` (1:N ke `transaksi`); status bayar di view `v_status_bayar`. |
| BR-502 | Pembayaran pertama Pre-Order tepat 50% dari total (dibulatkan ke atas) atau langsung lunas. Barang hanya diserahkan setelah lunas, dan hanya sekali. | Trigger `cek_dp_po` (BEFORE INSERT `pembayaran`) dan `serah_po`; fungsi `sudah_lunas()`. |
| BR-503 | Potongan harga ditetapkan pengelola per artikel dan tidak boleh melebihi harga jual. (Dokumen awal memakai persetujuan diskon per transaksi.) | CHECK `artikel_potongan_cek`; kasir tidak punya UPDATE pada `artikel`; harga akhir di view `v_harga_akhir`. |
| BR-601 | Pengeluaran operasional dicatat dengan tanggal, cabang, nominal, dan deskripsi. Pengeluaran kasir baru sah setelah disetujui pengelola. | CHECK `nominal > 0`; `deskripsi NOT NULL`; FK `disetujui_oleh REFERENCES pengelola`; kasir tidak mendapat GRANT kolom `disetujui_oleh`. |
| BR-602 | Sistem membuat rekap harian per cabang: uang masuk per metode bayar dan kas yang seharusnya ada di laci (tunai dikurangi pengeluaran di bawah Rp500.000). | View `v_daily_settlement`. |
| BR-603 | Rekap bulanan memuat penjualan per merek, treatment per kategori, total pengeluaran, dan kehadiran pegawai. | Query agregasi Q2 sampai Q5 (bagian 4.3). |
| BR-604 | Pendapatan bersih bulanan = omzet produk + omzet treatment - pengeluaran. | Query Q6 (bagian 4.3). |
| BR-605 | Kas ditutup sekali per cabang per hari; selisih kas fisik terhadap kas seharusnya tercatat. | Entitas lemah `tutup_kas` dengan PK (`id_cabang`, `tanggal`); kolom `selisih GENERATED ALWAYS`; stored procedure `tutup_kas_harian`. |

Aturan integritas tambahan dari tim, di luar business rule toko:

| No. | Aturan | Implikasi ke Database |
|---|---|---|
| T-1 | Formulir nota yang terkirim dua kali (misalnya karena klik ganda) hanya tersimpan sekali. | UNIQUE `transaksi_id_permintaan_key` (UUID per formulir). |
| T-2 | Total nota sama dengan subtotal dikurangi potongan. | CHECK `transaksi_total_cek`. |
| T-3 | Perubahan pada data sensitif (artikel, absensi, restock, item treatment, pengeluaran) meninggalkan jejak sebelum dan sesudah. | Trigger `catat_audit` menulis ke `audit_log`. |

### 3.2 Skema Database

#### Gambaran implementasi

Sistem yang dipakai toko menyimpan data di Google Sheets, dengan Google Apps Script sebagai API. Pilihan ini diambil karena toko tidak punya server dan semua HP pegawai harus bisa mengakses data yang sama. Masalahnya, Sheets tidak punya primary key, foreign key, CHECK, trigger, maupun transaksi.

Karena itu satu model data ditulis dalam tiga lapis:

1. **Konseptual**: EERD di bawah, tidak bergantung pada tempat penyimpanan.
2. **Referensi PostgreSQL** (`src/db/`): DDL, constraint, trigger, view, stored procedure, dan hak akses yang benar-benar dijalankan dan diuji di PostgreSQL 18.
3. **Penegakan di Sheets**: setiap fitur DBMS di lapis 2 ditegakkan oleh kode Apps Script. Pemetaannya per fitur ada di [`eerd/pemetaan-sheets.md`](eerd/pemetaan-sheets.md).

Bab 4 membahas lapis 2.

#### EERD

Notasi Hoffer (Modern Database Management): lingkaran **d** berarti disjoint, **o** berarti overlapping, garis ganda dari supertype berarti completeness total, garis tunggal berarti partial. Relasi memakai crow's foot. Garis relasi utuh berarti identifying, putus-putus berarti non-identifying. Label di garis supertype adalah discriminator. Atribut dalam `[ ]` adalah atribut turunan, `a(b, c)` adalah atribut komposit, `U` berarti unique, dan kotak bergaris ganda adalah entitas lemah.

Beberapa garis FK pencatat tidak digambar agar diagram tetap terbaca: `id_pegawai` di MUTASI_STOK, PEMBAYARAN, dan TUTUP_KAS, serta `id_cabang` di PEMBAYARAN. FK tersebut tetap tertulis di atribut entitasnya. AUDIT_LOG mencatat perubahan banyak tabel sehingga tidak punya FK.

File sumber diagram (format draw.io, 4 halaman): [`eerd/eerd.drawio`](eerd/eerd.drawio). Buka di [app.diagrams.net](https://app.diagrams.net) atau draw.io desktop.

![EERD utuh Endar Footwear](eerd/png/eerd-utuh.png)

Gambar 1. EERD utuh.

Hierarki supertype/subtype:

| Supertype | Subtype | Jenis | Discriminator | Alasan subtype |
|---|---|---|---|---|
| PIHAK | PEGAWAI, PELANGGAN, PEMASOK | overlapping, total | `is_pegawai`, `is_pelanggan`, `is_pemasok` | Pegawai bisa juga menjadi pelanggan. Tiap subtype punya atribut dan relasi sendiri. |
| PEGAWAI | PENGELOLA | disjoint, partial | `role` (owner, manager) | Hanya pengelola yang menyetujui pengeluaran dan memundurkan status treatment. |
| TRANSAKSI | NOTA_PENJUALAN, NOTA_TREATMENT | overlapping, total | `is_penjualan`, `is_treatment` | Satu nota boleh berisi barang dan treatment sekaligus. |
| NOTA_PENJUALAN | PRE_ORDER | disjoint, partial | `is_po` | Pre-Order punya `waktu_serah` dan aturan DP sendiri. |
| MUTASI_STOK | RESTOCK, OPNAME, MUTASI_JUAL, TRANSFER, TUKAR | disjoint, total | `jenis` | Atribut khusus (`harga_beli`, `alasan`, `id_cabang_lawan`, rujukan ke baris jual) pindah ke subtype pemiliknya sehingga tidak ada kolom yang kosong di sebagian besar baris. |

![Hierarki PIHAK](eerd/png/pihak.png)

Gambar 2. Hierarki PIHAK dan PEGAWAI.

![Hierarki TRANSAKSI](eerd/png/transaksi.png)

Gambar 3. Hierarki TRANSAKSI dan NOTA_PENJUALAN.

![Hierarki MUTASI_STOK](eerd/png/mutasi-stok.png)

Gambar 4. Hierarki MUTASI_STOK.

Konsep ER lanjutan lain yang dipakai:

- **Entitas lemah**: VARIAN (partial key `ukuran`, pemilik ARTIKEL), ABSENSI (partial key `tanggal`, pemilik PEGAWAI), TUTUP_KAS (partial key `tanggal`, pemilik CABANG).
- **Associative entity**: DETAIL_PENJUALAN (NOTA_PENJUALAN M:N VARIAN) dan DETAIL_TREATMENT (ITEM_TREATMENT M:N JENIS_TREATMENT).
- **Relasi rekursif**: `detail_penjualan.ref_detail`, baris tukar menunjuk baris beli asalnya.
- **Atribut turunan**: stok, harga akhir, status bayar, status nota treatment, selisih kas.
- **Atribut komposit**: `lokasi(lat, lng, radius_m)` di CABANG, dipakai untuk absensi berbasis lokasi.

Pilihan yang ditimbang lalu ditolak: ARTIKEL dipecah menjadi SEPATU/PAKAIAN/AKSESORI, dan PEMBAYARAN dipecah menjadi TUNAI/NON_TUNAI. Keduanya tidak punya atribut atau relasi khusus per subtype, jadi cukup atribut `kategori` dan `metode`.

#### Normalisasi

Pembahasan lengkap ada di [`eerd/normalisasi.md`](eerd/normalisasi.md). Ringkasannya:

1. **UNF**: satu nota kertas memuat banyak barang, banyak treatment, dan beberapa pembayaran dalam satu baris.
2. **1NF**: kelompok berulang dipisah menjadi NOTA, BARIS_BARANG, BARIS_TREATMENT, dan BAYAR.
3. **2NF**: di BARIS_TREATMENT dengan kunci (no_nota, no_pasang, jenis), data sepatu hanya bergantung pada (no_nota, no_pasang). Tabel dipecah menjadi ITEM_TREATMENT (per pasang) dan DETAIL_TREATMENT (per jenis treatment).
4. **3NF**: dependensi transitif no_nota → telepon → nama pelanggan dan id_varian → id_artikel → merek, nama, harga dipecah menjadi PELANGGAN, ARTIKEL, dan VARIAN.
5. **BCNF**: semua determinan diperiksa. Dua pelanggaran ditemukan, keduanya atribut turunan: (subtotal, potongan) → total, dan (kas_fisik, kas_seharusnya) → selisih. `selisih` dijadikan generated column, sedangkan `total` dijaga CHECK `transaksi_total_cek` karena total di nota adalah catatan resmi.
6. **4NF**: relasi (artikel, ukuran, warna) melanggar 4NF jika ukuran dan warna saling bebas. Menurut jawaban toko, beda warna adalah artikel lain, jadi warna masuk ke nama artikel dan VARIAN cukup (id_artikel, ukuran).

Pemetaan supertype/subtype memakai dua strategi. PostgreSQL memakai satu tabel per subtype dengan PK bersama, sedangkan Sheets memakai satu tabel dengan discriminator. Pilihan di Sheets adalah denormalisasi fisik yang disengaja, karena setiap sheet adalah satu kali baca lewat API dan JOIN harus ditulis manual.

## 4. Implementasi Database

Semua perintah dijalankan dari folder `src` dengan PostgreSQL 18 lokal. Cara menjalankan ada di [`eerd/README.md`](eerd/README.md).

### 4.1 DDL dan sample data

| File | Isi |
|---|---|
| [`src/db/01_skema.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/01_skema.sql) | 7 tipe ENUM, 27 tabel, PK, FK `ON DELETE RESTRICT`, UNIQUE, CHECK, generated column |
| [`src/db/02_trigger.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/02_trigger.sql) | fungsi `sudah_lunas` dan semua trigger |
| [`src/db/03_view.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/03_view.sql) | 5 view untuk atribut turunan |
| [`src/db/04_seed.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/04_seed.sql) | data contoh fiktif |
| [`src/db/05_keamanan.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/05_keamanan.sql) | role, GRANT, row level security |
| [`src/db/06_prosedur.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/06_prosedur.sql) | stored procedure `tutup_kas_harian` |

Contoh DDL, supertype TRANSAKSI dan subtype hasil pemetaannya:

```sql
CREATE TABLE transaksi (
  id_transaksi   text PRIMARY KEY,
  waktu          timestamp NOT NULL DEFAULT now(),
  id_cabang      text NOT NULL REFERENCES cabang ON DELETE RESTRICT,
  id_pegawai     text NOT NULL REFERENCES pegawai ON DELETE RESTRICT,
  id_pelanggan   text NOT NULL REFERENCES pelanggan ON DELETE RESTRICT,
  is_penjualan   boolean NOT NULL DEFAULT false,
  is_treatment   boolean NOT NULL DEFAULT false,
  subtotal       integer NOT NULL DEFAULT 0,
  potongan       integer NOT NULL DEFAULT 0,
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

CREATE TABLE pre_order (
  id_transaksi  text PRIMARY KEY REFERENCES nota_penjualan ON DELETE RESTRICT,
  waktu_serah   timestamp
);
```

`transaksi_flag_cek` menegakkan completeness total: setiap nota minimal penjualan atau treatment. Overlapping dibolehkan karena kedua flag boleh bernilai `true`.

Data contoh di `04_seed.sql` seluruhnya karangan: dua cabang, empat pegawai, dua pelanggan, satu pemasok, tiga artikel, tiga jenis treatment, dan empat nota (penjualan biasa, treatment, Pre-Order, dan nota overlapping). Nama memakai pola "Pelanggan Satu" dan "Staf Semarang", telepon memakai pola 0812-0000-NNNN, dan PIN contoh di-hash dengan SHA-256 dan salt. Data pelanggan dan stok asli toko tidak ada di repo ini.

### 4.2 Stored Procedures & Triggers

Trigger dipakai untuk aturan yang tidak bisa diungkapkan dengan CHECK atau FK.

| Objek | Jenis | Business rule | Fungsi |
|---|---|---|---|
| `cek_subtype_pihak`, `cek_subtype_pegawai`, `cek_subtype_transaksi`, `cek_subtype_mutasi` | constraint trigger, `DEFERRABLE INITIALLY DEFERRED` | BR-102, hierarki EERD | Discriminator harus cocok dengan baris di tabel subtype. Dijalankan saat COMMIT karena baris supertype dan subtype ditulis dengan dua perintah. |
| `tolak_stok_minus` | BEFORE INSERT `mutasi_stok` | BR-302 | Menolak mutasi yang membuat stok minus. `pg_advisory_xact_lock` per (varian, cabang) membuat dua kasir yang menjual barang terakhir bersamaan berjalan bergiliran. |
| `catat_jual` | AFTER INSERT `detail_penjualan` | BR-303, BR-307 | Menulis mutasi jual atau tukar secara otomatis. Menolak barang tukar yang bukan varian pembelian atau melebihi jumlah beli. |
| `serah_po` | BEFORE UPDATE `pre_order.waktu_serah` | BR-502 | Serah Pre-Order hanya jika lunas dan hanya sekali, lalu mengurangi stok. |
| `cek_dp_po` | BEFORE INSERT `pembayaran` | BR-502 | Pembayaran pertama Pre-Order harus tepat 50% (dibulatkan ke atas) atau lunas. |
| `tolak_ubah_ledger` | BEFORE UPDATE, DELETE, TRUNCATE `mutasi_stok` | BR-308 | Ledger stok hanya boleh ditambah. |
| `cek_status_treatment` | BEFORE UPDATE `item_treatment.status` | BR-403 | Status maju satu langkah. Mundur hanya untuk anggota role `endar_pengelola`. Status diambil hanya jika nota lunas. |
| `catat_audit` | AFTER UPDATE, DELETE pada 5 tabel, `SECURITY DEFINER` | T-3 | Menyimpan `to_jsonb(OLD)` dan `to_jsonb(NEW)` ke `audit_log`. |
| `sudah_lunas(id)` | stored function | BR-403, BR-502 | `true` jika jumlah pembayaran sudah menutup total nota. Dipakai `serah_po` dan `cek_status_treatment`. |
| `tutup_kas_harian(cabang, tanggal, kas_fisik, pegawai)` | stored procedure | BR-602, BR-605 | Mengambil kas seharusnya dari `v_daily_settlement`, lalu menyimpan tutup kas. Berjalan dengan hak pemanggil sehingga kasir hanya bisa menutup kas cabangnya. |

Contoh trigger, penolakan stok minus:

```sql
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
```

Contoh stored procedure:

```sql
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
```

Hak akses ([`05_keamanan.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/05_keamanan.sql)) memakai prinsip least privilege. `endar_kasir` boleh membaca katalog dan mencatat transaksi, tetapi tidak boleh DELETE, tidak boleh mengubah harga, dan tidak boleh membaca `pin_hash`. `endar_pengelola` boleh membaca dan mengubah semua data, tetapi juga tidak boleh DELETE karena riwayat harus tetap ada. Row level security membatasi kasir pada cabang di `app.cabang`; jika `app.cabang` tidak diisi, kasir tidak melihat baris apa pun.

### 4.3 Query

Query ada di [`src/db/query.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/query.sql). Hasil di bawah adalah keluaran nyata dari data contoh setelah `npm run db:muat`. Nota berstatus batal tidak dihitung.

**Q1. Stok per varian per cabang (BR-302).** Stok dihitung dari ledger, tidak disimpan. Stok NEW BALANCE di CB2 masih 2 karena barang Pre-Order belum diserahkan.

![Hasil Q1](img/query/Q1.png)

**Q2. Penjualan produk per merek per bulan (BR-603).** Omzet Pre-Order dihitung saat nota dibuat, bukan saat barang diserahkan.

![Hasil Q2](img/query/Q2.png)

**Q3. Treatment per kategori per bulan (BR-603).**

![Hasil Q3](img/query/Q3.png)

**Q4. Pengeluaran per cabang per bulan (BR-603).** Kolom `belum_disetujui` menunjukkan pengeluaran yang belum disetujui pengelola.

![Hasil Q4](img/query/Q4.png)

**Q5. Kehadiran pegawai per bulan (BR-603).**

![Hasil Q5](img/query/Q5.png)

**Q6. Pendapatan bersih bulanan (BR-604).** Rp1.700.000 + Rp70.000 - Rp665.000 = Rp1.105.000.

![Hasil Q6](img/query/Q6.png)

**Q7. Rekap harian per cabang dan metode bayar (BR-602).** Pengeluaran Rp650.000 di CB2 tidak mengurangi kas laci karena di atas batas Rp500.000 (dibayar owner lewat transfer).

![Hasil Q7](img/query/Q7.png)

**Q8. Status nota treatment dan status bayar (BR-403, BR-404).**

![Hasil Q8](img/query/Q8.png)

### 4.4 Pengujian

Pengujian dilakukan dengan dua cara.

1. **Tes otomatis.** `npm run test:db` membuat database sementara, memuat semua file SQL, lalu menjalankan 7 file tes di [`src/db/tes/`](https://github.com/selfproclaimengineer/Project-Database-UKSW/tree/main/src/db/tes). Setiap file berjalan dalam transaksi yang di-ROLLBACK. Helper `pg_temp.harus_gagal` memastikan perintah yang melanggar aturan benar-benar ditolak dengan pesan galat yang diharapkan. Jika perintah itu lolos, tes gagal. Selain itu, `npm test` menjalankan 58 tes untuk backend Apps Script yang dipakai toko.
2. **Skenario per business rule.** [`src/db/bukti_uji.sql`](https://github.com/selfproclaimengineer/Project-Database-UKSW/blob/main/src/db/bukti_uji.sql) berisi 24 skenario, masing-masing dalam transaksi yang di-ROLLBACK. Hasilnya ditampilkan di bawah.

Gambar hasil uji adalah keluaran terminal psql dan npm yang dijalankan pada 2 Desember 2026, lalu digambar ulang menjadi PNG dengan warna: perintah biru, hasil putih, galat merah. Isi teksnya tidak diubah.

![Hasil tes otomatis](img/uji/runner.png)

Gambar 5. Semua tes otomatis lulus: 7 file tes SQL dan 58 tes backend.

| Uji | Business rule | Skenario | Hasil yang diharapkan | Hasil | Kesimpulan |
|---|---|---|---|---|---|
| U01 | BR-101, BR-202 | Mendaftarkan pelanggan baru dengan telepon milik PL0001 | ditolak | `pihak_telepon_key` | berhasil |
| U02 | BR-102, BR-105 | Kasir CB1 membaca nota, lalu membuat nota untuk CB2 | hanya nota CB1 terlihat; nota CB2 ditolak | 3 nota CB1; galat row-level security | berhasil |
| U03 | BR-102 | Kasir mengubah harga artikel | ditolak | `permission denied for table artikel` | berhasil |
| U04 | BR-103 | Absen kedua untuk pegawai dan tanggal yang sama | ditolak | `absensi_pegawai_tanggal_key` | berhasil |
| U05 | BR-104 | Nota tanpa `id_pegawai` | ditolak | not-null `id_pegawai` | berhasil |
| U06 | BR-301 | Varian kedua untuk artikel AR0001 ukuran 42 | ditolak | `varian_artikel_ukuran_key` | berhasil |
| U07 | BR-302, BR-303 | Jual 2 dari stok 5, lalu jual 4 lagi | stok turun menjadi 3; penjualan kedua ditolak | stok 3; `stok tidak cukup` | berhasil |
| U08 | BR-304 | Mutasi `restock` tanpa baris RESTOCK | ditolak saat constraint dicek | `subtype mutasi tidak cocok` | berhasil |
| U09 | BR-305 | Opname tanpa alasan | ditolak | not-null `alasan` | berhasil |
| U10 | BR-306, BR-308 | Transfer 2 unit CB1 ke CB2, lalu mengubah ledger | stok CB1 16, CB2 2; perubahan ledger ditolak | sesuai; `append-only` | berhasil |
| U11 | BR-307 | Menukar varian yang bukan varian pembelian | ditolak | `barang tukar harus varian VR0002` | berhasil |
| U12 | BR-401 | Jenis treatment berkategori "Express" | ditolak | nilai ENUM tidak valid | berhasil |
| U13 | BR-402 | Menambah Reglue ke pasang yang sudah Deep Cleaning, lalu Reglue lagi | tambahan pertama diterima, kedua ditolak | 2 treatment; `detail_treatment_item_jenis_key` | berhasil |
| U14 | BR-403 | Status diterima langsung menjadi selesai | ditolak | `status harus maju satu langkah` | berhasil |
| U15 | BR-403 | Status diambil saat nota belum dibayar | ditolak | `nota belum lunas` | berhasil |
| U16 | BR-404 | Satu-satunya pasang di nota menjadi selesai | status nota menjadi ready_to_contact | proses, lalu ready_to_contact | berhasil |
| U17 | BR-501 | Bayar dengan metode "kartu_kredit" | ditolak | nilai ENUM tidak valid | berhasil |
| U18 | BR-502 | DP Rp500.000 untuk Pre-Order Rp1.200.000 | ditolak | `DP Pre-Order harus 600000` | berhasil |
| U19 | BR-502 | Serah Pre-Order yang baru dibayar DP | ditolak | `belum lunas` | berhasil |
| U20 | BR-502 | Pelunasan, lalu serah Pre-Order | diterima, stok VR0003 di CB2 turun dari 2 menjadi 1 | stok 1 | berhasil |
| U21 | BR-503 | Potongan Rp600.000 untuk harga jual Rp500.000 | ditolak | `artikel_potongan_cek` | berhasil |
| U22 | BR-601 | Kasir mengisi `disetujui_oleh` pada pengeluarannya | ditolak | `permission denied` | berhasil |
| U23 | BR-602, BR-605 | `CALL tutup_kas_harian` dua kali untuk cabang dan tanggal yang sama | pertama tersimpan dengan selisih, kedua ditolak | selisih 5000; `tutup_kas_pkey` | berhasil |
| U24 | T-1 | Formulir dengan `id_permintaan` yang sama dikirim dua kali | kiriman kedua ditolak | `transaksi_id_permintaan_key` | berhasil |

Dari 24 skenario, 22 adalah skenario negatif (data yang melanggar harus ditolak). U16 dan U20 adalah skenario positif yang memeriksa hasil turunan.

![U01](img/uji/U01.png)
![U02](img/uji/U02.png)
![U03](img/uji/U03.png)
![U04](img/uji/U04.png)
![U05](img/uji/U05.png)
![U06](img/uji/U06.png)
![U07](img/uji/U07.png)
![U08](img/uji/U08.png)
![U09](img/uji/U09.png)
![U10](img/uji/U10.png)
![U11](img/uji/U11.png)
![U12](img/uji/U12.png)
![U13](img/uji/U13.png)
![U14](img/uji/U14.png)
![U15](img/uji/U15.png)
![U16](img/uji/U16.png)
![U17](img/uji/U17.png)
![U18](img/uji/U18.png)
![U19](img/uji/U19.png)
![U20](img/uji/U20.png)
![U21](img/uji/U21.png)
![U22](img/uji/U22.png)
![U23](img/uji/U23.png)
![U24](img/uji/U24.png)

---

## 5. Evaluasi

### 5.1 Kendala dan Penyelesaian

| Kendala | Penyelesaian |
|---|---|
| Google Sheets tidak punya PK, FK, CHECK, trigger, dan transaksi. | Semua tulisan lewat satu API Apps Script yang memvalidasi data sebelum menulis. `LockService` menjalankan tulisan satu per satu sehingga dua HP tidak bisa menjual barang terakhir bersamaan. Aturan yang sama dibuat dan diuji di PostgreSQL agar fitur DBMS bisa ditunjukkan. |
| Tidak ada rollback di Sheets. Aksi yang gagal di tengah bisa meninggalkan data setengah jadi. | Pola cek semua dulu, baru tulis: seluruh baris divalidasi sebelum baris pertama ditulis (misalnya restock banyak ukuran sekaligus). |
| Satu aksi di HP butuh sekitar 4 detik. Batas bawah satu request Apps Script terukur 1,5 sampai 2,5 detik. | Cache tabel bersama dicoba, tetapi terasa lebih lambat karena pegawai bergantian menulis dan membaca sehingga cache jarang terpakai. Perubahan itu dibatalkan. Layar stok diubah menjadi pencarian dulu agar data yang dimuat lebih sedikit. |
| Kelompok tidak bisa bertanya langsung ke store manager setiap saat. | Pertanyaan disusun dalam dua versi dengan nomor sama. Jika tidak dijawab, dipakai asumsi default yang dicatat. |
| Stok awal berasal dari file stok opname yang formatnya tidak seragam. | Skrip konversi membaca file per cabang dan menandai baris yang perlu dicek. Impor menghasilkan 636 artikel dan 889 varian; 132 artikel belum punya harga dan dilengkapi lewat aplikasi. |
| Dua pegawai memakai iPhone, sedangkan biaya Apple Developer tidak tersedia. | Kode aplikasi yang sama dibangun sebagai web app dan dipasang lewat "Add to Home Screen". |

### 5.2 Keterbatasan dan Pengembangan Lanjutan

Keterbatasan:

- Siapa pun yang punya akses edit ke spreadsheet bisa menyunting sheet langsung dan melewati semua aturan API. Akses edit dibatasi untuk owner, tetapi protected range belum dipasang.
- Idempotency key (T-1) baru ada di referensi PostgreSQL. Di sistem Sheets, klik ganda yang lolos dari antarmuka masih bisa membuat dua nota.
- Lock global di Apps Script membuat semua tulisan berjalan bergiliran. Ini aman untuk delapan pegawai, tetapi tidak cocok untuk volume yang jauh lebih besar.
- Pendapatan bersih (BR-604) belum memperhitungkan harga pokok barang, walaupun `harga_beli` sudah dicatat di restock.
- Program reward (BR-203) ditunda.

Pengembangan lanjutan:

- Memindahkan penyimpanan ke PostgreSQL (misalnya layanan terkelola) dengan skema `src/db/` jika volume transaksi naik. Skema, trigger, dan tesnya sudah siap.
- Menambahkan idempotency key dan protected range di sistem Sheets.
- Laporan laba kotor memakai `harga_beli` dari restock.

---

## 6. Pembagian Tugas

| Anggota | Tanggung Jawab |
|---|---|
| C. Dionisius Utomo | [PERLU DATA] |
| Gracia Riyanto | [PERLU DATA] |
| Sheren Austrin P. | [PERLU DATA] |
| Putri Datumikan S. | [PERLU DATA] |
