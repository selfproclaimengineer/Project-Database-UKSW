# Pertanyaan untuk Store Manager — Aplikasi Toko

Halo! Kami sedang membuat aplikasi untuk toko: absensi, stok, penjualan, cuci sepatu, pengeluaran, dan laporan. Aplikasi ini bisa dibuka dari HP masing-masing pegawai, dan semua datanya tersimpan di satu Google Spreadsheet.

Supaya aplikasinya sesuai kebiasaan toko, kami butuh jawaban atas pertanyaan di bawah. Cara menjawab:

- Cukup tulis nomor pertanyaan dan jawabannya, boleh singkat.
- Kalau ada pilihan, pilih salah satu atau tulis jawaban sendiri.
- Setiap pertanyaan punya **"Kalau belum dijawab"**. Artinya, kalau jawabannya belum ada, kami pakai cara itu dulu dan bisa diubah nanti.
- Pertanyaan bertanda **(PENTING)** perlu dijawab dulu karena kami tidak bisa menebaknya.

Waktu kerja kami 1 bulan, jadi kami kerjakan bertahap:

- Minggu 1: pegawai dan absensi (bagian A dan F).
- Minggu 2: stok barang (bagian B).
- Minggu 2–3: pengeluaran harian (bagian C).
- Minggu 3: penjualan dan Pre-Order (bagian D).
- Minggu 3–4: cuci sepatu dan reward (bagian E).
- Minggu 4: laporan bulanan dan uji coba di toko.

Mohon dahulukan menjawab bagian **A dan F**, lalu bagian lain menyusul.

---

## A. Pegawai dan Absensi

**A1 (PENTING). Siapa saja yang memakai aplikasi?**
Semua pegawai wajib absen. Apakah pegawai bagian cuci sepatu juga punya akun sendiri, untuk absen dan mengubah status cucian?
Kalau belum dijawab: ada tiga jenis akun.
- Owner: bisa melihat semua, termasuk laporan keuangan.
- Admin/Kasir: penjualan, cuci sepatu, pengeluaran, absensi.
- Staf: hanya absen dan mengubah status cucian.

**A2. Apakah Store Manager dan akuntan memakai akun yang sama hak aksesnya dengan Owner?**
Kalau belum dijawab: ya, sama-sama bisa melihat semua laporan.

**A3. Apakah ada jam masuk tetap atau shift? Apakah perlu tanda "terlambat"?**
Kalau belum dijawab: tidak ada shift. Aplikasi hanya mencatat jam datang dan jam pulang.

**A4. Apakah absen harus dilakukan di toko?**
Ini untuk mencegah titip absen. Pilihan:
- (a) Bebas dari mana saja.
- (b) Harus berada di sekitar toko (pakai lokasi HP).
- (c) Absen hanya dari HP admin.
Kalau belum dijawab: (a). Jamnya tetap diambil dari internet, bukan dari jam HP, supaya tidak bisa diakali.

**A5. Kalau pegawai lupa absen pulang, siapa yang boleh membetulkan?**
Kalau belum dijawab: hanya Owner. Catatan lama tetap tersimpan dan perubahannya tercatat beserta alasannya.

**A6. Selain "hadir", apakah perlu mencatat izin, sakit, cuti, atau tidak masuk tanpa kabar?**
Kalau belum dijawab: hanya mencatat hadir. Hari tanpa absen dianggap tidak masuk.

**A7. Kalau ada pegawai yang berhenti kerja, datanya tetap disimpan?**
Kalau belum dijawab: ya, disimpan tapi akunnya dinonaktifkan. Riwayat transaksinya tetap terbaca.

## B. Stok Barang

**B1 (PENTING). Apa bedanya "Merek" dan "Artikel"?**
Mohon beri satu contoh nyata. Misalnya: merek "Nike", artikel "Air Force 1", lalu ukuran 42 warna putih.
Kalau belum dijawab: merek ditulis sebagai bagian dari artikel.

