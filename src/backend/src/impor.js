// Opening stock import (the load step of an ETL). scripts/stok_awal.py turns the
// store's stock-opname workbook into a flat staging table (stok_awal.csv). Import
// that file into a sheet named IMPOR_STOK, then run imporStokAwal from the editor.
// Every row is validated before the first write; the writes are bulk.

const SUPPLIER_STOK_AWAL = 'Stok awal';

function imporStokAwal() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('IMPOR_STOK');
  if (!sh) throw new Error('Sheet IMPOR_STOK belum ada. Impor stok_awal.csv ke sheet baru bernama IMPOR_STOK.');
  const nilai = sh.getDataRange().getValues();
  const kepala = nilai[0].map(String);
  const baris = nilai.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); }).map(function (r) {
    const o = {};
    kepala.forEach(function (k, i) { o[k] = r[i]; });
    return o;
  });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Server sibuk, coba lagi');
  try {
    resetCache_();
    const hasil = imporStokAwal_(baris);
    SpreadsheetApp.flush();
    Logger.log('Impor selesai: ' + JSON.stringify(hasil) + '. Sheet IMPOR_STOK boleh dihapus.');
  } finally {
    lock.releaseLock();
  }
}

// Staging row: baris_xlsx cabang kategori merek nama ukuran qty harga_jual harga_sale catatan.
// Articles are matched on (merek, nama) without case, variants on (article, size).
// Existing articles keep their price; a sale price below the price becomes the potongan.
function imporStokAwal_(baris) {
  const galat = [];
  const isi = [];
  baris.forEach(function (r) {
    try {
      isi.push({
        baris: r.baris_xlsx,
        id_cabang: wajibAktif_('CABANG', String(r.cabang), 'Cabang').id_cabang,
        kategori: pilihan_(r.kategori, KATEGORI_PRODUK, 'Kategori'),
        merek: merek_(r.merek),
        nama: teks_(r.nama, 'Nama artikel'),
        ukuran: teks_(r.ukuran, 'Ukuran', false),
        qty: bulat_(r.qty, 'Jumlah', 0),
        harga_jual: bulat_(r.harga_jual, 'Harga jual', 0),
        harga_sale: bulat_(r.harga_sale || 0, 'Harga sale', 0),
        catatan: teks_(r.catatan, 'Catatan', false),
      });
    } catch (e) {
      galat.push('baris ' + r.baris_xlsx + ': ' + e.message);
    }
  });
  const cabang = [];
  isi.forEach(function (r) { if (cabang.indexOf(r.id_cabang) === -1) cabang.push(r.id_cabang); });
  cabang.forEach(function (c) {
    const sudah = baca_('MUTASI_STOK').some(function (m) { return m.id_cabang === c && m.supplier === SUPPLIER_STOK_AWAL; });
    if (sudah) galat.unshift('Stok awal cabang ' + c + ' sudah pernah diimpor');
  });
  if (galat.length) {
    throw galat_('Impor dibatalkan, tidak ada yang ditulis:\n' + galat.slice(0, 30).join('\n') +
      (galat.length > 30 ? '\n... dan ' + (galat.length - 30) + ' lagi' : ''));
  }

  const kunci = function (merek, nama) { return (merek + '|' + nama).toLowerCase(); };
  const artikel = {};
  baca_('ARTIKEL').forEach(function (a) { artikel[kunci(a.merek, a.nama)] = a; });
  const varian = {};
  baca_('VARIAN').forEach(function (v) { varian[(v.id_artikel + '|' + v.ukuran).toLowerCase()] = v; });

  // Stage 1: new articles.
  const artikelBaru = [];
  isi.forEach(function (r) {
    const k = kunci(r.merek, r.nama);
    if (artikel[k]) return;
    const potongan = r.harga_sale > 0 && r.harga_sale < r.harga_jual ? r.harga_jual - r.harga_sale : 0;
    artikel[k] = { kategori: r.kategori, merek: r.merek, nama: r.nama, harga_jual: r.harga_jual, potongan: potongan, aktif: true };
    artikelBaru.push(artikel[k]);
  });
  tambahBanyak_('ARTIKEL', artikelBaru);

  // Stage 2: variants, then one restock row per staging row with stock.
  const varianBaru = [];
  const mutasi = [];
  const owner = baca_('PEGAWAI').find(function (p) { return p.role === 'owner'; });
  isi.forEach(function (r) {
    const a = artikel[kunci(r.merek, r.nama)];
    const kv = (a.id_artikel + '|' + r.ukuran).toLowerCase();
    if (!varian[kv]) {
      varian[kv] = { id_artikel: a.id_artikel, ukuran: r.ukuran, aktif: true };
      varianBaru.push(varian[kv]);
    }
    if (r.qty > 0) mutasi.push({ r: r, v: varian[kv] });
  });
  tambahBanyak_('VARIAN', varianBaru);
  const waktu = jam_();
  tambahBanyak_('MUTASI_STOK', mutasi.map(function (m) {
    return {
      waktu: waktu, id_varian: m.v.id_varian, id_cabang: m.r.id_cabang, qty: m.r.qty, jenis: 'restock',
      ref: 'xlsx baris ' + m.r.baris, harga_beli: 0, supplier: SUPPLIER_STOK_AWAL, alasan: m.r.catatan, id_pegawai: owner.id_pegawai,
    };
  }));

  const hasil = { artikel: artikelBaru.length, varian: varianBaru.length, mutasi: mutasi.length };
  audit_({ id_pegawai: owner.id_pegawai }, 'impor_stok_awal', 'MUTASI_STOK', cabang.join(','), null, hasil);
  return hasil;
}
