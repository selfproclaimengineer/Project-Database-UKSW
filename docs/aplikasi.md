---
title: Dokumentasi Aplikasi
nav_order: 2
---

## 1. Ringkasan

Aplikasi internal Endar Footwear dipakai pegawai di HP untuk mencatat absensi, penjualan, Pre-Order, treatment, stok, pengeluaran, dan tutup kas di dua cabang. Pemilik dan store manager melihat laporan bulanan dari aplikasi yang sama.

### Tech stack

| Bagian | Teknologi | Lokasi |
|---|---|---|
| Aplikasi | Expo (React Native), satu kode untuk Android (APK) dan iPhone (web app, "Add to Home Screen") | `src/app` |
| API | Google Apps Script, satu endpoint `doPost` | `src/backend/src` |
| Penyimpanan yang dipakai toko | Google Sheets, satu sheet per tabel | dibuat oleh fungsi `setup` |
| Referensi basis data | PostgreSQL 18: skema, trigger, view, stored procedure, hak akses, tes | `src/db` |
| Tes | `node --test` untuk backend, runner SQL untuk PostgreSQL | `src/backend/test`, `src/db/tes` |

### Arsitektur

```
HP Android (APK) ──┐
                   ├── HTTPS JSON ──> Google Apps Script ──> Google Sheets
iPhone (web app) ──┘                  - token sesi            (1 sheet = 1 tabel)
                                      - validasi dan constraint
                                      - LockService (tulisan bergiliran)
```

Semua tulisan lewat satu API. API memeriksa token sesi dan peran, memvalidasi data, lalu menulis di dalam `LockService` agar dua HP tidak menulis bersamaan. Penjelasan setiap aturan dan padanannya di PostgreSQL ada di [pemetaan fitur DBMS ke Sheets](eerd/pemetaan-sheets.md).

### Fitur

- Login dengan ID pegawai dan PIN. Lima kali PIN salah mengunci ID selama 15 menit.
- Absensi per shift dengan batas lokasi toko dan penanda terlambat.
- Nota baru: penjualan, Pre-Order dengan uang muka (DP) 50%, treatment dengan satu kartu per pasang sepatu, atau gabungan barang dan treatment dalam satu nota.
- Daftar nota: pelunasan, tukar barang, serah Pre-Order, status treatment, nota sebagai gambar untuk dikirim lewat WhatsApp.
- Stok: pencarian artikel, filter ukuran, ketersediaan, dan harga; restock banyak ukuran sekaligus; opname dengan alasan; transfer antarcabang.
- Pengeluaran harian dengan persetujuan pengelola.
- Tutup kas harian: kas seharusnya, kas fisik, dan selisih.
- Laporan bulanan untuk pengelola: grafik harian, penjualan per merek, treatment per jenis, pengeluaran, dan kehadiran.
- Master data untuk pengelola: pegawai, cabang, artikel, dan jenis treatment.

## 2. Instalasi

Prasyarat:

- Node.js 22 atau lebih baru (`node --test` dengan pola glob).
- PostgreSQL 18 untuk menjalankan referensi basis data dan tesnya. File `pgpass.conf` milik sendiri; runner memanggil `psql -w` sehingga tidak pernah meminta password.
- Akun Google untuk sheet dan Apps Script (produksi).
- Akun Expo untuk membangun APK (produksi).

### Development

```bash
git clone https://github.com/selfproclaimengineer/Project-Database-UKSW.git
cd Project-Database-UKSW/src
cd app && npm install && cd ..
```

Backend dan runner SQL tidak butuh `npm install`; keduanya hanya memakai modul bawaan Node.js.

### Production

1. **Sheet dan API.** Buat Google Sheet kosong, buka **Extensions > Apps Script**, lalu catat script ID-nya. Dari laptop:

   ```bash
   npx @google/clasp login
   cd src/backend/src
   npx @google/clasp clone-script <SCRIPT_ID> --rootDir .
   npx @google/clasp push --force
   ```

   `clone-script` menimpa `appsscript.json`, jadi kembalikan file itu dari git sebelum `push`. File `.clasp.json` yang terbentuk berisi script ID dan tidak perlu di-commit.

2. Di editor Apps Script, jalankan fungsi `setup`. Fungsi ini membuat semua sheet dan akun owner pertama; PIN-nya muncul di log eksekusi.
3. **Deploy > New deployment > Web app**, jalankan sebagai pemilik, akses "Anyone". Salin URL Web App ke `src/app/src/config.js` (ganti `ISI_ID_DEPLOYMENT`). Keamanan data berasal dari token sesi dan peran, bukan dari akun Google.
4. **APK Android** dengan EAS Build:

   ```bash
   cd src/app
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile preview
   ```

