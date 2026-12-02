const test = require('node:test');
const assert = require('node:assert/strict');
const { siapkan } = require('./fake');

function toko() {
  const db = siapkan();
  const barang = (nama, harga, qty) => {
    const a = db.berhasil('artikel_simpan', { kategori: 'Sepatu', merek: 'NB', nama, harga_jual: harga }, db.owner);
    const v = db.berhasil('varian_simpan', { id_artikel: a.id_artikel, ukuran: '44' }, db.owner);
    if (qty) db.berhasil('restock', { id_varian: v.id_varian, qty }, db.owner);
    return v;
  };
  const v = barang('520 White Grey', 400000, 3);
  const p = db.berhasil('pelanggan_simpan', { nama: 'Pelanggan Uji', telepon: '0812 0000 0999' }, db.owner);
  const jenis = Object.fromEntries(db.berhasil('data_awal', {}, db.owner).jenis_treatment.map((j) => [j.nama, j.id_jenis]));
  const stok = (id) => db.berhasil('stok_daftar', {}, db.owner).artikel.flatMap((a) => a.varian).find((x) => x.id_varian === id).stok;
  return { db, v, p, jenis, barang, stok };
}

function nota(db, data, token) {
  return db.berhasil('transaksi_buat', data, token || db.owner);
}

const jual = (p, v, qty, nominal, metode = 'tunai') => ({ nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty }], pembayaran: [{ metode, nominal }] });

test('E6: phone is normalized and unique', () => {
  const { db, p } = toko();
  assert.equal(p.telepon, '081200000999');
  assert.match(db.panggil('pelanggan_simpan', { nama: 'Lain', telepon: '+62 812-0000-0999' }, db.owner).pesan, /sudah terdaftar/);
  assert.match(db.panggil('pelanggan_simpan', { nama: 'X', telepon: '123' }, db.owner).pesan, /tidak valid/);
  assert.equal(db.berhasil('pelanggan_cari', { q: '0999' }, db.owner).length, 1);
});

test('D8: every nota needs a customer, sales included', () => {
  const { db, v } = toko();
  assert.match(db.panggil('transaksi_buat', { produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 400000 }] }, db.owner).pesan, /Nama pelanggan wajib/);
});

test('one payment method per nota: split payment is refused', () => {
  const { db, v, p } = toko();
  const data = { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 100000 }, { metode: 'qris', nominal: 300000 }] };
  assert.match(db.panggil('transaksi_buat', data, db.owner).pesan, /satu metode bayar/);
});

test('nota detail gives each product line its article name and size separately, for the CODE column', () => {
  const { db, v, p } = toko();
  const t = db.berhasil('transaksi_buat', { nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'tunai', nominal: 400000 }] }, db.owner);
  const baris = db.berhasil('transaksi_detail', { id_transaksi: t.id_transaksi }, db.owner).produk[0];
  assert.equal(baris.ukuran, v.ukuran);
  assert.equal(baris.artikel + ' ' + baris.ukuran, baris.nama);
});

test('shopkeeper sells; paid sale lowers stock and records the cashier; EDC accepted', () => {
  const { db, v, p, stok } = toko();
  const staf = db.buatPegawai('staf');
  const t = nota(db, jual(p, v, 2, 800000, 'edc'), staf.token);
  assert.equal(t.id_transaksi, 'NT-20261012-001');
  assert.equal(t.id_pegawai, staf.id);
  assert.equal(t.status_bayar, 'lunas');
  assert.equal(stok(v.id_varian), 1);
  assert.match(db.panggil('transaksi_buat', jual(p, v, 2, 800000), db.owner).pesan, /Stok .* tidak cukup/);
});

test('D4: article discount is applied to the sale price snapshot', () => {
  const { db, v, p } = toko();
  const a = db.berhasil('stok_daftar', {}, db.owner).artikel[0];
  db.berhasil('artikel_simpan', { ...a, potongan: 50000 }, db.owner);
  const t = nota(db, jual(p, v, 1, 350000));
  assert.equal(t.total, 350000);
  assert.equal(t.produk[0].harga_satuan, 350000);
});

test('sale must be fully paid; rejected nota writes nothing', () => {
  const { db, v, p } = toko();
  const sebelum = db.tabel('TRANSAKSI').length;
  assert.match(db.panggil('transaksi_buat', jual(p, v, 1, 100), db.owner).pesan, /harus lunas/);
  assert.equal(db.tabel('TRANSAKSI').length, sebelum);
  assert.equal(db.tabel('MUTASI_STOK').length, 2); // header + restock only
});