**B2. Apakah harga bisa beda untuk ukuran atau warna berbeda dari sepatu yang sama?**
Kalau belum dijawab: harga bisa diatur per ukuran dan warna, tapi biasanya diisi sama.

**B3 (PENTING). Saat barang datang dari supplier, apakah harga belinya (modal) dicatat?**
Perlu juga mencatat nama supplier?
Ini penting untuk menghitung untung yang sebenarnya (lihat C4).
Kalau belum dijawab: harga beli per pasang dan nama supplier ikut dicatat.

**B4. Apakah barang sudah punya kode atau barcode? Perlu scan barcode pakai kamera HP?**
Kalau belum dijawab: aplikasi membuat kode sendiri, tanpa scan barcode.

**B5. Kira-kira ada berapa jenis sepatu, termasuk semua ukuran dan warna? Berapa transaksi per hari?**
Kalau belum dijawab: kurang dari 500 jenis, kurang dari 100 transaksi per hari.

**B6. Apakah stok gudang dan stok toko dihitung terpisah?**
Kalau belum dijawab: digabung jadi satu.

**B7. Selain terjual, barang datang, dan cek stok, apa lagi yang bisa membuat stok berubah?**
Contoh: dikembalikan ke supplier, rusak, tukar ukuran, dikembalikan pembeli.
Kalau belum dijawab: dicatat lewat cek stok dengan keterangan.

**B8. Cek stok fisik (stok opname) biasanya berapa kali, dan siapa yang melakukannya?**
Kalau ada selisih, alasannya dipilih dari daftar (hilang, rusak, salah catat) atau ditulis bebas?
Kalau belum dijawab: kapan saja oleh admin. Alasan dipilih dari daftar, ditambah catatan bila perlu.

**B9. Apakah toko juga menjual barang selain sepatu?**
Contoh: pembersih sepatu, kaos kaki, tali sepatu.
Kalau belum dijawab: bisa dimasukkan juga, ukuran dan warna boleh kosong.

**B10. Bolehkah kami melihat spreadsheet stok yang dipakai sekarang?**
Angkanya boleh disamarkan. Ini supaya data lama bisa dipindahkan ke aplikasi.

## C. Pengeluaran dan Laporan Uang

**C1. Siapa yang boleh mencatat pengeluaran? Perlu foto struk? Perlu persetujuan dulu?**
Kalau belum dijawab: admin dan Owner boleh mencatat, tanpa foto, tanpa persetujuan.

**C2. Apakah pengeluaran perlu dikelompokkan?**
Contoh kelompok: air minum, bahan cuci, kebersihan, alat tulis. Dengan begitu laporan bisa menunjukkan uang paling banyak keluar untuk apa.
Kalau belum dijawab: ya, dengan daftar kelompok yang bisa ditambah oleh Owner.

**C3. Apakah pengeluaran harian diambil dari uang tunai di laci kasir?**
Apakah perlu cocokkan uang di laci dengan catatan aplikasi setiap tutup toko?
Kalau belum dijawab: aplikasi menghitung uang tunai yang seharusnya ada. Admin mengisi uang yang benar-benar ada, lalu aplikasi menunjukkan selisihnya.

**C4 (PENTING). Cara menghitung untung bulanan.**
Rumus sekarang: penjualan barang + pendapatan cuci − pengeluaran harian.
Rumus ini belum mengurangi modal beli sepatu, gaji, sewa, dan listrik. Jadi hasilnya lebih besar dari untung yang sebenarnya.
Apakah modal beli sepatu perlu dikurangkan? Apakah gaji, sewa, dan listrik juga dicatat di aplikasi?
Kalau belum dijawab: laporan menampilkan dua angka, yaitu hasil rumus sekarang dan untung setelah dikurangi modal beli sepatu.

**C5. Uang DP Pre-Order masuk laporan hari apa?**
Pada hari DP dibayar, atau nanti saat pesanan lunas?
Kalau belum dijawab: masuk pada hari uangnya diterima.

