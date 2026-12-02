// Table layer over Google Sheets. One sheet = one table, row 1 = column names,
// first column = primary key. Sheets enforces nothing, so every constraint
// (PK, FK, UNIQUE, CHECK) lives in the API code that calls these helpers.

// Column types: no suffix = text, :n = number, :b = boolean.
const SKEMA = {
  _COUNTER: 'nama nilai:n',
  CABANG: 'id_cabang nama alamat telepon aktif:b lat:n lng:n radius_m:n kota instagram',
  PEGAWAI: 'id_pegawai nama telepon alamat role id_cabang pin_hash pin_salt aktif:b',
  SESI: 'token id_pegawai id_cabang dibuat kedaluwarsa',
  ABSENSI: 'id_absensi id_pegawai id_cabang tanggal jam_masuk jam_keluar shift:n',
  AUDIT_LOG: 'id_log waktu id_pegawai aksi tabel id_record sebelum sesudah',
  ARTIKEL: 'id_artikel kategori merek nama harga_jual:n potongan:n aktif:b',
  VARIAN: 'id_varian id_artikel ukuran aktif:b',
  MUTASI_STOK: 'id_mutasi waktu id_varian id_cabang qty:n jenis ref harga_beli:n supplier alasan id_pegawai',
  PELANGGAN: 'id_pelanggan nama telepon saldo_cuci_awal:n dibuat',
  TRANSAKSI: 'id_transaksi waktu id_cabang id_pegawai id_pelanggan is_po:b subtotal:n potongan:n total:n status waktu_serah catatan nama_pelanggan telepon',
  DETAIL_PENJUALAN: 'id_detail id_transaksi id_varian qty:n harga_satuan:n ref_detail',
  PEMBAYARAN: 'id_pembayaran id_transaksi waktu id_cabang nominal:n metode id_pegawai',
  JENIS_TREATMENT: 'id_jenis nama kategori harga:n harga_bebas:b durasi_menit:n aktif:b',
  ITEM_TREATMENT: 'id_item id_transaksi deskripsi status estimasi_selesai gratis:b diperbarui merek warna ukuran tali',
  DETAIL_TREATMENT: 'id_detail id_item id_jenis harga:n',
  PENGELUARAN: 'id_pengeluaran tanggal id_cabang nominal:n deskripsi id_pegawai disetujui:b disetujui_oleh',
  TUTUP_KAS: 'id_tutup tanggal id_cabang kas_seharusnya:n kas_fisik:n selisih:n id_pegawai',
};

// Primary key prefix per table, used by idBaru_. TRANSAKSI builds its own nota number.
const PREFIX = {
  CABANG: 'CB', PEGAWAI: 'PG', ABSENSI: 'AB', AUDIT_LOG: 'LG', ARTIKEL: 'AR', VARIAN: 'VR',
  MUTASI_STOK: 'MS', PELANGGAN: 'PL', DETAIL_PENJUALAN: 'DJ', PEMBAYARAN: 'BY',
  JENIS_TREATMENT: 'JT', ITEM_TREATMENT: 'IT', DETAIL_TREATMENT: 'DT', PENGELUARAN: 'PE', TUTUP_KAS: 'TK',
};

const ZONA = 'Asia/Jakarta';

function kolom_(tabel) {
  return SKEMA[tabel].split(' ').map(function (k) {
    const bagian = k.split(':');
    return { nama: bagian[0], tipe: bagian[1] || 't' };
  });
}

// Per-request cache: each sheet is read once per request. Reset by the router.
let cache_ = {};
function resetCache_() { cache_ = {}; }

function sheet_(tabel) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabel);
  if (!sh) throw new Error('Sheet ' + tabel + ' belum ada. Jalankan setup.');
  return sh;
}

function ubahTipe_(nilai, tipe) {
  if (tipe === 'n') return nilai === '' || nilai === null || nilai === undefined ? 0 : Number(nilai);
  if (tipe === 'b') return nilai === true || nilai === 'TRUE' || nilai === 'true';
  if (nilai instanceof Date) return Utilities.formatDate(nilai, ZONA, 'yyyy-MM-dd HH:mm:ss');
  return nilai === null || nilai === undefined ? '' : String(nilai);
}

// Returns all rows as objects. Row numbers are kept in `baris` for updates.
function baca_(tabel) {
  if (cache_[tabel]) return cache_[tabel].data;
  const kol = kolom_(tabel);
  const nilai = sheet_(tabel).getDataRange().getValues();
  const data = [];
  const baris = [];
  for (let i = 1; i < nilai.length; i++) {
    if (nilai[i][0] === '' || nilai[i][0] === null) continue;
    const obj = {};
    kol.forEach(function (k, j) { obj[k.nama] = ubahTipe_(nilai[i][j], k.tipe); });
    data.push(obj);
    baris.push(i + 1);
  }
  cache_[tabel] = { data: data, baris: baris };
  return data;
}

function cari_(tabel, kolom, nilai) {
  return baca_(tabel).find(function (r) { return r[kolom] === nilai; }) || null;
}

function saring_(tabel, kolom, nilai) {
  return baca_(tabel).filter(function (r) { return r[kolom] === nilai; });
}

// Foreign key check: the referenced row must exist (and be active, if it has `aktif`).
function wajib_(tabel, id, label) {
  const pk = kolom_(tabel)[0].nama;
  const r = cari_(tabel, pk, id);
  if (!r) throw galat_((label || tabel) + ' ' + id + ' tidak ditemukan');
  return r;
}

