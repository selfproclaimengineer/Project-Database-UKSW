// BR-301..305: articles, variants, and the stock ledger (MUTASI_STOK).
// Stock is never typed in: stock(variant, branch) = SUM(qty) of its ledger rows.

// B9: goods sold besides shoes.
const KATEGORI_PRODUK = ['Sepatu', 'Sandal', 'Kaos kaki', 'Topi', 'Tas', 'Kaos', 'Jaket', 'Tali sepatu', 'Lainnya'];
// B7: besides sales and restock, stock changes through loss, damage, defects, giveaways and promos.
const ALASAN_OPNAME = ['hilang', 'rusak', 'defect', 'giveaway', 'salah_catat', 'lainnya'];

// ponytail: full ledger scan per request; fine for thousands of rows, add a
// periodic stock snapshot sheet if MUTASI_STOK grows past ~50k rows.
function stokPerVarian_(id_cabang) {
  const peta = {};
  baca_('MUTASI_STOK').forEach(function (m) {
    if (m.id_cabang === id_cabang) peta[m.id_varian] = (peta[m.id_varian] || 0) + m.qty;
  });
  return peta;
}

function stok_(id_varian, id_cabang) {
  return stokPerVarian_(id_cabang)[id_varian] || 0;
}

function catatMutasi_(sesi, id_varian, qty, jenis, lain) {
  return tambah_('MUTASI_STOK', Object.assign({
    waktu: jam_(), id_varian: id_varian, id_cabang: sesi.id_cabang, qty: qty, jenis: jenis,
    ref: '', harga_beli: 0, supplier: '', alasan: '', id_pegawai: sesi.id_pegawai,
  }, lain || {}));
}

function manajemen_(sesi) {
  return sesi.role === 'owner' || sesi.role === 'manager';
}

// D4: price after the article's potongan (derived, never stored on the article).
function hargaAkhir_(artikel) {
  return artikel.harga_jual - Math.min(artikel.potongan, artikel.harga_jual);
}

const BATAS_CARI = 30;
const KETERSEDIAAN = ['semua', 'ada', 'habis'];

