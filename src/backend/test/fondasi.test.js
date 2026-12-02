const test = require('node:test');
const assert = require('node:assert/strict');
const { siapkan } = require('./fake');

test('branches carry the city and Instagram printed on the nota; setup fills them in once', () => {
  const db = siapkan();
  const cabang = Object.fromEntries(db.berhasil('data_awal', {}, db.owner).cabang.map((c) => [c.id_cabang, c]));
  assert.equal(cabang.CB1.kota, 'Semarang');
  assert.equal(cabang.CB2.instagram, 'endar.salatiga');
  const ubah = db.berhasil('cabang_simpan', { ...cabang.CB2, kota: 'Salatiga Kota', instagram: '@endar.sltg' }, db.owner);
  assert.equal(ubah.kota, 'Salatiga Kota');
  assert.equal(ubah.instagram, 'endar.sltg');
});

test('setup seeds branches, owner, and the treatment price list', () => {
  const db = siapkan();
  const awal = db.berhasil('data_awal', {}, db.owner);
  assert.deepEqual(awal.cabang.map((c) => c.id_cabang), ['CB1', 'CB2']);
  assert.equal(awal.jenis_treatment.length, 21);
  const harga = Object.fromEntries(awal.jenis_treatment.map((j) => [j.nama, j.harga]));
  assert.equal(harga['Deep Cleaning Express'], 65000);
  assert.equal(harga['Flash Deep Clean'], 90000);
  assert.equal(awal.jenis_treatment.find((j) => j.nama === 'Flash Cleaning').durasi_menit, 30);
  // PIN is stored hashed, never as plain text.
  assert.ok(!db.tabel('PEGAWAI')[1].includes('111111'));
});

test('setup is idempotent and refuses to touch a table whose columns no longer match', () => {
  const db = siapkan();
  assert.equal(db.ctx.setupDatabase_('999999'), null);
  // An empty table with an old header is rewritten; a filled one is left alone with an error.
  db.tabel('TUTUP_KAS')[0] = ['id_tutup', 'lama'];
  db.tabel('CABANG')[0] = ['id_cabang', 'kolom_lama'];
  assert.throws(() => db.ctx.setupDatabase_('999999'), /CABANG/);
  assert.equal(db.tabel('TUTUP_KAS')[0].length, 7);
});

test('login screen can list active branches without a session', () => {
  const db = siapkan();
  assert.deepEqual(db.berhasil('cabang_publik').map((c) => c.id_cabang), ['CB1', 'CB2']);
});

test('login: wrong PIN rejected, locked after 5 failures', () => {
  const db = siapkan();
  for (let i = 0; i < 5; i++) assert.equal(db.panggil('login', { id_pegawai: 'PG0001', pin: '999999' }).pesan, 'ID pegawai atau PIN salah');
  assert.match(db.panggil('login', { id_pegawai: 'PG0001', pin: '111111' }).pesan, /Terlalu banyak/);
});

test('session: invalid or expired token sends the user back to login', () => {
  const db = siapkan();
  const r = db.panggil('saya', {}, 'palsu');
  assert.equal(r.ok, false);
  assert.equal(r.keluar, true);
  db.setWaktu('2026-10-12T16:00:00Z'); // 13 hours later
  assert.equal(db.panggil('saya', {}, db.owner).keluar, true);
});

test('A1/C6: roles are owner, store manager, shopkeeper', () => {
  const db = siapkan();
  const staf = db.buatPegawai('staf');
  const manager = db.buatPegawai('manager', '333333');
  assert.match(db.panggil('pegawai_simpan', { nama: 'X', telepon: '1', role: 'admin', id_cabang: 'CB1', pin: '444444' }, db.owner).pesan, /Role/);
  assert.equal(db.panggil('pengeluaran_tambah', { nominal: 5000, deskripsi: 'air' }, staf.token).ok, true);
  assert.match(db.panggil('rekap_bulanan', {}, staf.token).pesan, /tidak berhak/);
  assert.match(db.panggil('pegawai_daftar', {}, staf.token).pesan, /tidak berhak/);
  // Store manager has the owner's rights (A2 default).
  assert.equal(db.panggil('rekap_bulanan', {}, manager.token).ok, true);
  assert.equal(db.panggil('pegawai_daftar', {}, manager.token).ok, true);
});

test('A7: leaving employee is deactivated, not deleted; cannot log in; PIN hash never exposed', () => {
  const db = siapkan();
  const p = db.buatPegawai('staf');
  const daftar = db.berhasil('pegawai_daftar', {}, db.owner);
  assert.ok(daftar.every((x) => !('pin_hash' in x)));
  db.berhasil('pegawai_simpan', { id_pegawai: p.id, nama: 'X', telepon: '1', role: 'staf', id_cabang: 'CB1', aktif: false }, db.owner);
  assert.equal(db.panggil('saya', {}, p.token).keluar, true);
  assert.equal(db.panggil('login', { id_pegawai: p.id, pin: '222222' }).ok, false);
  assert.equal(db.tabel('PEGAWAI').length, 3);
});

test('nobody can change their own role or deactivate themselves', () => {
  const db = siapkan();
  assert.match(db.panggil('pegawai_simpan', { id_pegawai: 'PG0001', nama: 'O', telepon: '1', role: 'manager', id_cabang: 'CB1' }, db.owner).pesan, /akun sendiri/);
  const m = db.buatPegawai('manager');
  assert.match(db.panggil('pegawai_simpan', { id_pegawai: m.id, nama: 'M', telepon: '1', role: 'owner', id_cabang: 'CB1' }, m.token).pesan, /akun sendiri/);
});