function wajibAktif_(tabel, id, label) {
  const r = wajib_(tabel, id, label);
  if (r.aktif === false) throw galat_((label || tabel) + ' ' + id + ' sudah nonaktif');
  return r;
}

// Text that starts with = + - @ would be run as a formula by Sheets (formula
// injection). A leading apostrophe stores it as literal text.
function selSheet_(nilai, tipe) {
  if (tipe === 'n') return Number(nilai) || 0;
  if (tipe === 'b') return nilai === true;
  const s = nilai === null || nilai === undefined ? '' : String(nilai);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function keBaris_(tabel, obj) {
  return kolom_(tabel).map(function (k) { return selSheet_(obj[k.nama], k.tipe); });
}

function idBaru_(prefix, lebar) {
  return idBanyak_(prefix, 1, lebar)[0];
}

// Reserves n consecutive keys with a single counter write.
function idBanyak_(prefix, n, lebar) {
  if (!n) return [];
  const sh = sheet_('_COUNTER');
  const data = baca_('_COUNTER');
  let i = data.findIndex(function (r) { return r.nama === prefix; });
  if (i === -1) {
    sh.appendRow([prefix, 0]);
    data.push({ nama: prefix, nilai: 0 });
    cache_._COUNTER.baris.push(sh.getLastRow());
    i = data.length - 1;
  }
  const awal = data[i].nilai;
  data[i].nilai = awal + n;
  sh.getRange(cache_._COUNTER.baris[i], 2).setValues([[data[i].nilai]]);
  const ids = [];
  for (let k = 1; k <= n; k++) ids.push(prefix + String(awal + k).padStart(lebar || 4, '0'));
  return ids;
}

// INSERT. Assigns the primary key when the caller did not.
function tambah_(tabel, obj) {
  return tambahBanyak_(tabel, [obj])[0];
}

// Bulk INSERT: one counter write and one range write for all rows. Sets the
// primary key on each passed object, so callers can use it as a foreign key.
function tambahBanyak_(tabel, objs) {
  if (!objs.length) return [];
  const kol = kolom_(tabel);
  const pk = kol[0].nama;
  const tanpaId = objs.filter(function (o) { return !o[pk]; });
  idBanyak_(PREFIX[tabel], tanpaId.length).forEach(function (id, k) { tanpaId[k][pk] = id; });
  baca_(tabel);
  const sh = sheet_(tabel);
  const awal = sh.getLastRow() + 1;
  sh.getRange(awal, 1, objs.length, kol.length).setValues(objs.map(function (o) { return keBaris_(tabel, o); }));
  return objs.map(function (o, k) {
    const bersih = {};
    kol.forEach(function (c) { bersih[c.nama] = ubahTipe_(o[c.nama], c.tipe); });
    cache_[tabel].data.push(bersih);
    cache_[tabel].baris.push(awal + k);
    return bersih;
  });
}

// UPDATE by primary key. Returns the updated row.
function ubah_(tabel, id, perubahan) {
  const pk = kolom_(tabel)[0].nama;
  const data = baca_(tabel);
  const i = data.findIndex(function (r) { return r[pk] === id; });
  if (i === -1) throw galat_(tabel + ' ' + id + ' tidak ditemukan');
  Object.keys(perubahan).forEach(function (k) { data[i][k] = perubahan[k]; });
  sheet_(tabel).getRange(cache_[tabel].baris[i], 1, 1, kolom_(tabel).length).setValues([keBaris_(tabel, data[i])]);
  return data[i];
}

// Error whose message is safe to show to the user.
function galat_(pesan) {
  const e = new Error(pesan);
  e.pengguna = true;
  return e;
}

function waktuSekarang_() { return new Date(); }
function jam_() { return Utilities.formatDate(waktuSekarang_(), ZONA, 'yyyy-MM-dd HH:mm:ss'); }
function hariIni_() { return Utilities.formatDate(waktuSekarang_(), ZONA, 'yyyy-MM-dd'); }

// 'yyyy-MM-dd HH:mm' n minutes from now.
function menitLagi_(n) {
  return Utilities.formatDate(new Date(waktuSekarang_().getTime() + n * 60000), ZONA, 'yyyy-MM-dd HH:mm:ss').slice(0, 16);
}

function tambahHari_(tanggal, n) {
  const d = new Date(tanggal.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function audit_(sesi, aksi, tabel, id, sebelum, sesudah) {
  tambah_('AUDIT_LOG', {
    waktu: jam_(), id_pegawai: sesi.id_pegawai, aksi: aksi, tabel: tabel, id_record: id,
    sebelum: JSON.stringify(sebelum), sesudah: JSON.stringify(sesudah),
  });
}

// Shared validators for CHECK-style constraints.
function teks_(nilai, label, wajib) {
  const s = nilai === undefined || nilai === null ? '' : String(nilai).trim();
  if (wajib !== false && !s) throw galat_(label + ' wajib diisi');
  if (s.length > 200) throw galat_(label + ' terlalu panjang');
  return s;
}

function bulat_(nilai, label, min) {
  const n = Number(nilai);
  if (!Number.isInteger(n)) throw galat_(label + ' harus bilangan bulat');
  if (min !== undefined && n < min) throw galat_(label + ' minimal ' + min);
  return n;
}

function pilihan_(nilai, daftar, label) {
  if (daftar.indexOf(nilai) === -1) throw galat_(label + ' harus salah satu dari: ' + daftar.join(', '));
  return nilai;
}

function jumlah_(arr, f) {
  return arr.reduce(function (t, x) { return t + f(x); }, 0);
}