5. **Web app untuk iPhone**: `npx expo export -p web` di `src/app`, lalu host folder `dist` di hosting statis (toko memakai Vercel, konfigurasi di `src/app/vercel.json`).

Setelah kode backend berubah: `clasp push`, jalankan `setup` lagi (menambah tabel dan kolom baru), lalu buat versi baru di **Deploy > Manage deployments**. URL Web App tetap sama.

## 3. Menjalankan Aplikasi

### Development

API lokal dengan database di memori, tanpa akun Google:

```bash
cd src
PORT=8790 npm run dev:api        # masuk dengan PG0001 / PIN 123456
```

Di terminal lain:

```bash
cd src/app
EXPO_PUBLIC_API_URL=http://localhost:8790 npx expo start --web
```

Tes:

```bash
cd src
npm test             # 58 tes backend Apps Script
npm run test:db      # skema, trigger, view, prosedur, hak akses di PostgreSQL
npm run db:muat      # membuat database endar_demo berisi data contoh
psql -h localhost -U postgres -d endar_demo -f db/bukti_uji.sql   # skenario uji per business rule
psql -h localhost -U postgres -d endar_demo -f db/query.sql       # query rekap
```

### Production

Pegawai Android memasang APK dari tautan build EAS. Pegawai iPhone membuka URL web app di Safari, lalu **Share > Add to Home Screen**. Pada pemakaian pertama, store manager membuka **Master data > Cabang** di tiap toko dan menekan "Pakai lokasi HP ini" agar absensi hanya bisa dilakukan di dekat toko.

Perubahan tampilan dan logika aplikasi dikirim lewat EAS Update tanpa APK baru:

```bash
cd src/app
npx eas-cli@latest update --channel preview --environment preview --message "isi perubahan"
```

APK baru hanya perlu dibuat untuk perubahan native (izin baru, modul native baru, atau upgrade Expo SDK).

## 4. Panduan Penggunaan

Menu di beranda:

| Menu | Siapa | Kegunaan |
|---|---|---|
| Absen masuk / Absen keluar | semua | Pilih shift (Shift 1 09–17, Shift 2 13–21), lalu absen di dalam radius toko. |
| Nota baru | semua | Isi nama dan telepon pelanggan sekali per nota, tambahkan barang dan/atau pasang sepatu untuk treatment, pilih metode bayar. |
| Daftar nota & treatment | semua | Lunasi nota, tukar barang, serahkan Pre-Order, majukan status treatment, kirim nota lewat WhatsApp. |
| Stok barang | semua | Cari artikel dan lihat stok per ukuran di cabang sendiri. |
| Restock barang masuk | semua | Catat barang masuk untuk beberapa ukuran sekaligus. Harga beli diisi pengelola. |
| Pengeluaran harian | semua | Catat pengeluaran. Pengeluaran staf menunggu persetujuan pengelola. |
| Tutup kas / settlement | semua | Lihat uang masuk per metode bayar dan kas seharusnya, isi kas fisik, lalu tutup kas hari itu. |
| Laporan bulanan | owner, manager | Rekap bulanan per merek, per jenis treatment, pengeluaran, dan kehadiran. |
| Master data | owner, manager | Kelola pegawai, cabang, artikel, potongan harga, dan jenis treatment. |
| Akun & riwayat absen | semua | Ganti PIN dan lihat tabel absensi bulanan sendiri. |

Alur nota treatment:

1. Buka **Nota baru**, isi pelanggan, tambahkan satu kartu per pasang (merek, warna, ukuran, tali), lalu pilih treatment dan harganya.
2. Status awal setiap pasang adalah diterima. Majukan status di **Daftar nota & treatment**: dikerjakan, lalu selesai.
3. Saat semua pasang selesai, nota tampil sebagai "Siap dihubungi". Hubungi pelanggan lewat tombol WhatsApp.
4. Pasang hanya bisa ditandai diambil setelah nota lunas.

Alur Pre-Order:

1. Buat nota dengan pilihan Pre-Order. Pembayaran pertama harus tepat 50% dari total atau langsung lunas.
2. Saat barang datang dan pelanggan melunasi sisa, tekan serah. Stok berkurang pada saat serah.

Jangan mengedit Google Sheet langsung kecuali darurat. Edit manual melewati semua aturan yang dijaga API.
