const test = require('node:test');
const assert = require('node:assert/strict');
const { siapkan } = require('./fake');

function denganBarang(db) {
  const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'Vans', nama: 'Oldskool Classic Black White', harga_jual: 500000 }, db.owner);
  const v = db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '43' }, db.owner);
  return { a, v };
}

test('brand is stored in capitals with single spaces, so one brand is never two', () => {
  const db = siapkan();
  const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: '  new   balance ', nama: '574 Grey', harga_jual: 900000 }, db.owner);
  assert.equal(a.merek, 'NEW BALANCE');
  assert.match(db.panggil('artikel_simpan', { kategori: 'Sepatu', merek: 'New Balance', nama: '574 grey', harga_jual: 1 }, db.owner).pesan, /sudah ada/);
});

test('B1/B2: price lives on the article (one colour = one article); variant is unique per size', () => {
  const db = siapkan();
  const { a } = denganBarang(db);
  assert.match(db.panggil('artikel_simpan', { kategori: 'Sepatu', merek: 'vans', nama: 'oldskool classic black white', harga_jual: 1 }, db.owner).pesan, /sudah ada/);
  assert.match(db.panggil('artikel_simpan', { kategori: 'Mobil', merek: 'X', nama: 'Y', harga_jual: 1 }, db.owner).pesan, /Kategori/);
  assert.match(db.panggil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '43' }, db.owner).pesan, /sudah ada/);
  assert.equal(db.panggil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '43 1/3' }, db.owner).ok, true);
  assert.match(db.panggil('varian_simpan', { id_artikel: 'AR9999', ukuran: '1' }, db.owner).pesan, /tidak ditemukan/);
});

test('B9: non-shoe goods use their own sizes or none', () => {
  const db = siapkan();
  const a = db.berhasil('artikel_simpan', { kategori: 'Kaos kaki', merek: 'Endar', nama: 'Ankle Black', harga_jual: 25000 }, db.owner);
  assert.equal(db.panggil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '' }, db.owner).ok, true);
});

test('shopkeeper may add articles but only management may change price or discount', () => {
  const db = siapkan();
  const staf = db.buatPegawai('staf');
  const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'NB', nama: '520', harga_jual: 400000 }, staf.token);
  assert.match(db.panggil('artikel_simpan', { ...a, harga_jual: 1 }, staf.token).pesan, /store manager/);
  // A shopkeeper's potongan is ignored; management types it as rupiah.
  assert.equal(db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'NB', nama: '574', harga_jual: 400000, potongan: 1000 }, staf.token).potongan, 0);
  db.berhasil('artikel_simpan', { ...a, potongan: 40000 }, db.owner);
  assert.match(db.panggil('artikel_simpan', { ...a, potongan: 400001 }, db.owner).pesan, /Potongan tidak boleh lebih dari harga jual/);
  db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '44' }, staf.token);
  const art = db.berhasil('stok_daftar', {}, staf.token).artikel[0];
  assert.equal(art.harga_akhir, 360000);
});

test('restock several sizes at once: new size created, inactive size back, purchase data on every row', () => {
  const db = siapkan();
  const staf = db.buatPegawai('staf');
  const { a } = denganBarang(db);
  const v44 = db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '44' }, db.owner);
  db.berhasil('varian_simpan', { ...v44, aktif: false }, db.owner);
  const r = db.berhasil('restock_banyak', {
    id_artikel: a.id_artikel, harga_beli: 300000, supplier: 'PT Sepatu',
    baris: [{ ukuran: '43', qty: 2 }, { ukuran: '45', qty: 1 }, { ukuran: '44', qty: 3 }],
  }, staf.token);
  assert.deepEqual(r.varian.map((v) => [v.ukuran, v.stok]), [['43', 2], ['45', 1], ['44', 3]]);
  const stok = Object.fromEntries(db.berhasil('stok_daftar', {}, db.owner).artikel[0].varian.map((v) => [v.ukuran, v.stok]));
  assert.deepEqual(stok, { 43: 2, 44: 3, 45: 1 });
});

test('restock several sizes is all-or-nothing and refuses unclear rows', () => {
  const db = siapkan();
  const { a } = denganBarang(db);
  const kirim = (baris) => db.panggil('restock_banyak', { id_artikel: a.id_artikel, baris }, db.owner).pesan;
  assert.match(kirim([]), /minimal satu ukuran/);
  assert.match(kirim([{ ukuran: '43', qty: 2 }, { ukuran: '43 ', qty: 1 }]), /dua kali/);
  assert.match(kirim([{ ukuran: '43', qty: 2 }, { ukuran: '46', qty: 0 }]), /Jumlah/);
  // Nothing was written by the refused requests: no stock, no new size.
  const art = db.berhasil('stok_daftar', {}, db.owner).artikel[0];
  assert.deepEqual(art.varian.map((v) => [v.ukuran, v.stok]), [['43', 0]]);
});

test('B3: restock by shopkeeper may skip purchase price; management fills it in later, audited', () => {
  const db = siapkan();
  const staf = db.buatPegawai('staf');
  const { v } = denganBarang(db);
  assert.equal(db.berhasil('stok_daftar', {}, db.owner).artikel[0].varian[0].stok, 0);
  const r = db.berhasil('restock', { id_varian: v.id_varian, qty: 5 }, staf.token);
  assert.equal(r.stok, 5);
  assert.match(db.panggil('harga_beli_ubah', { id_mutasi: r.mutasi.id_mutasi, harga_beli: 300000 }, staf.token).pesan, /tidak berhak/);
  db.berhasil('harga_beli_ubah', { id_mutasi: r.mutasi.id_mutasi, harga_beli: 300000 }, db.owner);
  assert.equal(db.berhasil('mutasi_daftar', { id_varian: v.id_varian }, db.owner)[0].harga_beli, 300000);
  assert.equal(db.tabel('AUDIT_LOG').length, 2);
  // Stock is per branch.
  assert.equal(db.berhasil('stok_daftar', { id_cabang: 'CB2' }, db.owner).artikel[0].varian[0].stok, 0);
});

