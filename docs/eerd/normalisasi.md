# Normalisasi Endar Footwear: dari nota kertas sampai BCNF dan 4NF

> Semua path file di dokumen ini relatif terhadap folder `src/` (misalnya `db/01_skema.sql` berarti `src/db/01_skema.sql`).

Dokumen ini menjelaskan mengapa skema `db/01_skema.sql` berbentuk seperti sekarang. Semua contoh data adalah karangan. Foto nota asli di `docs/data-fisik` tidak dipakai karena berisi tulisan tangan pelanggan.

## 1. Bentuk awal: nota kertas (UNF)

Tiruan satu nota kertas toko, dengan data karangan:

| No nota | Tanggal | Cabang | Kasir | Pelanggan | Telepon | Barang | Treatment | Pembayaran |
|---|---|---|---|---|---|---|---|---|
| NT-K-0412 | 03-11-2026 | Semarang | Staf Semarang | Budi Contoh | 0812-0000-0301 | DIADORA Equipe Navy White uk 42, 1 x 450.000; Kaos Kaki Putih, 2 x 25.000 | NIKE putih uk 42: Deep Cleaning 40.000 | DP 300.000 tunai; pelunasan 240.000 QRIS |

Satu sel berisi banyak nilai (kolom Barang, Treatment, Pembayaran). Ini relasi belum ternormalisasi: ada kelompok berulang.

## 2. 1NF: nilai atomik, tanpa kelompok berulang

Setiap kelompok berulang dipindah ke barisnya sendiri dengan kunci gabungan:

- NOTA(<u>no_nota</u>, tanggal, cabang, kasir, nama_pelanggan, telepon)
- BARIS_BARANG(<u>no_nota, no_baris</u>, merek, nama_artikel, ukuran, harga_jual, qty, harga_satuan)
- BARIS_TREATMENT(<u>no_nota, no_pasang, jenis</u>, merek_sepatu, warna, ukuran, harga)
- BAYAR(<u>no_nota, no_bayar</u>, waktu, nominal, metode)

## 3. 2NF: tidak ada dependensi parsial

Di BARIS_TREATMENT, atribut sepatu (merek_sepatu, warna, ukuran) hanya bergantung pada (no_nota, no_pasang), bukan pada seluruh kunci (no_nota, no_pasang, jenis). Satu pasang sepatu yang dicuci dan di-reglue tertulis dua kali. Dekomposisi:

- ITEM_TREATMENT(<u>id_item</u>, id_transaksi, merek, warna, ukuran, status)
- DETAIL_TREATMENT(<u>id_detail</u>, id_item, id_jenis, harga)

Di BARIS_BARANG, merek, nama_artikel, ukuran dan harga_jual bergantung pada barang yang dijual, bukan pada nota. Kunci barang diberi nama `id_varian`, lalu atribut barang dipindah ke VARIAN dan ARTIKEL (langkah 3NF di bawah).

## 4. 3NF: tidak ada dependensi transitif

| Dependensi transitif | Dekomposisi |
|---|---|
| no_nota → telepon → nama_pelanggan | PELANGGAN(id_pelanggan, nama, telepon); TRANSAKSI menyimpan `id_pelanggan` saja |
| id_varian → id_artikel → merek, nama, harga_jual | ARTIKEL(id_artikel, ...) dan VARIAN(id_varian, id_artikel, ukuran) |
| no_nota → kasir → cabang asal kasir | PEGAWAI(id_pihak, ..., id_cabang); TRANSAKSI tetap menyimpan `id_cabang` karena kasir bisa bertugas di cabang lain |

Sheet `TRANSAKSI` di sistem yang berjalan masih menyimpan `nama_pelanggan` dan `telepon`. Itu salinan saat nota dibuat, sengaja dipertahankan untuk nota lama hasil impor yang tidak punya baris pelanggan. Di referensi PostgreSQL kolom itu dihapus dan diganti FK `id_pelanggan`.

## 5. Dependensi fungsional dan BCNF per relasi

Sebuah relasi dalam BCNF jika setiap determinan dari dependensi fungsional non-trivial adalah superkey. Tabel di bawah mencantumkan semua candidate key dan dependensi non-trivial selain yang keluar dari kunci.

