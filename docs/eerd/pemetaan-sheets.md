# Pemetaan fitur DBMS ke Google Sheets dan Apps Script

> Semua path file di dokumen ini relatif terhadap folder `src/` (misalnya `db/01_skema.sql` berarti `src/db/01_skema.sql`).

Sistem yang berjalan menyimpan data di Google Sheets. Sheets tidak punya PK, FK, CHECK, trigger, transaksi atau hak akses per baris. Setiap aturan yang di PostgreSQL dijaga DBMS, di sistem ini dijaga oleh API Apps Script (`backend/src`). Kolom tengah menunjuk objek di `db/`, kolom kanan menunjuk file dan fungsi nyata di backend.

Prinsip umumnya: semua tulisan lewat `doPost` lalu `jalankan_` (`api.js`). Tidak ada jalan tulis lain yang dipakai aplikasi.

## 1. Kunci dan kendala

| Fitur DBMS | PostgreSQL (`db/`) | Sheets / Apps Script (`backend/src`) |
|---|---|---|
| Primary key | `PRIMARY KEY` di setiap tabel | `tambahBanyak_` (`db.js`) mengisi PK dari `idBanyak_`; kolom pertama `SKEMA` adalah PK |
| Sequence / identity | `mutasi_stok.id_mutasi GENERATED ALWAYS AS IDENTITY` | sheet `_COUNTER`; `idBanyak_` memesan n nomor dengan satu kali tulis |
| Foreign key | `REFERENCES ... ON DELETE RESTRICT` | `wajib_` dan `wajibAktif_` (`db.js`) sebelum menulis; tidak ada aksi hapus, pegawai keluar dinonaktifkan (`aktif = false`) |
| UNIQUE merek + nama | `artikel_merek_nama_key` | `aksiArtikelSimpan_` (`inventori.js`), dibandingkan tanpa membedakan huruf besar |
| UNIQUE artikel + ukuran | `varian_artikel_ukuran_key` | `aksiVarianSimpan_` (`inventori.js`) |
| UNIQUE telepon | `pihak_telepon_key` | `aksiPelangganSimpan_` dengan `normTelepon_` (`transaksi.js`) |
| UNIQUE absen per hari | `absensi_pegawai_tanggal_key` | `aksiAbsenMasuk_` dengan `absensiHariIni_` (`fondasi.js`) |
| Satu tutup kas per cabang per hari | `tutup_kas_pkey` | `aksiTutupKas_` (`keuangan.js`), ID dari `idTutup_` |
| CHECK potongan | `artikel_potongan_cek` | `aksiArtikelSimpan_`: "Potongan tidak boleh lebih dari harga jual" |
| CHECK angka dan teks | `CHECK (harga_jual >= 0)`, `CHECK (nominal > 0)`, NOT NULL | `bulat_`, `teks_` (`db.js`) |
| ENUM | `peran_pegawai`, `metode_bayar`, `status_treatment`, `alasan_opname` | `pilihan_` (`db.js`) dengan daftar `ROLE`, `METODE`, `STATUS_ITEM`, `ALASAN_OPNAME`, `KATEGORI_PRODUK` |
| Generated column | `tutup_kas.selisih` | `aksiTutupKas_` menghitung `fisik - s.kas_seharusnya` lalu menyimpannya |

## 2. Transaksi, konkurensi dan deadlock

| Fitur DBMS | PostgreSQL | Sheets / Apps Script |
|---|---|---|
| Atomisitas (BEGIN/COMMIT) | seluruh nota dalam satu transaksi; gagal di tengah berarti tidak ada yang tersimpan | tidak ada rollback. Polanya cek semua dulu, baru tulis: `siapkanProduk_` dan `validasiPembayaran_` sebelum `tulisNota_`; `aksiRestockBanyak_` memvalidasi semua baris sebelum menulis satu pun |
| Isolasi saat stok terakhir | `pg_advisory_xact_lock` per (varian, cabang) di `tolak_stok_minus` | `LockService.getScriptLock()` di `jalankan_` (`api.js`): semua tulisan berjalan satu per satu, jadi cek-lalu-tulis aman |
| Deadlock | mungkin jika dua transaksi mengunci pasangan yang sama dengan urutan terbalik; PostgreSQL membatalkan satu dengan SQLSTATE 40P01 dan klien mengulang | tidak mungkin karena hanya ada satu kunci global. Biayanya: tulisan tidak bisa paralel. Jika kunci tidak didapat dalam 30 detik, `tryLock(30000)` gagal dengan "Server sibuk, coba lagi" |
| Kirim ganda | `transaksi_id_permintaan_key` (UUID per formulir) | belum ada. Klik ganda yang lolos dari UI bisa membuat dua nota. Dicatat sebagai celah |

## 3. Trigger