test('B7/B8: opname writes the difference with a reason, including giveaway and defect', () => {
  const db = siapkan();
  const staf = db.buatPegawai('staf');
  const { v } = denganBarang(db);
  db.berhasil('restock', { id_varian: v.id_varian, qty: 5 }, db.owner);
  assert.match(db.panggil('opname', { id_varian: v.id_varian, stok_fisik: 4 }, staf.token).pesan, /Alasan/);
  const r = db.berhasil('opname', { id_varian: v.id_varian, stok_fisik: 4, alasan: 'giveaway' }, staf.token);
  assert.equal(r.stok, 4);
  assert.equal(r.mutasi.qty, -1);
  assert.equal(db.berhasil('opname', { id_varian: v.id_varian, stok_fisik: 3, alasan: 'defect' }, staf.token).stok, 3);
  assert.equal(db.berhasil('opname', { id_varian: v.id_varian, stok_fisik: 3 }, staf.token).mutasi, null);
});

test('stock moves between branches as two ledger rows', () => {
  const db = siapkan();
  const { v } = denganBarang(db);
  db.berhasil('restock', { id_varian: v.id_varian, qty: 3 }, db.owner);
  assert.match(db.panggil('transfer_stok', { id_varian: v.id_varian, qty: 4, ke_cabang: 'CB2' }, db.owner).pesan, /tidak cukup/);
  assert.match(db.panggil('transfer_stok', { id_varian: v.id_varian, qty: 1, ke_cabang: 'CB1' }, db.owner).pesan, /cabang lain/);
  db.berhasil('transfer_stok', { id_varian: v.id_varian, qty: 2, ke_cabang: 'CB2' }, db.owner);
  assert.equal(db.berhasil('stok_daftar', {}, db.owner).artikel[0].varian[0].stok, 1);
  assert.equal(db.berhasil('stok_daftar', { id_cabang: 'CB2' }, db.owner).artikel[0].varian[0].stok, 2);
});

// Stock search (stok_daftar): the Stok screen starts empty and asks the server
// only for matching articles, at most BATAS_CARI of them.
function gudang(db) {
  const art = (merek, nama, harga_jual, ukuran) => {
    const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek, nama, harga_jual }, db.owner);
    return ukuran.map((u) => db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: u }, db.owner));
  };
  const [era42, era43] = art('Vans', 'Era Black', 600000, ['42', '43']);
  art('Vans', 'Authentic White', 700000, ['42']);
  const [sb] = art('Nike', 'SB Dunk', 1500000, ['42']);
  db.berhasil('restock', { id_varian: era42.id_varian, qty: 2 }, db.owner);
  db.berhasil('restock', { id_varian: sb.id_varian, qty: 1 }, db.owner);
  return { era43 };
}
const cari = (db, d) => db.berhasil('stok_daftar', d, db.owner);
const nama = (r) => r.artikel.map((a) => a.nama + ':' + a.varian.map((v) => v.ukuran).join(','));

test('stock search matches every word against category, brand and article name', () => {
  const db = siapkan();
  gudang(db);
  assert.deepEqual(nama(cari(db, { q: 'vans black' })), ['Era Black:42,43']);
  assert.deepEqual(nama(cari(db, { q: 'sepatu' })).length, 3);
});

test('stock search filters by size and availability; only matching sizes are shown', () => {
  const db = siapkan();
  gudang(db);
  assert.deepEqual(nama(cari(db, { ukuran: '43' })), ['Era Black:43']);
  assert.deepEqual(nama(cari(db, { ketersediaan: 'ada' })), ['Era Black:42', 'SB Dunk:42']);
  assert.deepEqual(nama(cari(db, { q: 'vans', ketersediaan: 'habis' })), ['Era Black:43', 'Authentic White:42']);
  assert.match(db.panggil('stok_daftar', { ketersediaan: 'kosong' }, db.owner).pesan, /Ketersediaan/);
});

test('stock search price range uses the price after potongan; either end may be empty', () => {
  const db = siapkan();
  gudang(db);
  const sb = cari(db, { q: 'dunk' }).artikel[0];
  db.berhasil('artikel_simpan', { ...sb, potongan: 900000 }, db.owner); // now 600000
  assert.deepEqual(nama(cari(db, { harga_maks: 600000 })), ['Era Black:42,43', 'SB Dunk:42']);
  assert.deepEqual(nama(cari(db, { harga_min: 650000 })), ['Authentic White:42']);
  assert.deepEqual(nama(cari(db, { harga_min: 600000, harga_maks: 600000, q: 'nike' })), ['SB Dunk:42']);
  assert.deepEqual(nama(cari(db, { harga_min: '', harga_maks: '' })).length, 3);
});

test('stock search returns at most 30 articles and says how many more match', () => {
  const db = siapkan();
  for (let i = 0; i < 30 + 5; i++) db.berhasil('artikel_simpan', { kategori: 'Kaos', merek: 'Endar', nama: 'Tee ' + i, harga_jual: 1 }, db.owner);
  const r = cari(db, { q: 'tee' });
  assert.equal(r.artikel.length, 30);
  assert.equal(r.lebih, 5);
});
