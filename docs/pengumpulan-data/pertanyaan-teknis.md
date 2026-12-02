# Pertanyaan Klarifikasi Business Rule — Versi Teknis

Sumber: `BR DATABASE.docx` (BR-101 s.d. BR-604). Dibuat 2026-10-11.
Untuk: tim pengembang dan perantara (teman yang meneruskan ke Store Manager).
Versi bahasa umum untuk Store Manager: `pertanyaan-umum.md` (nomor pertanyaan sama).

## Konteks keputusan arsitektur

- Database: Google Sheets. Satu sheet = satu tabel (relation), baris header = atribut, satu baris = satu record.
- API layer: Google Apps Script (Web App, JSON). Semua constraint (PK unik, FK valid, CHECK stok >= 0) ditegakkan di sini karena spreadsheet tidak punya constraint bawaan, tidak punya transaction, dan tidak punya referential integrity.
- Concurrency: setiap operasi tulis dibungkus `LockService.getScriptLock()` agar cek-lalu-tulis bersifat atomik (mencegah race condition antar-HP).
- Client: Expo (React Native). Android = APK, iPhone = build web (PWA). Online-only.
- Autentikasi: ID Pegawai + PIN, menghasilkan session token.

## Jadwal (kontrak 1 bulan, 2026-10-11 s.d. ±2026-11-10)

| Minggu | Sub-project | Pertanyaan yang memblokir |
|---|---|---|
| 1 | Fondasi: pegawai, login, role, absensi | A1–A7, F1–F3 |
| 2 | Inventori + stock ledger | B1–B10 |
| 2–3 | Keuangan: pengeluaran harian, Daily Settlement | C1–C6 |
| 3 | Penjualan + Pre-Order | D1–D9 |
| 3–4 | Treatment + reward | E1–E11 |
| 4 | Rekap bulanan + laba, uji coba di toko | C4–C6, F4–F5 |

Setiap pertanyaan punya **asumsi default**. Jika jawaban belum datang saat sub-project dimulai, pengembangan memakai default tersebut dan dapat diubah kemudian. Pertanyaan bertanda **[WAJIB]** tidak punya default yang aman.

## Draf ERD (crow's foot, Mermaid)

Draf ini berubah sesuai jawaban. Notasi Mermaid: `||` = tepat satu, `o|` = nol atau satu, `|{` = satu atau banyak, `o{` = nol atau banyak.

```mermaid
erDiagram
    PEGAWAI ||--o{ ABSENSI : mencatat
    PEGAWAI ||--o{ TRANSAKSI : melayani
    PEGAWAI ||--o{ PENGELUARAN : mencatat
    PELANGGAN o|--o{ TRANSAKSI : melakukan
    TRANSAKSI ||--o{ DETAIL_PENJUALAN : berisi
    TRANSAKSI ||--o{ ITEM_TREATMENT : berisi
    TRANSAKSI ||--|{ PEMBAYARAN : dibayar_dengan
    ARTIKEL ||--|{ VARIAN : memiliki
    VARIAN ||--o{ DETAIL_PENJUALAN : dijual_sebagai
    VARIAN ||--o{ MUTASI_STOK : dicatat_di
    ITEM_TREATMENT ||--|{ DETAIL_TREATMENT : mendapat
    JENIS_TREATMENT ||--o{ DETAIL_TREATMENT : dipakai_di
    KATEGORI_TREATMENT ||--|{ JENIS_TREATMENT : mengelompokkan
```

Catatan desain:
- `MUTASI_STOK` adalah stock ledger: setiap penjualan (−), restock (+), dan opname (±, wajib alasan) menulis satu baris. Stok varian = `SUM(qty)`, jadi stok tidak pernah diketik manual (sumber human error saat ini).
- `DETAIL_TREATMENT` adalah associative entity yang memecah relasi M:N antara ITEM_TREATMENT dan JENIS_TREATMENT (BR-402).
- "Out of Stock" (BR-302), jumlah cuci (BR-203), dan status nota "Ready to Contact" (BR-404) diperlakukan sebagai derived attribute (dihitung, tidak disimpan) kecuali jawaban di bawah mengharuskan lain.