test('D2: Pre-Order DP is exactly 50% (or full), settled in one payment; stock drops at handover', () => {
  const { db, v, p, stok } = toko();
  const data = { is_po: true, nama: p.nama, telepon: p.telepon, produk: [{ id_varian: v.id_varian, qty: 1 }] };
  assert.match(db.panggil('transaksi_buat', { ...data, pembayaran: [{ metode: 'tunai', nominal: 100000 }] }, db.owner).pesan, /DP Pre-Order 50%/);
  assert.match(db.panggil('transaksi_buat', { ...data, pembayaran: [{ metode: 'tunai', nominal: 300000 }] }, db.owner).pesan, /DP Pre-Order 50%/);
  const t = nota(db, { ...data, pembayaran: [{ metode: 'tunai', nominal: 200000 }] });
  assert.equal(t.status_bayar, 'dp');
  assert.equal(stok(v.id_varian), 3);
  assert.match(db.panggil('serah_po', { id_transaksi: t.id_transaksi }, db.owner).pesan, /belum lunas/);
  assert.match(db.panggil('bayar', { id_transaksi: t.id_transaksi, metode: 'transfer', nominal: 100000 }, db.owner).pesan, /sebesar sisa/);
  db.berhasil('bayar', { id_transaksi: t.id_transaksi, metode: 'transfer', nominal: 200000 }, db.owner);
  const s = db.berhasil('serah_po', { id_transaksi: t.id_transaksi }, db.owner);
  assert.ok(s.waktu_serah);
  assert.equal(stok(v.id_varian), 2);
});

test('D1: Pre-Order may be for an item with no stock at all', () => {
  const { db, p, barang } = toko();
  const kosong = barang('990v6', 1200000, 0);
  const t = nota(db, { is_po: true, nama: p.nama, telepon: p.telepon, produk: [{ id_varian: kosong.id_varian, qty: 1 }], pembayaran: [{ metode: 'qris', nominal: 600000 }] });
  assert.equal(t.sisa, 600000);
});

test('D9: exchange returns the item to stock and sells the new one; customer pays only the difference', () => {
  const { db, v, p, barang, stok } = toko();
  const mahal = barang('550 White Green', 450000, 1);
  const murah = barang('327 Grey', 300000, 1);
  const t = nota(db, jual(p, v, 1, 400000));
  const detail = t.produk[0].id_detail;
  assert.match(db.panggil('tukar_barang', { id_detail: detail, qty: 1, produk: [{ id_varian: mahal.id_varian, qty: 1 }] }, db.owner).pesan, /harus lunas/);
  const tk = db.berhasil('tukar_barang', { id_detail: detail, qty: 1, produk: [{ id_varian: mahal.id_varian, qty: 1 }], pembayaran: [{ metode: 'qris', nominal: 50000 }] }, db.owner);
  assert.equal(tk.total, 50000);
  assert.deepEqual(tk.pelanggan, { nama: 'Pelanggan Uji', telepon: '081200000999' });
  assert.equal(stok(v.id_varian), 3);
  assert.equal(stok(mahal.id_varian), 0);
  assert.match(db.panggil('tukar_barang', { id_detail: detail, qty: 1, produk: [{ id_varian: murah.id_varian, qty: 1 }] }, db.owner).pesan, /sudah ditukar/);
  // A cheaper replacement costs nothing; the difference is not refunded (D9: no cash refund).
  const t2 = nota(db, jual(p, v, 1, 400000));
  const tk2 = db.berhasil('tukar_barang', { id_detail: t2.produk[0].id_detail, qty: 1, produk: [{ id_varian: murah.id_varian, qty: 1 }] }, db.owner);
  assert.equal(tk2.total, 0);
  assert.equal(tk2.potongan, -100000);
});

test('E9: treatment is paid in full up front or at pickup, never a DP; Reglue has a minimum price', () => {
  const { db, p, jenis } = toko();
  const item = { merek: 'Diadora', warna: 'Navy White Gum', ukuran: '43', tali: 'putih', jenis: [{ id_jenis: jenis['Deep Cleaning'] }, { id_jenis: jenis.Reglue, harga: 70000 }] };
  assert.match(db.panggil('transaksi_buat', { treatment: [item] }, db.owner).pesan, /Nama pelanggan/);
  assert.match(db.panggil('transaksi_buat', { nama: 'Pelanggan Uji', telepon: '123', treatment: [item] }, db.owner).pesan, /tidak valid/);
  assert.match(db.panggil('transaksi_buat', { nama: 'Pelanggan Uji', telepon: '081200000999', treatment: [{ jenis: item.jenis }] }, db.owner).pesan, /Merek/);
  assert.match(db.panggil('transaksi_buat', { nama: p.nama, telepon: p.telepon, treatment: [item], pembayaran: [{ metode: 'tunai', nominal: 50000 }] }, db.owner).pesan, /tidak bisa DP/);
  assert.match(db.panggil('transaksi_buat', { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'X', jenis: [{ id_jenis: jenis.Reglue, harga: 40000 }] }] }, db.owner).pesan, /minimal 50000/);
  const t = nota(db, { nama: p.nama, telepon: p.telepon, treatment: [item] });
  assert.equal(t.total, 110000);
  assert.equal(t.items[0].treatment.length, 2);
  assert.equal(t.items[0].deskripsi, 'DIADORA Navy White Gum 43');
  assert.equal(t.items[0].tali, 'putih');
  assert.deepEqual(t.pelanggan, { nama: 'Pelanggan Uji', telepon: '081200000999' });
  assert.equal(t.items[0].estimasi_selesai, '2026-10-19'); // Reglue takes 7 days
  assert.equal(t.status_bayar, 'belum_bayar');
  assert.match(db.panggil('bayar', { id_transaksi: t.id_transaksi, metode: 'tunai', nominal: 10000 }, db.owner).pesan, /sebesar sisa/);
});

