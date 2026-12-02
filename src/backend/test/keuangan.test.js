const test = require('node:test');
const assert = require('node:assert/strict');
const { siapkan } = require('./fake');

function toko() {
  const db = siapkan();
  const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'Adidas', nama: 'Duramo RC', harga_jual: 300000 }, db.owner);
  const v = db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '43.5' }, db.owner);
  db.berhasil('restock', { id_varian: v.id_varian, qty: 5 }, db.owner);
  const p = db.berhasil('pelanggan_simpan', { nama: 'K', telepon: '081234567890' }, db.owner);
  return { db, a, v, p };
}

test('C1/C2/C3: expense has no category; under 500k comes from the cash drawer; shopkeeper entries wait for approval', () => {
  const { db } = toko();
  const staf = db.buatPegawai('staf');
  const kecil = db.berhasil('pengeluaran_tambah', { nominal: 20000, deskripsi: 'Galon' }, staf.token);
  assert.equal(kecil.sumber, 'kas');
  assert.equal(kecil.disetujui, false);
  assert.equal(db.berhasil('pengeluaran_tambah', { nominal: 500000, deskripsi: 'Rak' }, staf.token).sumber, 'transfer_owner');
  assert.equal(db.berhasil('pengeluaran_tambah', { nominal: 10000, deskripsi: 'Plastik' }, db.owner).disetujui, true);
  assert.match(db.panggil('pengeluaran_setujui', { id_pengeluaran: kecil.id_pengeluaran }, staf.token).pesan, /tidak berhak/);
  assert.equal(db.berhasil('pengeluaran_setujui', { id_pengeluaran: kecil.id_pengeluaran }, db.owner).disetujui, true);
});

test('C3/C5: settlement per method; expected cash ignores owner transfers; cancelled sale refunded, cancelled PO DP kept', () => {
  const { db, v, p } = toko();
  db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 300000 }] }, db.owner);
  const batal = db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 300000 }] }, db.owner);
  db.berhasil('transaksi_batal', { id_transaksi: batal.id_transaksi, alasan: 'batal beli' }, db.owner);
  const po = db.berhasil('transaksi_buat', { is_po: true, nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'edc', nominal: 150000 }] }, db.owner);
  db.berhasil('transaksi_batal', { id_transaksi: po.id_transaksi, alasan: 'tidak jadi' }, db.owner);
  db.berhasil('pengeluaran_tambah', { nominal: 20000, deskripsi: 'Galon' }, db.owner);
  db.berhasil('pengeluaran_tambah', { nominal: 600000, deskripsi: 'Rak' }, db.owner);
  const s = db.berhasil('settlement', {}, db.owner);
  assert.deepEqual(s.pemasukan, { tunai: 300000, qris: 0, transfer: 0, edc: 150000 });
  assert.equal(s.total_pengeluaran_kas, 20000);
  assert.equal(s.kas_seharusnya, 280000);
  const tk = db.berhasil('tutup_kas', { kas_fisik: 275000 }, db.owner);
  assert.equal(tk.selisih, -5000);
  assert.match(db.panggil('tutup_kas', { kas_fisik: 1 }, db.owner).pesan, /sudah ditutup/);
  assert.match(db.panggil('pengeluaran_tambah', { nominal: 1, deskripsi: 'x' }, db.owner).pesan, /sudah ditutup/);
});

test('shopkeeper sees only today settlement for own branch', () => {
  const { db } = toko();
  const staf = db.buatPegawai('staf');
  assert.equal(db.berhasil('settlement', { tanggal: '2020-01-01', id_cabang: 'CB2' }, staf.token).tanggal, '2026-10-12');
});

test('C4: monthly recap gives the selling list, money in (cash basis), expenses, treatment table, attendance', () => {
  const { db, a, v, p } = toko();
  const manager = db.buatPegawai('manager');
  db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 2 }], pembayaran: [{ metode: 'tunai', nominal: 600000 }] }, db.owner);
  const j = Object.fromEntries(db.berhasil('data_awal', {}, db.owner).jenis_treatment.map((x) => [x.nama, x.id_jenis]));
  db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'S', jenis: [{ id_jenis: j['Deep Cleaning'] }, { id_jenis: j.Repaint }] }], pembayaran: [{ metode: 'qris', nominal: 160000 }] }, db.owner);
  // Unpaid treatment is not money in yet.
  db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'B', jenis: [{ id_jenis: j.Cleaning }] }] }, db.owner);
  db.berhasil('pengeluaran_tambah', { nominal: 50000, deskripsi: 'Sabun' }, manager.token);
  db.berhasil('pengeluaran_tambah', { nominal: 10000, deskripsi: 'Air' }, db.buatPegawai('staf', '444444').token);
  db.berhasil('absen_masuk', { shift: 1 }, db.owner);

  const r = db.berhasil('rekap_bulanan', { bulan: '2026-10' }, manager.token);
  assert.deepEqual(r.selling_list, [{ id_artikel: a.id_artikel, merek: 'ADIDAS', nama: 'ADIDAS Duramo RC', unit: 2, omzet: 600000 }]);
  // Per-day money in and expenses feed the chart; days without activity are absent.
  assert.deepEqual(r.harian, { '2026-10-12': { masuk: 760000, keluar: 60000 } });
  assert.equal(r.total_pemasukan, 760000);
  assert.equal(r.pemasukan.qris, 160000);
  assert.deepEqual(r.treatment_harian['2026-10-12'], { 'Deep Cleaning': 1, Repaint: 1, Cleaning: 1 });
  assert.equal(r.total_pengeluaran, 60000);
  assert.equal(r.pengeluaran_belum_disetujui, 1);
  assert.equal(r.pendapatan_bersih, 760000 - 60000);
  assert.deepEqual(r.absensi.find((x) => x.id_pegawai === 'PG0001'), { id_pegawai: 'PG0001', nama: 'Owner', hari_hadir: 1, terlambat: 1 });
  assert.equal(db.berhasil('rekap_bulanan', { bulan: '2026-11' }, db.owner).total_pemasukan, 0);
});

test('C4: exchanged items leave the selling list; the replacement enters it', () => {
  const { db, a, v, p } = toko();
  const b = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'Adidas', nama: 'Samba', harga_jual: 300000 }, db.owner);
  const vb = db.berhasil('varian_simpan', { id_artikel: b.id_artikel, ukuran: '43' }, db.owner);
  db.berhasil('restock', { id_varian: vb.id_varian, qty: 1 }, db.owner);
  const t = db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 300000 }] }, db.owner);
  db.berhasil('tukar_barang', { id_detail: t.produk[0].id_detail, qty: 1, produk: [{ id_varian: vb.id_varian, qty: 1 }] }, db.owner);
  const r = db.berhasil('rekap_bulanan', { bulan: '2026-10' }, db.owner);
  assert.deepEqual(r.selling_list.map((x) => [x.id_artikel, x.unit]), [[a.id_artikel, 0], [b.id_artikel, 1]]);
  assert.equal(r.total_pemasukan, 300000);
});