---

## A. Pegawai, Role, Absensi (BR-101 s.d. 104)

**A1 [WAJIB]. Siapa saja pengguna aplikasi?** BR-103 mewajibkan semua pegawai absen, tetapi BR-102 hanya mendefinisikan role Admin/Kasir dan Owner. Apakah pegawai bagian cuci juga login (untuk absen dan update status treatment, BR-403)?
Dampak: domain atribut `role` dan matriks hak akses (authorization).
Default: tiga role: `owner`, `admin` (kasir), `staf` (absen + update status treatment saja).

**A2. Apakah Store Manager dan akuntan adalah role terpisah dari Owner?** Mereka yang memeriksa laporan setiap hari.
Default: Store Manager dan akuntan memakai role `owner` (akses laporan penuh).

**A3. Aturan jam kerja.** Ada shift atau jam masuk tetap? Ada definisi terlambat?
Dampak: atribut `jam_masuk_jadwal` atau tabel `SHIFT`; derived attribute `terlambat`.
Default: tidak ada shift dan tidak ada aturan terlambat; hanya mencatat timestamp masuk dan keluar.

**A4. Validasi lokasi absensi.** Apakah absen harus dilakukan di toko (anti titip absen)?
Opsi: tanpa validasi / validasi GPS radius / absen hanya di HP admin.
Default: tanpa validasi; setiap record mencatat timestamp server (bukan jam HP) agar tidak bisa dimanipulasi.

**A5. Koreksi absensi.** Jika pegawai lupa absen keluar, siapa yang boleh mengoreksi? Apakah koreksi perlu dicatat (audit log)?
Default: hanya `owner` boleh mengoreksi; record lama tidak ditimpa, koreksi dicatat sebagai baris baru beserta alasan.

**A6. Status kehadiran selain hadir.** Apakah perlu izin, sakit, cuti, alpha untuk rekap bulanan (BR-603)?
Default: hanya `hadir`; hari tanpa record dianggap tidak hadir.

**A7. Pegawai keluar.** Data pegawai yang resign harus tetap ada karena direferensikan oleh transaksi lama (FK, BR-104).
Default: soft delete (atribut `aktif = FALSE`), bukan hapus baris.

## B. Inventori dan Stok (BR-301 s.d. 305)

**B1 [WAJIB]. Hierarki produk.** BR-301 menyebut "Merek / Artikel". Apakah Merek dan Artikel itu satu entitas, atau dua tingkat (Merek → Artikel → Varian)? Contoh konkret satu artikel?
Dampak: apakah perlu tabel `MEREK` terpisah dengan relasi 1:N ke `ARTIKEL`.
Default: satu tingkat; `ARTIKEL` punya atribut `merek` (teks).

**B2. Harga jual melekat di mana?** Per artikel, atau bisa berbeda per varian (ukuran besar lebih mahal)?
Default: atribut `harga` di `VARIAN` (lebih fleksibel), diisi sama untuk satu artikel.

**B3 [WAJIB]. Harga beli (modal).** Apakah harga beli dicatat saat restock? Data supplier perlu disimpan?
Dampak: tanpa harga beli, laba (BR-604) tidak dapat memperhitungkan HPP (lihat C4). Supplier dapat menjadi entitas `SUPPLIER` dengan relasi 1:N ke restock.
Default: restock mencatat harga beli per unit dan nama supplier sebagai teks.

**B4. Kode barang.** Apakah sudah ada SKU atau barcode? Perlu scan barcode di aplikasi?
Default: SKU dibuat sistem (contoh `ART001-42-HITAM`), tanpa scan barcode.

