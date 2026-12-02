# EERD dan referensi PostgreSQL

| File | Isi |
|---|---|
| `eerd.drawio` | EERD (notasi Hoffer), 4 halaman: EERD utuh, hierarki PIHAK, TRANSAKSI, MUTASI_STOK |
| `png/` | ekspor PNG keempat halaman, dipakai di slide |
| `normalisasi.md` | UNF sampai 3NF dari nota tiruan, dependensi fungsional dan BCNF per relasi, 4NF (BR-301), strategi pemetaan supertype/subtype |
| `pemetaan-sheets.md` | setiap fitur DBMS di `db/` beserta penegakannya di Apps Script (`backend/src`) |
| `../../src/db/01_skema.sql` | tipe ENUM, tabel, PK, FK, UNIQUE, CHECK |
| `../../src/db/02_trigger.sql` | integritas subtype, ledger stok, DP dan serah PO, status treatment, audit |
| `../../src/db/03_view.sql` | atribut turunan sebagai view |
| `../../src/db/04_seed.sql` | data contoh karangan |
| `../../src/db/05_keamanan.sql` | role `endar_kasir`, `endar_pengelola`, row level security |
| `../../src/db/06_prosedur.sql` | stored procedure `tutup_kas_harian` (BR-602) |
| `../../src/db/query.sql` | query rekap bulanan dan pendapatan bersih (BR-603, BR-604) |
| `../../src/db/bukti_uji.sql` | skenario uji per business rule untuk laporan, semua di-ROLLBACK |
| `../../src/db/tes/` | tes SQL; setiap file berjalan dalam transaksi yang di-ROLLBACK |

## Menjalankan tes database

Butuh PostgreSQL 18 lokal dan `pgpass.conf` milik sendiri (psql dipanggil dengan `-w`, tidak pernah meminta password).

```
cd src
npm run test:db
```

Runner `db/uji.js` membuat database sementara `endar_uji`, memuat `01` sampai `06`, menjalankan setiap `db/tes/[1-9]*.sql`, mencetak `LULUS` atau `GAGAL` per file, lalu menghapus database itu. Keluar dengan kode 1 jika ada yang gagal. Lokasi psql bisa diganti dengan variabel lingkungan `PSQL`.

## Database untuk demo

```
cd src
npm run db:muat
psql -h localhost -U postgres -d endar_demo
```

`db:muat` menghapus lalu membuat ulang database `endar_demo` dari file yang sama dan membiarkannya tetap ada.

## Membangun ulang diagram

Jalankan dari root repo:

```
python src/scripts/eerd.py            # menulis docs/eerd/eerd.drawio dan memeriksa isinya
bash src/scripts/ekspor_eerd.sh     # mengekspor PNG lewat draw.io desktop
```
