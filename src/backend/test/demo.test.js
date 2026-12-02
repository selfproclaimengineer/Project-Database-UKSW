const test = require('node:test');
const assert = require('node:assert/strict');
const { buatKonteks } = require('./fake');

function panggil(ctx, aksi, data, token) {
  return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ aksi, token, data }) } }).isi);
}

function demo() {
  const ctx = buatKonteks('Endar DEMO');
  ctx.waktuSekarang_ = () => new Date('2026-11-18T05:00:00Z'); // 12:00 in Jakarta
  return ctx;
}

const jumlah = (ctx, tabel) => ctx.__sheets[tabel].rows.length - 1;

test('demo seed refuses to run outside a sheet named DEMO', () => {
  const ctx = buatKonteks('Endar Database');
  assert.throws(() => ctx.isiDemo(), /DEMO/);
  assert.throws(() => ctx.resetDemo(), /DEMO/);
  assert.equal(ctx.__sheets.TRANSAKSI, undefined);
});

test('demo seed fills every screen with dummy data and leaves today open', () => {
  const ctx = demo();
  const hasil = ctx.isiDemo_();
  assert.equal(hasil.gagal.length, 0, hasil.gagal.join(' | '));
  assert.equal(jumlah(ctx, 'PEGAWAI'), 4);
  assert.equal(jumlah(ctx, 'ARTIKEL'), 30);
  assert.ok(jumlah(ctx, 'TRANSAKSI') >= 40, `nota ${jumlah(ctx, 'TRANSAKSI')}`);
  const status = new Set(ctx.baca_('ITEM_TREATMENT').map((i) => i.status));
  for (const s of ['diterima', 'dikerjakan', 'selesai', 'diambil']) assert.ok(status.has(s), `status ${s}`);
  const tutup = ctx.baca_('TUTUP_KAS');
  assert.ok(tutup.length > 0);
  assert.ok(tutup.every((t) => t.tanggal < '2026-11-18'));
  assert.ok(ctx.baca_('PELANGGAN').length === 0);

  const masuk = panggil(ctx, 'login', { id_pegawai: 'PG0001', pin: '111111' });
  assert.equal(masuk.ok, true);
  const token = masuk.data.token;
  const rekap = panggil(ctx, 'rekap_bulanan', { bulan: '2026-11' }, token).data;
  assert.ok(rekap.selling_list.some((a) => a.unit > 0));
  assert.ok(Object.keys(rekap.harian).length >= 15);
  const stok = panggil(ctx, 'stok_daftar', {}, token).data.artikel.flatMap((a) => a.varian.map((v) => v.stok));
  assert.ok(stok.length > 0 && stok.every((s) => s >= 0));
  for (const [id, pin] of [['PG0002', '222222'], ['PG0003', '333333'], ['PG0004', '444444']]) {
    assert.equal(panggil(ctx, 'login', { id_pegawai: id, pin }).ok, true, id);
  }
});

test('demo seed runs once; resetDemo restores the same data', () => {
  const ctx = demo();
  ctx.isiDemo_();
  assert.throws(() => ctx.isiDemo_(), /resetDemo/);
  const nota = jumlah(ctx, 'TRANSAKSI');
  ctx.resetDemo();
  assert.equal(jumlah(ctx, 'ARTIKEL'), 30);
  assert.equal(jumlah(ctx, 'PEGAWAI'), 4);
  assert.equal(jumlah(ctx, 'TRANSAKSI'), nota);
});

test('demo seed shows every treatment status whatever time of day it runs', () => {
  for (const jam of ['00:30', '07:00', '10:55', '15:30', '22:00']) {
    const ctx = buatKonteks('Endar DEMO');
    ctx.waktuSekarang_ = () => new Date(`2026-11-18T${jam}:00+07:00`);
    const hasil = ctx.isiDemo_();
    assert.equal(hasil.gagal.length, 0, `${jam}: ${hasil.gagal.join(' | ')}`);
    const status = new Set(ctx.baca_('ITEM_TREATMENT').map((i) => i.status));
    for (const s of ['diterima', 'dikerjakan', 'selesai', 'diambil']) assert.ok(status.has(s), `${jam} status ${s}`);
  }
});