// Stock search. Every word of q must appear in category, brand or name; ukuran
// and ketersediaan narrow the sizes shown, and an article with no size left is
// dropped. The price range (either end optional) applies to the price after
// potongan. Returns at most BATAS_CARI articles plus how many more match.
function aksiStokDaftar_(sesi, d) {
  const id_cabang = d.id_cabang || sesi.id_cabang;
  const kata = String(d.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const ukuran = String(d.ukuran || '').trim().toLowerCase();
  const ada = pilihan_(d.ketersediaan || 'semua', KETERSEDIAAN, 'Ketersediaan');
  const min = d.harga_min === undefined || d.harga_min === '' ? null : bulat_(d.harga_min, 'Harga minimal', 0);
  const maks = d.harga_maks === undefined || d.harga_maks === '' ? null : bulat_(d.harga_maks, 'Harga maksimal', 0);
  const saringVarian = ukuran || ada !== 'semua';
  const stok = stokPerVarian_(id_cabang);
  const varian = baca_('VARIAN');
  const hasil = [];
  baca_('ARTIKEL').forEach(function (a) {
    if (!d.semua && !a.aktif) return;
    const teks = (a.kategori + ' ' + a.merek + ' ' + a.nama).toLowerCase();
    if (!kata.every(function (k) { return teks.indexOf(k) !== -1; })) return;
    const harga = hargaAkhir_(a);
    if ((min !== null && harga < min) || (maks !== null && harga > maks)) return;
    const vs = varian.filter(function (v) { return v.id_artikel === a.id_artikel && (d.semua || v.aktif); })
      .map(function (v) { return Object.assign({}, v, { stok: stok[v.id_varian] || 0 }); })
      .filter(function (v) {
        return (!ukuran || v.ukuran.toLowerCase() === ukuran) &&
          (ada === 'semua' || (ada === 'ada' ? v.stok > 0 : v.stok <= 0));
      });
    if (saringVarian && !vs.length) return;
    hasil.push(Object.assign({}, a, { harga_akhir: harga, varian: vs }));
  });
  return { artikel: hasil.slice(0, BATAS_CARI), lebih: Math.max(0, hasil.length - BATAS_CARI) };
}

// B1/B2: brand + article name; a different colour is a different article, so the price lives here.
// Shopkeepers may add articles; only management changes an existing one or sets its potongan.
// Brands are standardized to capitals with single spaces, so "Vans" and "VANS " are one brand.
function merek_(nilai) {
  return teks_(nilai, 'Merek').replace(/\s+/g, ' ').toUpperCase();
}

function aksiArtikelSimpan_(sesi, d) {
  if (d.id_artikel && !manajemen_(sesi)) throw galat_('Hanya owner/store manager yang boleh mengubah artikel');
  const isi = {
    kategori: pilihan_(d.kategori, KATEGORI_PRODUK, 'Kategori'),
    merek: merek_(d.merek), nama: teks_(d.nama, 'Nama artikel'),
    harga_jual: bulat_(d.harga_jual, 'Harga jual', 0),
    potongan: manajemen_(sesi) ? bulat_(d.potongan || 0, 'Potongan', 0) : 0,
    aktif: d.aktif !== false,
  };
  if (isi.potongan > isi.harga_jual) throw galat_('Potongan tidak boleh lebih dari harga jual');
  const sama = baca_('ARTIKEL').find(function (a) {
    return a.id_artikel !== d.id_artikel && a.merek.toLowerCase() === isi.merek.toLowerCase() && a.nama.toLowerCase() === isi.nama.toLowerCase();
  });
  if (sama) throw galat_('Artikel ' + isi.merek + ' ' + isi.nama + ' sudah ada (' + sama.id_artikel + ')');
  if (!d.id_artikel) return tambah_('ARTIKEL', isi);
  const lama = Object.assign({}, wajib_('ARTIKEL', d.id_artikel, 'Artikel'));
  const baru = ubah_('ARTIKEL', d.id_artikel, isi);
  audit_(sesi, 'ubah_artikel', 'ARTIKEL', d.id_artikel, lama, baru);
  return baru;
}

// UNIQUE(id_artikel, ukuran), compared without case. Size is text: "43 1/3", "XL", or empty.
function aksiVarianSimpan_(sesi, d) {
  const isi = {
    id_artikel: wajib_('ARTIKEL', d.id_artikel, 'Artikel').id_artikel,
    ukuran: teks_(d.ukuran, 'Ukuran', false),
    aktif: d.aktif !== false,
  };
  const sama = baca_('VARIAN').find(function (v) {
    return v.id_varian !== d.id_varian && v.id_artikel === isi.id_artikel && v.ukuran.toLowerCase() === isi.ukuran.toLowerCase();
  });
  if (sama) throw galat_('Ukuran ' + (isi.ukuran || '(tanpa ukuran)') + ' sudah ada (' + sama.id_varian + ')');
  if (!d.id_varian) return tambah_('VARIAN', isi);
  const lama = Object.assign({}, wajib_('VARIAN', d.id_varian, 'Varian'));
  const baru = ubah_('VARIAN', d.id_varian, isi);
  audit_(sesi, 'ubah_varian', 'VARIAN', d.id_varian, lama, baru);
  return baru;
}

// BR-304 + B3: stock in from a supplier. The purchase price may be left empty (0)
// and filled in later by management.
function aksiRestock_(sesi, d) {
  const v = wajibAktif_('VARIAN', d.id_varian, 'Varian');
  const m = catatMutasi_(sesi, v.id_varian, bulat_(d.qty, 'Jumlah', 1), 'restock', {
    harga_beli: d.harga_beli ? bulat_(d.harga_beli, 'Harga beli', 0) : 0, supplier: teks_(d.supplier, 'Supplier', false),
  });
  return { mutasi: m, stok: stok_(v.id_varian, sesi.id_cabang) };
}

// One delivery of one article: several sizes in one request. Every row is checked
// before the first write (Sheets has no rollback), so it is all or nothing.
// A size not yet listed is created; an inactive size comes back.
function aksiRestockBanyak_(sesi, d) {
  const artikel = wajibAktif_('ARTIKEL', d.id_artikel, 'Artikel');
  const baris = (d.baris || []).map(function (b) {
    const ukuran = teks_(b.ukuran, 'Ukuran', false);
    return { ukuran: ukuran, qty: bulat_(b.qty, 'Jumlah ukuran ' + (ukuran || '(tanpa ukuran)'), 1) };
  });
  if (!baris.length) throw galat_('Isi minimal satu ukuran');
  baris.forEach(function (b, i) {
    if (baris.findIndex(function (x) { return x.ukuran.toLowerCase() === b.ukuran.toLowerCase(); }) !== i) {
      throw galat_('Ukuran ' + (b.ukuran || '(tanpa ukuran)') + ' ditulis dua kali');
    }
  });
  const pembelian = {
    harga_beli: d.harga_beli ? bulat_(d.harga_beli, 'Harga beli', 0) : 0, supplier: teks_(d.supplier, 'Supplier', false),
  };

  const varianArtikel = baca_('VARIAN').filter(function (v) { return v.id_artikel === artikel.id_artikel; });
  const varian = baris.map(function (b) {
    let v = varianArtikel.find(function (x) { return x.ukuran.toLowerCase() === b.ukuran.toLowerCase(); });
    if (!v) v = tambah_('VARIAN', { id_artikel: artikel.id_artikel, ukuran: b.ukuran, aktif: true });
    else if (!v.aktif) v = ubah_('VARIAN', v.id_varian, { aktif: true });
    catatMutasi_(sesi, v.id_varian, b.qty, 'restock', pembelian);
    return { id_varian: v.id_varian, ukuran: v.ukuran, stok: stok_(v.id_varian, sesi.id_cabang) };
  });
  return { artikel: artikel, varian: varian };
}

// B3: only the purchase price of a restock row may change; the quantity never does.
function aksiHargaBeliUbah_(sesi, d) {
  const lama = Object.assign({}, wajib_('MUTASI_STOK', d.id_mutasi, 'Mutasi'));
  if (lama.jenis !== 'restock') throw galat_('Harga beli hanya ada di baris restock');
  const baru = ubah_('MUTASI_STOK', lama.id_mutasi, { harga_beli: bulat_(d.harga_beli, 'Harga beli', 0) });
  audit_(sesi, 'ubah_harga_beli', 'MUTASI_STOK', lama.id_mutasi, lama, baru);
  return baru;
}

// BR-305: user enters the physical count; the ledger gets the difference with a reason.
function aksiOpname_(sesi, d) {
  const v = wajib_('VARIAN', d.id_varian, 'Varian');
  const fisik = bulat_(d.stok_fisik, 'Stok fisik', 0);
  const selisih = fisik - stok_(v.id_varian, sesi.id_cabang);
  if (selisih === 0) return { mutasi: null, stok: fisik };
  const alasan = pilihan_(d.alasan, ALASAN_OPNAME, 'Alasan selisih');
  const catatan = teks_(d.catatan, 'Catatan', alasan === 'lainnya');
  const m = catatMutasi_(sesi, v.id_varian, selisih, 'opname', { alasan: catatan ? alasan + ': ' + catatan : alasan });
  return { mutasi: m, stok: fisik };
}

// Move goods to another branch: one row out here, one row in there.
function aksiTransferStok_(sesi, d) {
  const v = wajibAktif_('VARIAN', d.id_varian, 'Varian');
  const ke = wajibAktif_('CABANG', d.ke_cabang, 'Cabang tujuan');
  if (ke.id_cabang === sesi.id_cabang) throw galat_('Pilih cabang lain sebagai tujuan');
  const qty = bulat_(d.qty, 'Jumlah', 1);
  const ada = stok_(v.id_varian, sesi.id_cabang);
  if (ada < qty) throw galat_('Stok ' + v.id_varian + ' tidak cukup (sisa ' + ada + ')');
  catatMutasi_(sesi, v.id_varian, -qty, 'transfer', { ref: ke.id_cabang });
  catatMutasi_(Object.assign({}, sesi, { id_cabang: ke.id_cabang }), v.id_varian, qty, 'transfer', { ref: sesi.id_cabang });
  return { stok: stok_(v.id_varian, sesi.id_cabang) };
}

// Purchase prices are for the owner and store manager only (B3).
function aksiMutasiDaftar_(sesi, d) {
  const id_cabang = d.id_cabang || sesi.id_cabang;
  return baca_('MUTASI_STOK').filter(function (m) {
    return m.id_cabang === id_cabang && (!d.id_varian || m.id_varian === d.id_varian);
  }).slice(-200).reverse().map(function (m) {
    return manajemen_(sesi) ? m : Object.assign({}, m, { harga_beli: undefined });
  });
}