**B5. Volume data.** Kira-kira berapa artikel dan varian aktif? Berapa transaksi per hari?
Dampak: batas kuota Apps Script dan performa sheet (ribuan baris aman, ratusan ribu perlu arsip).
Default: < 500 varian, < 100 transaksi per hari.

**B6. Lokasi stok.** BR-305 menyebut "gudang/toko". Apakah stok dihitung terpisah per lokasi?
Dampak: atribut `lokasi` di `MUTASI_STOK` dan fitur transfer antar-lokasi.
Default: satu lokasi.

**B7. Penyebab perubahan stok lain.** Selain jual, restock, dan opname: apakah ada retur ke supplier, barang rusak, tukar ukuran, atau retur dari pelanggan?
Default: hanya jual, restock, opname. Tukar ukuran dicatat sebagai opname dengan alasan.

**B8. Stok opname.** Seberapa sering, dan siapa yang melakukan? Alasan selisih berupa pilihan tetap (hilang, rusak, salah input) atau teks bebas?
Default: kapan saja oleh `admin`; alasan = pilihan tetap + catatan opsional.

**B9. Produk non-sepatu.** Apakah toko juga menjual produk lain (pembersih sepatu, kaos kaki, tali)?
Default: semua produk masuk struktur Artikel/Varian; ukuran dan warna boleh kosong.

**B10. Data stok saat ini.** Mohon salinan spreadsheet stok yang dipakai sekarang (boleh dengan angka disamarkan) untuk merancang migrasi data awal.

## C. Pengeluaran dan Laporan Keuangan (BR-601 s.d. 604)

**C1. Pencatat pengeluaran.** Siapa yang boleh mencatat? Perlu foto struk sebagai bukti? Perlu persetujuan?
Default: `admin` dan `owner` mencatat; tanpa foto; tanpa persetujuan.

**C2. Kategori pengeluaran.** Perlu kategori tetap (air minum, bahan cuci, kebersihan, ATK) untuk rekap per kategori?
Default: kategori tetap yang dapat ditambah oleh `owner` (tabel lookup `KATEGORI_PENGELUARAN`).

**C3. Kas laci (cash drawer).** Apakah pengeluaran harian diambil dari uang tunai di laci? Apakah Daily Settlement perlu membandingkan uang fisik dengan catatan sistem (selisih kas)?
Default: settlement menampilkan tunai masuk − pengeluaran tunai = tunai seharusnya; admin mengisi uang fisik, sistem menampilkan selisih.

**C4 [WAJIB]. Rumus laba (BR-604).** Rumus saat ini = omzet produk + omzet treatment − pengeluaran harian. Rumus ini tidak mengurangi harga beli barang (HPP), gaji, sewa, atau listrik, sehingga hasilnya lebih tepat disebut arus kas operasional, bukan laba bersih. Apakah perlu dikurangi HPP? Apakah gaji, sewa, dan listrik dicatat di sistem?
Default: laporan menampilkan dua angka: (1) rumus BR-604 apa adanya, (2) laba kotor = omzet produk − HPP (jika B3 = ya).

**C5. Basis pengakuan pendapatan.** DP Pre-Order dihitung pada tanggal dibayar (cash basis) atau saat pesanan lunas atau diserahkan (accrual basis)?
Default: cash basis; setiap pembayaran masuk ke settlement pada tanggal dibayar.

**C6. Hak lihat laporan.** Apakah `admin` boleh melihat Daily Settlement? Rekap bulanan hanya untuk `owner` (BR-102)?
Default: admin melihat settlement hari ini saja; rekap bulanan dan laba hanya `owner`.

## D. Penjualan, Pre-Order, Pembayaran (BR-501 s.d. 503)

**D1 [WAJIB]. Barang Pre-Order.** Apakah barang PO adalah artikel yang ada di master data tetapi stoknya habis, atau barang yang dipesan khusus dari supplier? Kapan stok berkurang: saat lunas (BR-303) atau saat barang datang?
Dampak: urutan mutasi stok untuk PO (restock masuk, lalu penjualan keluar).
Default: barang PO terdaftar sebagai varian; saat barang datang dicatat restock; stok berkurang saat status `Fully Paid` dan barang diserahkan.

