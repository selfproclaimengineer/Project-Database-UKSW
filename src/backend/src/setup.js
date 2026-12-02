// One-time database creation. Run `setup` once from the Apps Script editor;
// the owner's first PIN appears in the execution log. Safe to run again after
// a code update: it adds new tables and new trailing columns, and never
// rewrites a table that already holds rows with a different layout.

function setup() {
  const pin = String(Math.floor(100000 + Math.random() * 900000));
  const hasil = setupDatabase_(pin);
  Logger.log(hasil ? 'Database siap. Masuk dengan ID PG0001 dan PIN ' + hasil + '. Segera ganti PIN.' : 'Database sudah ada; tabel dan kolom baru (jika ada) sudah ditambahkan.');
}

function formatTeks_(sh, kol, dari) {
  // Text columns stay plain text, so Sheets never turns "0812..." into a number or "2026-10-12" into a date.
  kol.forEach(function (k, i) { if (i >= dari && k.tipe === 't') sh.getRange(2, i + 1, 999, 1).setNumberFormat('@'); });
}

// 2026-10-28 migration: an article's discount was a link to a DISKON row
// (percent or rupiah); now it is a typed rupiah potongan. Converts the
// id_diskon column in place, so ARTIKEL keeps its layout and rows. Percent
// discounts become their rupiah value at the current price. The DISKON sheet
// is left as it is, as history.
function migrasiPotongan_(ss) {
  const sh = ss.getSheetByName('ARTIKEL');
  if (!sh) return;
  const nilai = sh.getDataRange().getValues();
  const kol = nilai[0].indexOf('id_diskon');
  if (kol === -1) return;
  const diskon = {};
  const shDiskon = ss.getSheetByName('DISKON');
  (shDiskon ? shDiskon.getDataRange().getValues().slice(1) : []).forEach(function (r) {
    diskon[r[0]] = { tipe: r[2], nilai: Number(r[3]), aktif: r[4] === true || r[4] === 'TRUE' };
  });
  const harga = nilai[0].indexOf('harga_jual');
  const kolom = nilai.map(function (r, i) {
    if (i === 0) return ['potongan'];
    const d = diskon[r[kol]];
    if (!d || !d.aktif) return [0];
    const p = d.tipe === 'persen' ? Math.floor(Number(r[harga]) * d.nilai / 100) : d.nilai;
    return [Math.min(p, Number(r[harga]))];
  });
  sh.getRange(1, kol + 1, kolom.length, 1).setValues(kolom).setNumberFormat('0');
}

// Brings each sheet's header in line with SKEMA. Returns the tables it could not migrate.
// Existing brands typed before standardization (see merek_) are rewritten in capitals.
function migrasiMerek_(ss) {
  const sh = ss.getSheetByName('ARTIKEL');
  if (!sh) return;
  const nilai = sh.getDataRange().getValues();
  const kol = nilai[0].indexOf('merek');
  if (kol === -1 || nilai.length < 2) return;
  const lama = nilai.slice(1).map(function (r) { return [r[kol]]; });
  const baru = lama.map(function (r) { return [String(r[0]).trim().replace(/\s+/g, ' ').toUpperCase()]; });
  if (baru.some(function (r, i) { return r[0] !== lama[i][0]; })) sh.getRange(2, kol + 1, baru.length, 1).setValues(baru);
}

function siapkanSheet_(ss) {
  migrasiPotongan_(ss);
  migrasiMerek_(ss);
  const gagal = [];
  Object.keys(SKEMA).forEach(function (tabel) {
    const kol = kolom_(tabel);
    const nama = kol.map(function (k) { return k.nama; });
    let sh = ss.getSheetByName(tabel);
    if (!sh) {
      sh = ss.insertSheet(tabel);
      sh.getRange(1, 1, 1, nama.length).setValues([nama]).setFontWeight('bold');
      sh.setFrozenRows(1);
      formatTeks_(sh, kol, 0);
      return;
    }
    const kepala = (sh.getDataRange().getValues()[0] || []).filter(function (x) { return x !== ''; });
    if (kepala.join(' ') === nama.join(' ')) return;
    if (sh.getLastRow() <= 1) {
      // Empty table: rewrite the header, blanking any leftover old columns.
      const isi = nama.concat(new Array(Math.max(0, kepala.length - nama.length)).fill(''));
      sh.getRange(1, 1, 1, isi.length).setValues([isi]).setFontWeight('bold');
      formatTeks_(sh, kol, 0);
    } else if (kepala.every(function (k, i) { return k === nama[i]; })) {
      // Rows exist and the old header is a prefix: append the new trailing columns.
      const baru = nama.slice(kepala.length);
      sh.getRange(1, kepala.length + 1, 1, baru.length).setValues([baru]).setFontWeight('bold');
      formatTeks_(sh, kol, kepala.length);
    } else {
      gagal.push(tabel);
    }
  });
  return gagal;
}