test('A3: check-in needs a shift; late after 15 minutes past shift start; server time', () => {
  const db = siapkan();
  assert.match(db.panggil('absen_masuk', {}, db.owner).pesan, /shift/);
  const a = db.berhasil('absen_masuk', { shift: 1 }, db.owner); // 10:00, shift 1 starts 09:00
  assert.equal(a.jam_masuk, '2026-10-12 10:00:00');
  assert.equal(a.terlambat, true);
  assert.match(db.panggil('absen_masuk', { shift: 1 }, db.owner).pesan, /sudah absen masuk/);
  db.setWaktu('2026-10-12T10:30:00Z');
  assert.equal(db.berhasil('absen_keluar', {}, db.owner).jam_keluar, '2026-10-12 17:30:00');
  assert.match(db.panggil('absen_keluar', {}, db.owner).pesan, /sudah absen keluar/);

  db.setWaktu('2026-10-13T06:10:00Z'); // 13:10, shift 2 starts 13:00
  const b = db.berhasil('absen_masuk', { shift: 2 }, db.masuk('PG0001', '111111'));
  assert.equal(b.terlambat, false);
  assert.equal(db.berhasil('absensi_saya', {}, db.masuk('PG0001', '111111')).hari_ini.terlambat, false);
});

test('A4: check-in must be near the store once the store location is set', () => {
  const db = siapkan();
  const manager = db.buatPegawai('manager');
  db.berhasil('cabang_simpan', { id_cabang: 'CB1', nama: 'Semarang', lat: -6.9745, lng: 110.428, radius_m: 100 }, manager.token);
  assert.match(db.panggil('absen_masuk', { shift: 1 }, db.owner).pesan, /Lokasi HP/);
  assert.match(db.panggil('absen_masuk', { shift: 1, lat: -6.99, lng: 110.43 }, db.owner).pesan, /di luar area toko/);
  assert.equal(db.panggil('absen_masuk', { shift: 1, lat: -6.9746, lng: 110.4281 }, db.owner).ok, true);
  assert.match(db.panggil('absen_keluar', {}, db.owner).pesan, /Lokasi HP/);
});

test('A5: attendance correction by store manager keeps the old value in AUDIT_LOG', () => {
  const db = siapkan();
  const manager = db.buatPegawai('manager');
  const a = db.berhasil('absen_masuk', { shift: 1 }, db.owner);
  db.berhasil('absensi_koreksi', { id_absensi: a.id_absensi, jam_keluar: '2026-10-12 17:00:00', alasan: 'lupa absen' }, manager.token);
  const log = db.tabel('AUDIT_LOG');
  assert.equal(log.length, 2);
  assert.match(log[1][3], /lupa absen/);
});

test('change PIN requires the old PIN', () => {
  const db = siapkan();
  assert.match(db.panggil('ganti_pin', { pin_lama: '000000', pin_baru: '654321' }, db.owner).pesan, /PIN lama salah/);
  db.berhasil('ganti_pin', { pin_lama: '111111', pin_baru: '654321' }, db.owner);
  assert.equal(db.panggil('login', { id_pegawai: 'PG0001', pin: '654321' }).ok, true);
});

test('formula injection: text starting with = is stored as literal text', () => {
  const db = siapkan();
  const p = db.berhasil('pegawai_simpan', { nama: '=HYPERLINK("x")', telepon: '1', role: 'staf', id_cabang: 'CB1', pin: '222222' }, db.owner);
  assert.equal(p.nama, '=HYPERLINK("x")');
  assert.equal(db.tabel('PEGAWAI')[2][1], `'=HYPERLINK("x")`);
});

test('setup writes existing brands in capitals, once', () => {
  const { buatKonteks } = require('./fake');
  const ctx = buatKonteks();
  const ss = ctx.SpreadsheetApp.getActiveSpreadsheet();
  const artikel = ss.insertSheet('ARTIKEL');
  artikel.rows.push(['id_artikel', 'kategori', 'merek', 'nama', 'harga_jual', 'potongan', 'aktif'],
    ['AR0001', 'Sepatu', 'Vans', 'Era', 600000, 0, true],
    ['AR0002', 'Sepatu', ' new  balance ', '574', 900000, 0, true],
    ['AR0003', 'Sepatu', 'KODACHI', '902', 120000, 0, true]);
  ctx.setupDatabase_('111111');
  assert.deepEqual(artikel.rows.map((r) => r[2]), ['merek', 'VANS', 'NEW BALANCE', 'KODACHI']);
});

test('setup turns the old article discount link into a typed potongan, in place', () => {
  const { buatKonteks } = require('./fake');
  const ctx = buatKonteks();
  const ss = ctx.SpreadsheetApp.getActiveSpreadsheet();
  const artikel = ss.insertSheet('ARTIKEL');
  artikel.rows.push(['id_artikel', 'kategori', 'merek', 'nama', 'harga_jual', 'id_diskon', 'aktif'],
    ['AR0001', 'Sepatu', 'Vans', 'Era', 600000, 'DS0001', true],
    ['AR0002', 'Sepatu', 'Vans', 'Old', 500000, 'DS0002', true],
    ['AR0003', 'Sepatu', 'Vans', 'Sk8', 400000, '', true]);
  ss.insertSheet('DISKON').rows.push(['id_diskon', 'nama', 'tipe', 'nilai', 'aktif'],
    ['DS0001', 'Potongan 21000', 'nominal', 21000, true], ['DS0002', 'Sale 10%', 'persen', 10, true]);
  ctx.setupDatabase_('111111');
  assert.deepEqual(artikel.rows.map((r) => r[5]), ['potongan', 21000, 50000, 0]);
  // Setup runs again without converting twice.
  assert.equal(ctx.setupDatabase_('111111'), null);
  assert.deepEqual(artikel.rows.map((r) => r[5]), ['potongan', 21000, 50000, 0]);
});