**D2. Pembayaran bertahap.** Boleh DP dan pelunasan memakai metode berbeda? Boleh lebih dari dua kali bayar?
Dampak: relasi TRANSAKSI 1:N PEMBAYARAN, setiap pembayaran punya `metode` sendiri.
Default: boleh beda metode dan boleh berkali-kali; status `Fully Paid` ketika SUM(pembayaran) >= total.

**D3. Pembatalan PO.** Jika pelanggan batal, DP dikembalikan atau hangus?
Default: status `Dibatalkan`; perlakuan DP dicatat manual oleh `owner`.

**D4 [WAJIB]. Skema diskon (BR-503).** Bentuk diskon: persen, nominal, per item, atau per nota? Persetujuan Manajemen dilakukan bagaimana di aplikasi?
Opsi: (a) Owner membuat daftar diskon resmi, kasir hanya memilih dari daftar; (b) kasir mengajukan, Owner menyetujui realtime di HP; (c) kasir mengisi PIN Owner.
Default: (a), karena paling sederhana dan tidak menahan antrean.

**D5. Siapa "Manajemen" di BR-503?** Apakah Owner, atau ada beberapa orang di Manajemen?
Default: Manajemen = akun `owner`.

**D6. Detail pembayaran non-tunai.** Perlu mencatat bank tujuan atau nomor referensi transfer?
Default: tidak; hanya metode.

**D7. Nota.** Format nomor nota? Perlu cetak struk (printer Bluetooth) atau cukup kirim via WhatsApp?
Default: nomor otomatis `NT-YYYYMMDD-NNN`; nota dikirim via link WhatsApp (`wa.me`), tanpa printer.

**D8. Pelanggan untuk penjualan biasa.** BR-201 mewajibkan data pelanggan hanya untuk treatment dan PO. Untuk penjualan biasa, pelanggan boleh kosong?
Dampak: relasi PELANGGAN–TRANSAKSI opsional (`o|` di ERD), FK `id_pelanggan` boleh NULL.
Default: boleh kosong.

**D9. Tukar ukuran atau retur pelanggan.** Seberapa sering? Aturan batas hari?
Default: ditangani manual (opname dengan alasan) sampai ada aturan.

## E. Treatment dan Program Loyalitas (BR-201 s.d. 203, BR-401 s.d. 404)

**E1 [WAJIB]. Daftar harga treatment.** Mohon price list lengkap. Bag Treatment S/M/L/XL beda harga? Custom, Repaint, dan Recolor harganya tetap atau dinegosiasi per kasus?
Default: harga tetap dari tabel `JENIS_TREATMENT`; jenis tertentu boleh diisi harga manual.

**E2 [WAJIB]. Unit hitungan reward (BR-203).** "+1 setiap layanan cuci" dihitung per nota, per pasang sepatu, atau per jenis treatment? Contoh: satu nota, 2 pasang, masing-masing Deep Clean + Reglue. Bertambah 1, 2, atau 4?
Default: per pasang (per ITEM_TREATMENT).

**E3. Treatment yang dihitung untuk reward.** Semua kategori, atau hanya Main/Flash (tanpa Special seperti Reglue/Repaint)? Apakah treatment gratis ikut menambah hitungan?
Default: hanya Main dan Flash; treatment gratis tidak menambah hitungan.

**E4. Nilai reward.** "1x cuci gratis" berlaku untuk treatment apa saja, atau hanya Cleaning biasa?
Default: hanya Cleaning (harga terendah di Main Treatment).

**E5. Data reward lama.** Apakah ada pelanggan yang sudah punya hitungan cuci di catatan lama dan perlu dibawa ke sistem baru?
Default: semua mulai dari 0; `owner` dapat memasukkan saldo awal manual.