// Creates or migrates sheets, then seeds each reference table that is still empty.
// Returns the owner PIN when the owner account was just created, otherwise null.
function setupDatabase_(pinOwner) {
  const gagal = siapkanSheet_(SpreadsheetApp.getActiveSpreadsheet());
  resetCache_();
  if (gagal.length) {
    throw new Error('Kolom sheet ' + gagal.join(', ') + ' tidak cocok dengan versi baru dan sheet itu sudah berisi data. ' +
      'Pindahkan datanya, hapus sheet itu, lalu jalankan setup lagi.');
  }

  if (!baca_('CABANG').length) {
    tambah_('CABANG', { id_cabang: 'CB1', nama: 'Endar Footwear Semarang', alamat: 'Jl. Plampitan No. 41, Semarang', telepon: '0812-2874-5178', aktif: true, radius_m: 100 });
    tambah_('CABANG', { id_cabang: 'CB2', nama: 'Endar Footwear Salatiga', alamat: 'Jl. Kemiri Barat No. 34, Salatiga', telepon: '0821-3633-4743', aktif: true, radius_m: 100 });
  }

  // City and Instagram printed on the nota for the two original branches; filled once, editable in Master.
  [['CB1', 'Semarang', 'endarfootwear'], ['CB2', 'Salatiga', 'endar.salatiga']].forEach(function (c) {
    const r = cari_('CABANG', 'id_cabang', c[0]);
    if (r && !r.kota && !r.instagram) ubah_('CABANG', c[0], { kota: c[1], instagram: c[2] });
  });

  // [nama, kategori, harga (minimum when harga_bebas), harga_bebas, durasi in minutes] from the store price list.
  const HARI = 24 * 60;
  if (!baca_('JENIS_TREATMENT').length) {
    [
      ['Cleaning', 'Main', 30000, false, HARI], ['Deep Cleaning', 'Main', 40000, false, 3 * HARI],
      ['Deep Cleaning Express', 'Main', 65000, false, HARI], ['Sandal', 'Main', 25000, false, 2 * HARI],
      ['Kid & Toddler', 'Main', 25000, false, 2 * HARI], ['Women Shoes', 'Main', 30000, false, 2 * HARI],
      ['Hat Treatment', 'Main', 30000, false, 2 * HARI], ['Wallet Treatment', 'Main', 30000, false, 2 * HARI],
      ['Bag Treatment S', 'Main', 25000, false, 3 * HARI], ['Bag Treatment M', 'Main', 35000, false, 3 * HARI],
      ['Bag Treatment L', 'Main', 50000, false, 3 * HARI], ['Bag Treatment XL', 'Main', 100000, false, 3 * HARI],
      ['Flash Cleaning', 'Flash', 50000, false, 30], ['Flash Deep Clean', 'Flash', 90000, false, 180],
      ['Reglue', 'Special', 50000, true, 7 * HARI], ['Un-Yellowing', 'Special', 60000, false, 7 * HARI],
      ['Whitening', 'Special', 70000, false, 7 * HARI], ['Stitching', 'Special', 75000, true, 7 * HARI],
      ['Repaint', 'Special', 120000, false, 7 * HARI], ['Recolor', 'Special', 150000, false, 7 * HARI],
      ['Custom', 'Special', 150000, true, 14 * HARI],
    ].forEach(function (j) {
      tambah_('JENIS_TREATMENT', { nama: j[0], kategori: j[1], harga: j[2], harga_bebas: j[3], durasi_menit: j[4], aktif: true });
    });
  }

  let pin = null;
  if (!baca_('PEGAWAI').length) {
    const salt = Utilities.getUuid();
    tambah_('PEGAWAI', { nama: 'Owner', telepon: '-', alamat: '', role: 'owner', id_cabang: 'CB1', pin_salt: salt, pin_hash: hashPin_(salt, pinOwner), aktif: true });
    pin = pinOwner;
  }
  SpreadsheetApp.flush();
  return pin;
}