test('flash treatment estimate is a time on the same day', () => {
  const { db, p, jenis } = toko();
  const t = nota(db, { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'A', jenis: [{ id_jenis: jenis['Flash Cleaning'] }] }] });
  assert.equal(t.items[0].estimasi_selesai, '2026-10-12 10:30');
});

test('E7/E8/E10: one status per pair, in order; only management goes back; ready_to_contact; pickup needs payment', () => {
  const { db, p, jenis } = toko();
  const staf = db.buatPegawai('staf');
  const t = nota(db, { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'A', jenis: [{ id_jenis: jenis.Cleaning }] }, { merek: 'B', jenis: [{ id_jenis: jenis.Cleaning }] }] });
  const [i1, i2] = t.items.map((i) => i.id_item);
  assert.match(db.panggil('item_status', { id_item: i1, status: 'selesai' }, staf.token).pesan, /berurutan/);
  for (const id of [i1, i2]) {
    db.berhasil('item_status', { id_item: id, status: 'dikerjakan' }, staf.token);
    db.berhasil('item_status', { id_item: id, status: 'selesai' }, staf.token);
  }
  assert.equal(db.berhasil('transaksi_detail', { id_transaksi: t.id_transaksi }, staf.token).status_nota, 'ready_to_contact');
  assert.match(db.panggil('item_status', { id_item: i1, status: 'dikerjakan' }, staf.token).pesan, /store manager/);
  assert.match(db.panggil('item_status', { id_item: i1, status: 'diambil' }, staf.token).pesan, /belum lunas/);
  db.berhasil('bayar', { id_transaksi: t.id_transaksi, metode: 'tunai', nominal: 60000 }, staf.token);
  db.berhasil('item_status', { id_item: i1, status: 'diambil' }, staf.token);
  db.berhasil('item_status', { id_item: i2, status: 'diambil' }, staf.token);
  assert.equal(db.berhasil('transaksi_detail', { id_transaksi: t.id_transaksi }, staf.token).status_nota, 'selesai');
});

test('old notas without a stored name still show the saved customer', () => {
  const { db, p, jenis } = toko();
  const t = nota(db, { nama: p.nama, telepon: p.telepon, treatment: [{ merek: 'A', jenis: [{ id_jenis: jenis.Cleaning }] }] });
  db.ctx.ubah_('TRANSAKSI', t.id_transaksi, { id_pelanggan: p.id_pelanggan, nama_pelanggan: '', telepon: '' });
  assert.deepEqual(db.berhasil('transaksi_detail', { id_transaksi: t.id_transaksi }, db.owner).pelanggan, { nama: 'Pelanggan Uji', telepon: '081200000999' });
  assert.equal(db.berhasil('transaksi_daftar', { q: 'kenzy' }, db.owner).length, 1);
});

test('cancel: same-day sale returns stock; old notas cannot be cancelled; audit kept', () => {
  const { db, v, p, stok } = toko();
  const t = nota(db, jual(p, v, 1, 400000));
  assert.match(db.panggil('transaksi_batal', { id_transaksi: t.id_transaksi }, db.owner).pesan, /Alasan/);
  db.berhasil('transaksi_batal', { id_transaksi: t.id_transaksi, alasan: 'salah input' }, db.owner);
  assert.equal(stok(v.id_varian), 3);
  assert.match(db.panggil('bayar', { id_transaksi: t.id_transaksi, metode: 'tunai', nominal: 1 }, db.owner).pesan, /dibatalkan/);
  db.setWaktu('2026-10-13T03:00:00Z');
  const t2 = nota(db, jual(p, v, 1, 400000), db.masuk('PG0001', '111111'));
  db.setWaktu('2026-10-14T03:00:00Z');
  assert.match(db.panggil('transaksi_batal', { id_transaksi: t2.id_transaksi, alasan: 'x' }, db.masuk('PG0001', '111111')).pesan, /hari ini/);
});

test('nota numbers restart per day and never collide', () => {
  const { db, p, jenis } = toko();
  const item = [{ merek: 'A', jenis: [{ id_jenis: jenis.Cleaning }] }];
  assert.equal(nota(db, { nama: p.nama, telepon: p.telepon, treatment: item }).id_transaksi, 'NT-20261012-001');
  assert.equal(nota(db, { nama: p.nama, telepon: p.telepon, treatment: item }).id_transaksi, 'NT-20261012-002');
  db.setWaktu('2026-10-13T03:00:00Z');
  assert.equal(nota(db, { nama: p.nama, telepon: p.telepon, treatment: item }, db.masuk('PG0001', '111111')).id_transaksi, 'NT-20261013-001');
});
