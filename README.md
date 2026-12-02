# Project Database UKSW: Sistem Internal Endar Footwear

Project mata kuliah Basis Data (CE613). Basis data dan aplikasi internal untuk toko sepatu dan jasa cuci sepatu Endar Footwear / Endar Treatments, cabang Semarang dan Salatiga.

| | |
|---|---|
| Laporan | [`docs/index.md`](docs/index.md) |
| Dokumentasi aplikasi | [`docs/aplikasi.md`](docs/aplikasi.md) |
| EERD | [`docs/eerd/`](docs/eerd/) (draw.io dan PNG), normalisasi, pemetaan ke Google Sheets |
| Presentasi | [`docs/presentasi/endar-eerd.pptx`](docs/presentasi/endar-eerd.pptx) |
| Source code | [`src/`](src/) |

## Isi `src/`

| Folder | Isi |
|---|---|
| `src/db` | PostgreSQL 18: skema, trigger, view, data contoh, hak akses, stored procedure, query, skenario uji, tes |
| `src/backend` | API Google Apps Script di atas Google Sheets, beserta tesnya |
| `src/app` | aplikasi Expo (React Native) untuk Android dan iPhone |
| `src/scripts` | pembangkit dan pengekspor diagram EERD |

## Menjalankan tes

```bash
cd src
npm test           # tes backend
npm run test:db    # tes PostgreSQL (butuh PostgreSQL 18 lokal dan pgpass.conf)
```

## Anggota (Kelompok Sepatu Super)

| Nama | NIM |
|---|---|
| C. Dionisius Utomo | 622024004 |
| Gracia Riyanto | 622024006 |
| Sheren Austrin P. | 622024018 |
| Putri Datumikan S. | 622024020 |

Semua data di repo ini adalah data contoh karangan. Data pelanggan dan stok asli toko tidak disimpan di sini.