**E6. Identitas pelanggan (BR-202).** Composite key Nama + Telepon rawan duplikasi akibat typo nama. Bolehkah satu nomor telepon dipakai lebih dari satu orang (misalnya keluarga)? Bolehkah pelanggan mengganti nomor?
Default: surrogate key `id_pelanggan` sebagai PK, UNIQUE constraint pada nomor telepon (dinormalisasi `08…`/`+62…`); nama hanya ditampilkan untuk konfirmasi.

**E7 [WAJIB]. Granularitas status (BR-403).** Status pengerjaan melekat per pasang (ITEM_TREATMENT) atau per jenis treatment dalam satu pasang (DETAIL_TREATMENT)?
Default: per pasang.

**E8. Transisi status.** Boleh mundur untuk koreksi (Selesai → Dalam Pengerjaan)? Siapa yang boleh mengubah?
Default: maju satu langkah oleh `staf`/`admin`; mundur hanya `admin`.

**E9. Pembayaran treatment.** Dibayar di depan, saat diambil, atau DP?
Default: boleh kapan saja; status `Diambil` hanya bisa diset jika nota lunas (sejalan dengan BR-502).

**E10. Notifikasi "Ready to Contact" (BR-404).** Admin menghubungi manual, atau aplikasi membuka WhatsApp dengan pesan template otomatis?
Default: tombol yang membuka WhatsApp dengan template (gratis, tanpa WhatsApp Business API).

**E11. Kebutuhan tambahan.** Perlu estimasi tanggal selesai? Foto kondisi sepatu saat diterima (bukti jika ada komplain)? Aturan barang yang lama tidak diambil?
Default: estimasi tanggal selesai = ya; foto = tidak (menambah beban penyimpanan); aturan barang tidak diambil = tidak ada.

## F. Umum

**F1 [WAJIB]. Pemilik akun Google.** Akun Google siapa yang menjadi pemilik spreadsheet dan Apps Script? Disarankan akun milik toko atau Owner, bukan akun pengembang, agar kepemilikan data tetap di toko setelah kontrak selesai.

**F2. Jumlah pengguna.** Berapa pegawai, dan berapa yang memakai iPhone?

**F3. Hari kerja.** Hari dan jam operasional toko? Hari libur?

**F4. Website Owner.** Untuk apa nantinya: katalog yang menampilkan stok, pemesanan online, atau laporan? Ini menentukan data mana yang boleh diekspos ke publik.

**F5. Format ekspor laporan.** Cukup tampilan di aplikasi dan spreadsheet, atau perlu PDF?
Default: tampilan di aplikasi; spreadsheet sendiri sudah bisa diunduh sebagai Excel/PDF oleh Owner.

**F6 [WAJIB]. Dua cabang.** Nota fisik memuat dua alamat: Endar Footwear (Semarang) dan Endar Treatments (Salatiga). Apakah keduanya memakai satu sistem? Apakah Semarang hanya jual sepatu dan Salatiga hanya treatment, atau keduanya melayani dua-duanya? Apakah stok dan kas dihitung per cabang?
Dampak: entitas `CABANG` dan FK `id_cabang` di transaksi, mutasi stok, pengeluaran, absensi.
Default: satu sistem, keduanya bisa melayani dua-duanya, stok dan kas dihitung per cabang.

## Terjawab dari foto nota, buku pembukuan, dan price list (2026-10-12)

- E1: harga dan durasi semua treatment ada di price list (lihat spec §5). Stitching ada di buku pembukuan tetapi tidak ada di price list; harga diisi manual.
- D9: nota mencantumkan "barang yang sudah dibeli tidak dapat dikembalikan".
- E11 (sebagian): nota mencantumkan "pengambilan lebih dari 3 minggu bukan tanggung jawab kami"; sistem memberi peringatan untuk item yang belum diambil lebih dari 21 hari.