**C6. Apakah admin boleh melihat rekap uang hari ini?**
Kalau belum dijawab: admin hanya melihat rekap hari ini. Laporan bulanan dan untung hanya untuk Owner.

## D. Penjualan dan Pre-Order

**D1 (PENTING). Barang Pre-Order itu barang apa?**
Sepatu yang biasa dijual tapi sedang habis, atau sepatu yang dipesan khusus dari supplier?
Kalau belum dijawab: barang PO tetap didaftarkan sebagai barang biasa. Saat barang datang dicatat sebagai barang masuk, dan stok berkurang saat lunas dan diserahkan.

**D2. Apakah DP dan pelunasan boleh dibayar dengan cara berbeda? Boleh dicicil lebih dari dua kali?**
Contoh: DP tunai, pelunasan transfer.
Kalau belum dijawab: boleh beda cara dan boleh dicicil. Pesanan dianggap lunas saat jumlahnya sudah penuh.

**D3. Kalau pembeli batal Pre-Order, DP-nya dikembalikan atau hangus?**
Kalau belum dijawab: pesanan ditandai batal, dan urusan DP dicatat oleh Owner.

**D4 (PENTING). Bagaimana aturan diskon?**
Diskonnya berupa persen atau potongan rupiah? Untuk satu barang atau satu nota? Cara persetujuan Manajemen:
- (a) Owner membuat daftar diskon resmi, kasir tinggal memilih.
- (b) Kasir mengajukan, lalu Owner menyetujui dari HP-nya saat itu juga.
- (c) Kasir meminta Owner mengetik PIN di HP kasir.
Kalau belum dijawab: (a).

**D5. Siapa saja Manajemen yang menyetujui diskon? Apakah Manajemen yang dimaksud adalah Owner?**
Kalau belum dijawab: Manajemen memakai akun Owner.

**D6. Untuk QRIS dan transfer, perlu mencatat bank atau nomor bukti transfer?**
Kalau belum dijawab: tidak perlu, cukup cara bayarnya.

**D7. Nota untuk pembeli mau seperti apa?**
Dicetak dengan printer kecil, atau cukup dikirim lewat WhatsApp?
Kalau belum dijawab: dikirim lewat WhatsApp, tanpa printer.

**D8. Untuk pembelian sepatu biasa (bukan PO), apakah nama dan nomor pembeli wajib diisi?**
Kalau belum dijawab: tidak wajib.

**D9. Apakah sering ada tukar ukuran atau pengembalian barang? Ada batas harinya?**
Kalau belum dijawab: dicatat manual dulu sampai ada aturannya.

## E. Cuci Sepatu dan Reward

**E1. Daftar harga layanan cuci.** (Sudah kami catat dari foto price list. Mohon cek saja: berapa harga Stitching? Harganya tetap?)
Pertanyaan lama:
Apakah Bag Treatment S, M, L, XL harganya beda? Apakah Custom, Repaint, dan Recolor harganya tetap atau tergantung kasus?
Kalau belum dijawab: harga tetap dari daftar. Layanan tertentu boleh diisi harganya oleh kasir.

**E2 (PENTING). Hitungan reward bertambah berdasarkan apa?**
Contoh: satu pelanggan membawa 2 pasang sepatu dalam satu nota. Masing-masing pasang diambil Deep Clean + Reglue. Hitungannya bertambah berapa?
- (a) 1, karena satu nota.
- (b) 2, karena dua pasang.
- (c) 4, karena empat layanan.
Kalau belum dijawab: (b), dihitung per pasang.

**E3. Layanan apa saja yang dihitung untuk reward?**
Semua layanan, atau hanya cuci (Main dan Flash Treatment, tanpa Reglue/Repaint/Recolor)? Apakah cuci gratis ikut menambah hitungan?
Kalau belum dijawab: hanya Main dan Flash Treatment. Cuci gratis tidak ditambah hitungan.

