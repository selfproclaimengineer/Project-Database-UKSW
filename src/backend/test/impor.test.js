const test = require('node:test');
const assert = require('node:assert/strict');
const { siapkan } = require('./fake');

function baris(lain) {
  return Object.assign({ baris_xlsx: 5, cabang: 'CB1', kategori: 'Sepatu', merek: 'Vans', nama: 'Era True White', ukuran: '42', qty: 2, harga_jual: 649000, harga_sale: 0, catatan: '' }, lain);
}

test('opening stock import: articles shared across branches, one variant per size, one ledger row per branch', () => {
  const db = siapkan();
  const hasil = db.ctx.imporStokAwal_([
    baris(),
    baris({ baris_xlsx: 6, ukuran: '43', qty: 1 }),
    baris({ baris_xlsx: 9, cabang: 'CB2', merek: 'VANS', nama: 'era true white', qty: 3, catatan: 'Replace box' }),
    baris({ baris_xlsx: 10, kategori: 'Kaos', merek: 'Nike', nama: 'Tee Big Swoosh', ukuran: '', qty: 0, harga_jual: 249000 }),
  ]);
  assert.deepEqual({ ...hasil }, { artikel: 2, varian: 3, mutasi: 3 });

  const stok1 = db.berhasil('stok_daftar', {}, db.owner).artikel;
  const era = stok1.find((a) => a.nama === 'Era True White');
  assert.deepEqual(era.varian.map((v) => [v.ukuran, v.stok]), [['42', 2], ['43', 1]]);
  const stok2 = db.berhasil('stok_daftar', { id_cabang: 'CB2' }, db.owner).artikel;
  assert.equal(stok2.find((a) => a.nama === 'Era True White').varian[0].stok, 3);

  const m = db.berhasil('mutasi_daftar', { id_cabang: 'CB2' }, db.owner)[0];
  assert.equal(m.jenis, 'restock');
  assert.equal(m.supplier, 'Stok awal');
  assert.equal(m.alasan, 'Replace box');
  // Counters continue after the import, so the next article gets a fresh key.
  const baru = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'Vans', nama: 'Authentic', harga_jual: 1 }, db.owner);
  assert.equal(baru.id_artikel, 'AR0003');
});

test('opening stock import: a sale price becomes the article potongan', () => {
  const db = siapkan();
  db.ctx.imporStokAwal_([
    baris({ nama: 'A', harga_jual: 120000, harga_sale: 99000 }),
    baris({ nama: 'B', harga_jual: 150000, harga_sale: 129000 }),
  ]);
  const stok = db.berhasil('stok_daftar', {}, db.owner).artikel;
  assert.deepEqual(stok.map((a) => [a.potongan, a.harga_akhir]), [[21000, 99000], [21000, 129000]]);
});

test('opening stock import: any bad row stops the whole import before the first write', () => {
  const db = siapkan();
  assert.throws(() => db.ctx.imporStokAwal_([
    baris(),
    baris({ baris_xlsx: 7, kategori: 'Mobil' }),
    baris({ baris_xlsx: 8, qty: 1.5 }),
    baris({ baris_xlsx: 9, cabang: 'CB9' }),
  ]), (e) => /baris 7: Kategori/.test(e.message) && /baris 8: Jumlah/.test(e.message) && /baris 9: Cabang/.test(e.message));
  assert.equal(db.tabel('ARTIKEL').length, 1);
});

test('opening stock import runs once per branch', () => {
  const db = siapkan();
  db.ctx.imporStokAwal_([baris()]);
  assert.throws(() => db.ctx.imporStokAwal_([baris({ nama: 'Lain' })]), /CB1 sudah pernah diimpor/);
});