| Relasi | Candidate key | Dependensi lain yang diperiksa | BCNF |
|---|---|---|---|
| cabang | id_cabang | (lat, lng, radius_m) adalah atribut komposit lokasi, tidak menentukan atribut lain | ya |
| pihak | id_pihak; telepon (untuk telepon yang terisi) | telepon → id_pihak, dijaga `pihak_telepon_key` | ya |
| pegawai | id_pihak | id_cabang tidak menentukan role atau PIN | ya |
| pengelola, pemasok | id_pihak | tidak ada atribut lain | ya |
| pelanggan | id_pihak | | ya |
| absensi | id_absensi; (id_pegawai, tanggal) | id_cabang tidak ditentukan id_pegawai (absen bisa di cabang lain) | ya |
| artikel | id_artikel; (merek, nama) | kategori dan harga bergantung pada artikel, yaitu pada kunci | ya |
| varian | id_varian; (id_artikel, ukuran) | | ya |
| transaksi | id_transaksi; id_permintaan (jika terisi) | (subtotal, potongan) → total | lihat 5.2 |
| nota_penjualan, nota_treatment, pre_order | id_transaksi | | ya |
| detail_penjualan | id_detail | harga_satuan tidak ditentukan id_varian (harga saat jual, bisa berubah) | ya |
| pembayaran | id_pembayaran | id_transaksi tidak menentukan id_cabang (pelunasan bisa di cabang lain) | ya |
| jenis_treatment | id_jenis; nama | | ya |
| item_treatment | id_item | | ya |
| detail_treatment | id_detail; (id_item, id_jenis) | harga tidak ditentukan id_jenis (`harga_bebas`, harga bisa berubah) | ya |
| mutasi_stok | id_mutasi | | ya |
| restock, opname, transfer | id_mutasi | | ya |
| mutasi_jual, tukar | id_mutasi; id_detail | satu baris jual keluar rak sekali, dijaga `mutasi_jual_id_detail_key` dan `tukar_id_detail_key` | ya |
| pengeluaran | id_pengeluaran | | ya |
| tutup_kas | (id_cabang, tanggal) | (kas_fisik, kas_seharusnya) → selisih | lihat 5.2 |
| audit_log | id_log | | ya |

### 5.1 Relasi dengan lebih dari satu candidate key

- **artikel**: `id_artikel` dan (`merek`, `nama`). Kedua determinan adalah candidate key, jadi BCNF. Constraint `artikel_merek_nama_key` membuat kunci kedua benar-benar dijaga, bukan hanya diklaim.
- **tutup_kas**: di Sheets ada dua candidate key, `id_tutup` dan (`tanggal`, `id_cabang`). `id_tutup` dibuat dari keduanya oleh `idTutup_` (`TK-<tanggal>-<cabang>`), jadi tidak membawa informasi baru. Referensi PostgreSQL memakai kunci komposit saja (`tutup_kas_pkey`), yang juga menjadikan TUTUP_KAS weak entity dari CABANG.
- **detail_treatment**: `id_detail` dan (`id_item`, `id_jenis`). Satu jenis treatment hanya sekali per pasang (`detail_treatment_item_jenis_key`).
- **absensi**: `id_absensi` dan (`id_pegawai`, `tanggal`). Satu absen per pegawai per hari (`absensi_pegawai_tanggal_key`).

### 5.2 Pelanggaran yang ditemukan: atribut turunan

Pemeriksaan menemukan dua dependensi yang determinannya bukan superkey:

1. `transaksi`: (subtotal, potongan) → total, karena total = subtotal - potongan.
2. `tutup_kas`: (kas_fisik, kas_seharusnya) → selisih, karena selisih = kas_fisik - kas_seharusnya.

Keduanya melanggar 3NF dan BCNF secara formal. Dekomposisi biasa, misalnya relasi (subtotal, potongan, total), tidak bermakna karena nilainya hasil hitung, bukan fakta. Penanganan yang dipilih:

- `selisih` dibuat `GENERATED ALWAYS AS (kas_fisik - kas_seharusnya) STORED`. DBMS yang menghitung, aplikasi tidak bisa menulis nilai yang salah, jadi anomali pembaruan tidak mungkin terjadi.
- `total` dijaga CHECK `transaksi_total_cek`. Total tetap disimpan karena total yang tercetak di nota adalah catatan resmi, dan baris yang tidak konsisten ditolak.