**E4. Reward cuci gratis berlaku untuk layanan apa?**
Layanan apa saja, atau hanya Cleaning biasa?
Kalau belum dijawab: hanya Cleaning biasa.

**E5. Apakah ada pelanggan yang hitungan cucinya sudah berjalan di catatan lama?**
Kalau belum dijawab: semua mulai dari 0. Owner bisa memasukkan hitungan lama secara manual.

**E6. Data pelanggan.**
Sekarang pelanggan dikenali dari nama + nomor HP. Masalahnya, kalau nama diketik beda sedikit ("Budi" dan "Budi S."), satu orang bisa terhitung dua kali.
Bolehkah satu nomor HP dipakai lebih dari satu orang, misalnya satu keluarga? Bolehkah pelanggan ganti nomor?
Kalau belum dijawab: pelanggan dikenali dari nomor HP saja. Nama ditampilkan untuk konfirmasi.

**E7 (PENTING). Status cucian dicatat untuk apa?**
Untuk setiap pasang sepatu, atau untuk setiap layanan di sepatu itu? Contoh: satu pasang sepatu diambil Deep Clean + Reglue. Statusnya satu untuk sepatu itu, atau dua (satu untuk Deep Clean, satu untuk Reglue)?
Kalau belum dijawab: satu status untuk setiap pasang.

**E8. Kalau salah mengubah status, boleh dikembalikan? Siapa yang boleh mengubah status?**
Contoh salah ubah: dari "Selesai" kembali ke "Dalam Pengerjaan".
Kalau belum dijawab: staf dan admin bisa memajukan status. Hanya admin yang bisa mengembalikan.

**E9. Pembayaran cuci kapan?**
Bayar di depan, saat diambil, atau DP dulu?
Kalau belum dijawab: boleh kapan saja, tapi sepatu baru bisa ditandai "Diambil" kalau sudah lunas.

**E10. Kalau semua cucian dalam satu nota selesai, bagaimana pelanggan diberi tahu?**
Admin menghubungi sendiri, atau aplikasi langsung membuka WhatsApp dengan pesan yang sudah tertulis?
Kalau belum dijawab: aplikasi membuka WhatsApp dengan pesan siap kirim.

**E11. Apakah perlu hal-hal berikut?**
- Perkiraan tanggal selesai.
- Foto kondisi sepatu saat diterima (bukti kalau ada komplain).
- Aturan untuk sepatu yang lama tidak diambil.
Kalau belum dijawab: perkiraan tanggal selesai ada, foto tidak ada, aturan sepatu tidak diambil tidak ada.

## F. Umum

**F1 (PENTING). Spreadsheet dan aplikasinya disimpan di akun Google siapa?**
Sebaiknya akun Google milik toko atau Owner, supaya data tetap milik toko setelah pekerjaan kami selesai.

**F2. Ada berapa pegawai? Berapa yang memakai iPhone?**

**F3. Toko buka hari apa saja dan jam berapa? Ada hari libur tetap?**

**F4. Nanti website Owner mau dipakai untuk apa?**
Contoh: menampilkan katalog dan stok, menerima pesanan online, atau melihat laporan.

**F5. Laporan cukup dilihat di aplikasi, atau perlu bisa diunduh sebagai PDF?**
Kalau belum dijawab: dilihat di aplikasi. Owner tetap bisa mengunduh spreadsheet sebagai Excel atau PDF.

**F6 (PENTING). Di nota ada dua alamat: Endar Footwear di Semarang dan Endar Treatments di Salatiga.**
Apakah dua toko ini memakai aplikasi yang sama? Apakah Semarang hanya menjual sepatu dan Salatiga hanya cuci sepatu, atau keduanya melayani dua-duanya? Apakah stok dan uang kas dihitung terpisah per toko?
Kalau belum dijawab: satu aplikasi untuk dua toko, keduanya bisa melayani penjualan dan cuci, stok dan kas dihitung per toko.

Terima kasih!