| Aturan | PostgreSQL (`02_trigger.sql`) | Sheets / Apps Script |
|---|---|---|
| Stok tidak boleh minus | `tolak_stok_minus` (BEFORE INSERT pada `mutasi_stok`) | `siapkanProduk_` dengan `cekStok`, dan `aksiSerahPo_`, keduanya memakai `stok_` (`inventori.js`) |
| Penjualan mengurangi stok | `catat_jual` (AFTER INSERT pada `detail_penjualan`) | `tulisNota_` memanggil `catatMutasi_` dalam request yang sama |
| Barang tukar sesuai pembelian | `catat_jual` menolak varian lain dan jumlah melebihi pembelian | `aksiTukarBarang_` (`transaksi.js`) |
| Serah Pre-Order hanya jika lunas, sekali saja | `serah_po` | `aksiSerahPo_` (`transaksi.js`) |
| Ledger append-only | `tolak_ubah_ledger` | tidak ada aksi API yang mengubah atau menghapus `MUTASI_STOK`, kecuali `aksiHargaBeliUbah_` yang hanya mengubah `harga_beli` dan diaudit. Pembatalan menulis baris opname pembalik (`aksiTransaksiBatal_`) |
| Status treatment maju satu langkah | `cek_status_treatment` | `aksiItemStatus_` (`transaksi.js`) |
| Audit perubahan | `catat_audit` otomatis untuk setiap UPDATE/DELETE pada tabel yang diaudit | `audit_` (`db.js`) dipanggil eksplisit, misalnya di `aksiArtikelSimpan_`, `aksiHargaBeliUbah_`, `aksiItemStatus_` (saat mundur), `aksiTransaksiBatal_` |
| Integritas supertype/subtype | constraint trigger deferred: `cek_subtype_mutasi`, `cek_subtype_pihak`, `cek_subtype_pegawai`, `cek_subtype_transaksi` | satu sheet per hierarki; `jenis` dan kolom subtype diisi oleh fungsi yang sama (`catatMutasi_`, `tulisNota_`) |

**Mengapa `onEdit` tidak dipakai.** Trigger `onEdit` Apps Script hanya terpicu oleh suntingan manusia di antarmuka Sheets, tidak oleh tulisan dari script (`setValues`). Jadi `onEdit` tidak bisa menggantikan trigger DBMS untuk tulisan API. Sebaliknya, orang yang membuka sheet dan menyunting langsung melewati semua aturan API. Akses edit ke spreadsheet karena itu dibatasi untuk owner. Protected range belum dipasang dan dicatat sebagai celah.

## 4. View dan atribut turunan

| Atribut | PostgreSQL (`03_view.sql`) | Sheets / Apps Script |
|---|---|---|
| Stok | `v_stok` | `stokPerVarian_`, `stok_` (`inventori.js`) |
| Harga akhir | `v_harga_akhir` | `hargaAkhir_` (`inventori.js`) |
| Status bayar | `v_status_bayar` | `statusBayar_` (`transaksi.js`) |
| Status nota treatment | `v_status_nota_treatment` | `statusNota_` (`transaksi.js`) |
| Daily settlement | `v_daily_settlement` | `settlement_` (`keuangan.js`), batas kas `BATAS_KAS` |

Semua dihitung saat diminta dan tidak disimpan, di kedua implementasi.

## 5. Hak akses

| Fitur DBMS | PostgreSQL (`05_keamanan.sql`) | Sheets / Apps Script |
|---|---|---|
| Role dan GRANT | `endar_kasir`, `endar_pengelola`; kasir tanpa UPDATE harga dan tanpa DELETE; `pin_hash` tidak bisa dibaca kasir | `daftarAksi_` (`api.js`) menyebut role yang boleh per aksi (`SEMUA`, `MANAJEMEN`); `sesi_` menolak role lain; `manajemen_` untuk aturan di dalam aksi |
| Row level security per cabang | policy `cabang_sendiri` dengan `app.cabang` | `sesi.id_cabang` dari sheet `SESI` dipakai untuk semua tulisan (`catatMutasi_`, `tulisNota_`) dan untuk menyaring bacaan (`aksiTransaksiDaftar_`) |
| Injeksi | perintah berparameter; `format('%I')` untuk nama tabel | `selSheet_` (`db.js`) memberi apostrof pada teks yang diawali `= + - @` agar tidak dijalankan sebagai rumus |

## 6. Perbedaan skema PostgreSQL terhadap Sheets

- Tidak ada `SESI` dan `_COUNTER`. Sesi adalah urusan aplikasi; nomor urut memakai identity atau PK teks.
- `transaksi.nama_pelanggan` dan `transaksi.telepon` diganti FK `id_pelanggan` (lihat normalisasi bagian 4).
- `pengeluaran.disetujui` (boolean) dihapus; nilainya turunan dari `disetujui_oleh IS NOT NULL`.
- `mutasi_stok.ref`, `harga_beli`, `supplier` dan `alasan` pindah ke tabel subtype (`mutasi_jual`, `tukar`, `restock`, `opname`, `transfer`).
- `item_treatment.deskripsi` dan `diperbarui` dihapus; deskripsi turunan dari merek, warna, ukuran dan tali, waktu perubahan ada di `audit_log`.
- `tutup_kas.id_tutup` dihapus; kuncinya (`id_cabang`, `tanggal`).
- Supertype `pihak` ditambahkan; di Sheets PEGAWAI dan PELANGGAN adalah sheet terpisah.
- `transaksi.is_penjualan` dan `is_treatment` disimpan eksplisit; di Sheets keduanya tersirat dari baris detail.
- `waktu_serah` pindah dari TRANSAKSI ke `pre_order`.