Alternatif yang setara secara teori adalah menghapus kedua kolom dan menghitungnya di view.

## 6. 4NF: ukuran dan warna (BR-301)

BR-301 menyebut varian dibedakan oleh ukuran dan warna. Relasi ARTIKEL_VARIAN(artikel, ukuran, warna) hanya melanggar 4NF jika ukuran dan warna saling bebas, yaitu jika ada multivalued dependency artikel ↠ ukuran dan artikel ↠ warna.

**Kasus A, ukuran dan warna saling bebas (melanggar 4NF).** Jika setiap warna tersedia di setiap ukuran:

| artikel | ukuran | warna |
|---|---|---|
| Equipe | 41 | Navy White |
| Equipe | 41 | Black |
| Equipe | 42 | Navy White |
| Equipe | 42 | Black |

Menambah ukuran 43 memaksa dua baris baru, satu per warna. Dekomposisi 4NF: (artikel, ukuran) dan (artikel, warna).

**Kasus B, kombinasi adalah fakta (sudah 4NF).** Toko menjawab bahwa beda warna adalah artikel lain dan stok dicatat per kombinasi. Navy White ada di ukuran 42 sampai 44, Black hanya di 40 sampai 42. Kombinasi ukuran dan warna tidak bisa dibentuk ulang dari dua proyeksi, jadi tidak ada MVD dan relasi sudah 4NF.

**Desain akhir.** Karena warna menentukan artikel, warna masuk ke `nama` ARTIKEL ("Equipe Navy White"), dan VARIAN cukup (`id_artikel`, `ukuran`) dengan kunci `varian_artikel_ukuran_key`. Relasi dengan dua atribut ditambah kunci tidak bisa memuat MVD non-trivial, jadi 4NF.

## 7. Dari EERD ke relasi: dua strategi supertype/subtype

| | Satu tabel per subtype (PostgreSQL) | Satu tabel dengan discriminator (Sheets) |
|---|---|---|
| Bentuk | `mutasi_stok` + `restock`, `opname`, `mutasi_jual`, `transfer`, `tukar`; PK subtype sekaligus FK ke supertype | satu sheet `MUTASI_STOK` dengan kolom `jenis`, `ref`, `harga_beli`, `supplier`, `alasan` |
| NULL | tidak ada; `harga_beli` hanya ada di `restock` | kolom subtype kosong di baris jenis lain |
| Kendala per subtype | FK dan NOT NULL per subtype (`transfer.id_cabang_lawan` wajib) | hanya bisa dicek kode aplikasi |
| Integritas discriminator | constraint trigger `cek_subtype_mutasi` (deferred) | ditulis oleh fungsi yang sama yang mengisi `jenis` (`catatMutasi_`) |
| Biaya baca | butuh JOIN | satu baca sheet |

Sheets memakai satu tabel karena setiap sheet adalah satu kali baca lewat API dan JOIN harus ditulis manual. Pilihan itu adalah denormalisasi fisik yang disengaja. Model konseptual (EERD) tetap sama di kedua implementasi.

Hierarki lain dipetakan dengan cara yang sama:

- PIHAK (overlapping, total) menjadi `pihak` + `pegawai`, `pelanggan`, `pemasok`. Di Sheets, PEGAWAI dan PELANGGAN adalah dua sheet terpisah tanpa supertype, jadi pegawai yang juga pelanggan tercatat dua kali.
- TRANSAKSI (overlapping, total) menjadi `transaksi` + `nota_penjualan`, `nota_treatment`. Di Sheets jenis nota tidak disimpan; jenis itu tersirat dari ada atau tidaknya baris DETAIL_PENJUALAN dan ITEM_TREATMENT.
- NOTA_PENJUALAN ke PRE_ORDER (disjoint, partial) menjadi `pre_order`. Di Sheets cukup kolom `is_po` dan `waktu_serah` di TRANSAKSI.
- PEGAWAI ke PENGELOLA (disjoint, partial) menjadi `pengelola`, sehingga FK `pengeluaran.disetujui_oleh` hanya bisa menunjuk owner atau manager. Di Sheets aturan ini adalah pengecekan role di API.
