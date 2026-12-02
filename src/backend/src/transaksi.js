// BR-104, 201..203, 401..404, 501..503: customers, notas (sales, Pre-Order,
// treatment), payments, treatment status, discounts. The loyalty reward was dropped (client update 2026-11-16).

const METODE = ['tunai', 'qris', 'transfer', 'edc'];
const STATUS_ITEM = ['diterima', 'dikerjakan', 'selesai', 'diambil'];
const DP = 0.5; // D2: Pre-Order DP is exactly half

// ---- Customers (BR-201, 202). Surrogate PK + UNIQUE normalized phone number.

function normTelepon_(s) {
  let t = String(s || '').replace(/\D/g, '');
  if (t.indexOf('62') === 0) t = '0' + t.slice(2);
  else if (t.indexOf('8') === 0) t = '0' + t;
  if (!/^08\d{7,12}$/.test(t)) throw galat_('Nomor telepon tidak valid: ' + s);
  return t;
}

function aksiPelangganCari_(_, d) {
  const q = String(d.q || '').trim().toLowerCase();
  if (q.length < 3) throw galat_('Ketik minimal 3 huruf atau angka');
  const digit = q.replace(/\D/g, '');
  return baca_('PELANGGAN').filter(function (p) {
    return p.nama.toLowerCase().indexOf(q) !== -1 || (digit.length >= 3 && p.telepon.indexOf(digit.replace(/^62/, '0')) !== -1);
  }).slice(0, 20);
}

function aksiPelangganSimpan_(sesi, d) {
  const isi = { nama: teks_(d.nama, 'Nama'), telepon: normTelepon_(d.telepon) };
  const sama = cari_('PELANGGAN', 'telepon', isi.telepon);
  if (sama && sama.id_pelanggan !== d.id_pelanggan) {
    throw galat_('Nomor ' + isi.telepon + ' sudah terdaftar atas nama ' + sama.nama);
  }
  if (d.saldo_cuci_awal !== undefined) {
    if (!manajemen_(sesi)) throw galat_('Hanya owner/store manager yang boleh mengisi saldo cuci awal');
    isi.saldo_cuci_awal = bulat_(d.saldo_cuci_awal, 'Saldo cuci awal', 0);
  }
  if (!d.id_pelanggan) {
    return tambah_('PELANGGAN', Object.assign({ saldo_cuci_awal: 0, dibuat: jam_() }, isi));
  }
  const lama = Object.assign({}, wajib_('PELANGGAN', d.id_pelanggan, 'Pelanggan'));
  const baru = ubah_('PELANGGAN', d.id_pelanggan, isi);
  audit_(sesi, 'ubah_pelanggan', 'PELANGGAN', d.id_pelanggan, lama, baru);
  return baru;
}

// ---- Nota detail (derived attributes are computed here, never stored).

function indeks_(tabel, kolom) {
  const peta = {};
  baca_(tabel).forEach(function (r) { (peta[r[kolom]] = peta[r[kolom]] || []).push(r); });
  return peta;
}

function statusBayar_(terbayar, total) {
  if (terbayar >= total) return 'lunas';
  return terbayar > 0 ? 'dp' : 'belum_bayar';
}

// BR-404: ready_to_contact when every item is at least `selesai` and one is not yet picked up.
function statusNota_(items) {
  if (!items.length) return null;
  if (items.every(function (i) { return i.status === 'diambil'; })) return 'selesai';
  if (items.every(function (i) { return STATUS_ITEM.indexOf(i.status) >= 2; })) return 'ready_to_contact';
  return 'proses';
}

function penyusunNota_() {
  const idx = {
    bayar: indeks_('PEMBAYARAN', 'id_transaksi'),
    item: indeks_('ITEM_TREATMENT', 'id_transaksi'),
    dt: indeks_('DETAIL_TREATMENT', 'id_item'),
    dj: indeks_('DETAIL_PENJUALAN', 'id_transaksi'),
  };
  const varian = {};
  baca_('VARIAN').forEach(function (v) { varian[v.id_varian] = v; });
  const artikel = {};
  baca_('ARTIKEL').forEach(function (a) { artikel[a.id_artikel] = a; });
  const jenis = {};
  baca_('JENIS_TREATMENT').forEach(function (j) { jenis[j.id_jenis] = j; });

  return function (t, lengkap) {
    const bayar = idx.bayar[t.id_transaksi] || [];
    const terbayar = jumlah_(bayar, function (b) { return b.nominal; });
    const items = (idx.item[t.id_transaksi] || []).map(function (i) {
      return Object.assign({}, i, {
        treatment: (idx.dt[i.id_item] || []).map(function (d) {
          return Object.assign({}, d, { nama: jenis[d.id_jenis] ? jenis[d.id_jenis].nama : d.id_jenis });
        }),
      });
    });
    // Notas made before the one-time customer fields fall back to the saved customer.
    const p = t.nama_pelanggan ? { nama: t.nama_pelanggan, telepon: t.telepon } : t.id_pelanggan ? cari_('PELANGGAN', 'id_pelanggan', t.id_pelanggan) : null;
    const hasil = Object.assign({}, t, {
      pelanggan: p ? { nama: p.nama, telepon: p.telepon } : null,
      terbayar: terbayar,
      sisa: Math.max(0, t.total - terbayar),
      status_bayar: statusBayar_(terbayar, t.total),
      status_nota: statusNota_(items),
      jumlah_item: items.length,
    });
    if (lengkap) {
      hasil.items = items;
      hasil.pembayaran = bayar;
      hasil.produk = (idx.dj[t.id_transaksi] || []).map(function (d) {
        const v = varian[d.id_varian] || {};
        const a = artikel[v.id_artikel] || {};
        const namaArtikel = [a.merek, a.nama].filter(Boolean).join(' ');
        return Object.assign({}, d, { artikel: namaArtikel, ukuran: v.ukuran || '', nama: [namaArtikel, v.ukuran].filter(Boolean).join(' ') });
      });
      const peg = cari_('PEGAWAI', 'id_pegawai', t.id_pegawai);
      hasil.nama_pegawai = peg ? peg.nama : t.id_pegawai;
    }
    return hasil;
  };
}

function aksiTransaksiDetail_(_, d) {
  return penyusunNota_()(wajib_('TRANSAKSI', d.id_transaksi, 'Nota'), true);
}

// Filters: hari_ini (default), proses (treatment not finished), belum_lunas, po, cari.
function aksiTransaksiDaftar_(sesi, d) {
  const susun = penyusunNota_();
  const filter = d.filter || 'hari_ini';
  const hari = hariIni_();
  const q = String(d.q || '').toLowerCase();
  return baca_('TRANSAKSI').filter(function (t) { return t.id_cabang === sesi.id_cabang; })
    .map(function (t) { return susun(t, false); })
    .filter(function (t) {
      if (filter === 'hari_ini') return t.waktu.indexOf(hari) === 0;
      if (t.status !== 'aktif') return false;
      if (filter === 'proses') return t.status_nota === 'proses' || t.status_nota === 'ready_to_contact';
      if (filter === 'belum_lunas') return t.status_bayar !== 'lunas';
      if (filter === 'po') return t.is_po && !t.waktu_serah;
      if (filter === 'cari') {
        return t.id_transaksi.toLowerCase().indexOf(q) !== -1 ||
          (t.pelanggan && (t.pelanggan.nama.toLowerCase().indexOf(q) !== -1 || t.pelanggan.telepon.indexOf(q) !== -1));
      }
      return true;
    })
    .reverse().slice(0, 100);
}

// ---- Create a nota.

// One payment method per nota (store decision); later payments (pelunasan) are separate rows.
function validasiPembayaran_(daftar) {
  const isi = (daftar || []).filter(function (b) { return Number(b.nominal) > 0; });
  if (isi.length > 1) throw galat_('Pilih satu metode bayar saja');
  return isi.map(function (b) {
    return { metode: pilihan_(b.metode, METODE, 'Metode bayar'), nominal: bulat_(b.nominal, 'Nominal bayar', 1) };
  });
}

// Products to sell: merges duplicate variants, snapshots the price after the
// article's discount, and checks stock unless the goods leave later (Pre-Order).
function siapkanProduk_(sesi, produkIn, cekStok) {
  const qtyVarian = {};
  produkIn.forEach(function (p) {
    const v = wajibAktif_('VARIAN', p.id_varian, 'Varian');
    qtyVarian[v.id_varian] = (qtyVarian[v.id_varian] || 0) + bulat_(p.qty, 'Jumlah', 1);
  });
  return Object.keys(qtyVarian).map(function (id) {
    const v = cari_('VARIAN', 'id_varian', id);
    if (cekStok) {
      const ada = stok_(id, sesi.id_cabang);
      if (ada < qtyVarian[id]) throw galat_('Stok ' + id + ' tidak cukup (sisa ' + ada + ')');
    }
    return { id_varian: id, qty: qtyVarian[id], harga_satuan: hargaAkhir_(wajib_('ARTIKEL', v.id_artikel, 'Artikel')), ref_detail: '' };
  });
}

// Writes a validated nota with its lines, stock movements and payments.
function tulisNota_(sesi, kepala, produk, items, bayar) {
  const waktu = jam_();
  const tanggal = waktu.slice(0, 10);
  const t = tambah_('TRANSAKSI', Object.assign({
    id_transaksi: idBaru_('NT-' + tanggal.replace(/-/g, '') + '-', 3),
    waktu: waktu, id_cabang: sesi.id_cabang, id_pegawai: sesi.id_pegawai, status: 'aktif',
    waktu_serah: kepala.is_po || !produk.length ? '' : waktu,
  }, kepala));
  produk.forEach(function (p) {
    tambah_('DETAIL_PENJUALAN', Object.assign({ id_transaksi: t.id_transaksi }, p));
    if (!t.is_po) catatMutasi_(sesi, p.id_varian, -p.qty, p.qty < 0 ? 'tukar' : 'jual', { ref: t.id_transaksi });
  });
  items.forEach(function (i) {
    const it = tambah_('ITEM_TREATMENT', {
      id_transaksi: t.id_transaksi, deskripsi: i.deskripsi, status: 'diterima',
      estimasi_selesai: i.estimasi, gratis: false, diperbarui: waktu,
      merek: i.merek, warna: i.warna, ukuran: i.ukuran, tali: i.tali,
    });
    i.detail.forEach(function (x) { tambah_('DETAIL_TREATMENT', Object.assign({ id_item: it.id_item }, x)); });
  });
  bayar.forEach(function (b) {
    tambah_('PEMBAYARAN', Object.assign({ id_transaksi: t.id_transaksi, waktu: waktu, id_cabang: sesi.id_cabang, id_pegawai: sesi.id_pegawai }, b));
  });
  return penyusunNota_()(t, true);
}

// Estimated finish: a time today for Flash treatments, otherwise a date.
function estimasi_(menit) {
  return menit < 24 * 60 ? menitLagi_(menit) : tambahHari_(hariIni_(), Math.ceil(menit / (24 * 60)));
}

// Validates everything first, then writes. A rejected nota leaves no rows behind.
function aksiTransaksiBuat_(sesi, d) {
  const isPo = d.is_po === true;
  const produkIn = d.produk || [];
  const treatmentIn = d.treatment || [];
  if (!produkIn.length && !treatmentIn.length) throw galat_('Nota masih kosong');
  if (isPo && treatmentIn.length) throw galat_('Pre-Order hanya untuk produk, bukan treatment');
  // D8 + E6: every nota names its customer, typed once per nota (no saved customer list).
  const pelanggan = { nama_pelanggan: teks_(d.nama, 'Nama pelanggan'), telepon: normTelepon_(d.telepon) };

  const produk = siapkanProduk_(sesi, produkIn, !isPo);

  const items = treatmentIn.map(function (it) {
    const sepatu = { merek: merek_(it.merek), warna: teks_(it.warna, 'Warna', false), ukuran: teks_(it.ukuran, 'Ukuran', false), tali: teks_(it.tali, 'Tali sepatu', false) };
    const deskripsi = [sepatu.merek, sepatu.warna, sepatu.ukuran].filter(Boolean).join(' ');
    if (!it.jenis || !it.jenis.length) throw galat_('Pilih minimal satu treatment untuk ' + deskripsi);
    const dipakai = {};
    let durasi = 0;
    const detail = it.jenis.map(function (x) {
      const j = wajibAktif_('JENIS_TREATMENT', x.id_jenis, 'Treatment');
      if (dipakai[j.id_jenis]) throw galat_(j.nama + ' dipilih dua kali untuk ' + deskripsi);
      dipakai[j.id_jenis] = true;
      durasi = Math.max(durasi, j.durasi_menit);
      // "Start from" prices: the typed price may not go below the list price.
      const harga = j.harga_bebas ? bulat_(x.harga, 'Harga ' + j.nama, j.harga) : j.harga;
      return { id_jenis: j.id_jenis, harga: harga };
    });
    return Object.assign(sepatu, { deskripsi: deskripsi, detail: detail, estimasi: estimasi_(durasi) });
  });

  const total = jumlah_(produk, function (p) { return p.qty * p.harga_satuan; }) +
    jumlah_(items, function (i) { return jumlah_(i.detail, function (x) { return x.harga; }); });

  const bayar = validasiPembayaran_(d.pembayaran);
  const dibayar = jumlah_(bayar, function (b) { return b.nominal; });
  if (dibayar > total) throw galat_('Pembayaran melebihi total (' + total + ')');
  if (isPo) {
    const dp = Math.ceil(total * DP);
    if (bayar.length !== 1 || (dibayar !== dp && dibayar !== total)) throw galat_('DP Pre-Order 50%: ' + dp + ' (atau lunas ' + total + '), satu kali bayar');
  } else if (produk.length && dibayar < total) {
    throw galat_('Penjualan produk harus lunas (' + total + ')');
  } else if (dibayar > 0 && dibayar < total) {
    throw galat_('Treatment tidak bisa DP: bayar lunas sekarang atau saat diambil');
  }

  return tulisNota_(sesi, {
    nama_pelanggan: pelanggan.nama_pelanggan, telepon: pelanggan.telepon, is_po: isPo, subtotal: total, potongan: 0, total: total,
    catatan: teks_(d.catatan, 'Catatan', false),
  }, produk, items, bayar);
}

// D9: no cash refund; the item goes back to stock and the customer takes other
// goods. The new nota holds the returned line (negative qty at the old price)
// and the new lines. The customer pays any difference; a smaller value is not
// refunded (kept as a negative potongan so revenue stays what was paid).
function aksiTukarBarang_(sesi, d) {
  const asal = wajib_('DETAIL_PENJUALAN', d.id_detail, 'Baris nota');
  const tAsal = notaAktif_(asal.id_transaksi);
  if (asal.qty <= 0) throw galat_('Baris ini adalah barang tukar, bukan barang yang dibeli');
  if (tAsal.is_po && !tAsal.waktu_serah) throw galat_('Barang Pre-Order belum diserahkan');
  const qty = bulat_(d.qty, 'Jumlah tukar', 1);
  const aktif = {};
  baca_('TRANSAKSI').forEach(function (t) { if (t.status === 'aktif') aktif[t.id_transaksi] = true; });
  const sudah = -jumlah_(baca_('DETAIL_PENJUALAN').filter(function (x) { return x.ref_detail === asal.id_detail && aktif[x.id_transaksi]; }), function (x) { return x.qty; });
  if (sudah + qty > asal.qty) throw galat_('Barang ini sudah ditukar (sisa yang bisa ditukar ' + (asal.qty - sudah) + ')');
  if (!d.produk || !d.produk.length) throw galat_('Pilih barang pengganti');

  const produk = [{ id_varian: asal.id_varian, qty: -qty, harga_satuan: asal.harga_satuan, ref_detail: asal.id_detail }]
    .concat(siapkanProduk_(sesi, d.produk, true));
  const subtotal = jumlah_(produk, function (p) { return p.qty * p.harga_satuan; });
  const total = Math.max(0, subtotal);
  const bayar = validasiPembayaran_(d.pembayaran);
  if (jumlah_(bayar, function (b) { return b.nominal; }) !== total) throw galat_('Penukaran harus lunas (selisih ' + total + ')');
  return tulisNota_(sesi, {
    id_pelanggan: tAsal.id_pelanggan, nama_pelanggan: tAsal.nama_pelanggan, telepon: tAsal.telepon, is_po: false, subtotal: subtotal, potongan: subtotal - total, total: total,
    catatan: 'Tukar dari ' + tAsal.id_transaksi,
  }, produk, [], bayar);
}

// ---- Follow-up actions on a nota.

function notaAktif_(id) {
  const t = wajib_('TRANSAKSI', id, 'Nota');
  if (t.status !== 'aktif') throw galat_('Nota ' + id + ' sudah dibatalkan');
  return t;
}

function terbayar_(id) {
  return jumlah_(saring_('PEMBAYARAN', 'id_transaksi', id), function (b) { return b.nominal; });
}

// Settles the rest in one payment: Pre-Order balance (D2) or treatment at pickup (E9).
function aksiBayar_(sesi, d) {
  const t = notaAktif_(d.id_transaksi);
  const sisa = t.total - terbayar_(t.id_transaksi);
  if (sisa <= 0) throw galat_('Nota sudah lunas');
  const b = validasiPembayaran_([{ metode: d.metode, nominal: d.nominal }])[0];
  if (!b || b.nominal !== sisa) throw galat_('Pembayaran harus sebesar sisa tagihan (' + sisa + ')');
  tambah_('PEMBAYARAN', Object.assign({ id_transaksi: t.id_transaksi, waktu: jam_(), id_cabang: sesi.id_cabang, id_pegawai: sesi.id_pegawai }, b));
  return penyusunNota_()(t, true);
}

// BR-502: Pre-Order goods leave the store only when Fully Paid; stock drops then.
function aksiSerahPo_(sesi, d) {
  const t = notaAktif_(d.id_transaksi);
  if (!t.is_po) throw galat_('Nota ini bukan Pre-Order');
  if (t.waktu_serah) throw galat_('Barang sudah diserahkan');
  if (terbayar_(t.id_transaksi) < t.total) throw galat_('Pre-Order belum lunas');
  const detail = saring_('DETAIL_PENJUALAN', 'id_transaksi', t.id_transaksi);
  detail.forEach(function (p) {
    const ada = stok_(p.id_varian, sesi.id_cabang);
    if (ada < p.qty) throw galat_('Stok ' + p.id_varian + ' belum cukup (sisa ' + ada + '). Catat restock dulu');
  });
  detail.forEach(function (p) { catatMutasi_(sesi, p.id_varian, -p.qty, 'jual', { ref: t.id_transaksi }); });
  return penyusunNota_()(ubah_('TRANSAKSI', t.id_transaksi, { waktu_serah: jam_() }), true);
}

// Cancel: allowed the same day, or for a Pre-Order not yet handed over. Stock
// moves back through reversing ledger rows. A cancelled sale is refunded by hand;
// a cancelled Pre-Order's DP is forfeited (D3) and still counts as money in.
function aksiTransaksiBatal_(sesi, d) {
  const t = notaAktif_(d.id_transaksi);
  const alasan = teks_(d.alasan, 'Alasan batal');
  const poBelumSerah = t.is_po && !t.waktu_serah;
  if (!poBelumSerah && t.waktu.slice(0, 10) !== hariIni_()) throw galat_('Hanya nota hari ini atau Pre-Order yang belum diserahkan yang bisa dibatalkan');
  saring_('MUTASI_STOK', 'ref', t.id_transaksi).forEach(function (m) {
    if (m.jenis === 'jual' || m.jenis === 'tukar') catatMutasi_(Object.assign({}, sesi, { id_cabang: m.id_cabang }), m.id_varian, -m.qty, 'opname', { ref: t.id_transaksi, alasan: 'batal: ' + alasan });
  });
  const lama = Object.assign({}, t);
  const baru = ubah_('TRANSAKSI', t.id_transaksi, { status: 'batal' });
  audit_(sesi, 'batal_transaksi: ' + alasan, 'TRANSAKSI', t.id_transaksi, lama, baru);
  return penyusunNota_()(baru, true);
}

// BR-403 + E7/E8: one status per pair; forward one step at a time; going back
// needs the owner or store manager and is audited.
function aksiItemStatus_(sesi, d) {
  const item = wajib_('ITEM_TREATMENT', d.id_item, 'Item');
  const t = notaAktif_(item.id_transaksi);
  const dari = STATUS_ITEM.indexOf(item.status);
  const ke = STATUS_ITEM.indexOf(pilihan_(d.status, STATUS_ITEM, 'Status'));
  if (ke === dari) throw galat_('Status sudah ' + d.status);
  if (ke > dari + 1) throw galat_('Status harus berurutan: ' + STATUS_ITEM.join(' > '));
  if (ke < dari && !manajemen_(sesi)) throw galat_('Hanya owner/store manager yang boleh mengembalikan status');
  if (d.status === 'diambil' && terbayar_(t.id_transaksi) < t.total) throw galat_('Nota belum lunas, barang belum boleh diambil');
  const lama = Object.assign({}, item);
  const baru = ubah_('ITEM_TREATMENT', item.id_item, { status: d.status, diperbarui: jam_() });
  if (ke < dari) audit_(sesi, 'status_mundur', 'ITEM_TREATMENT', item.id_item, lama, baru);
  return penyusunNota_()(t, true);
}

// ---- Master data owned by this module (owner and store manager).

function aksiJenisTreatmentSimpan_(sesi, d) {
  const isi = {
    nama: teks_(d.nama, 'Nama treatment'),
    kategori: pilihan_(d.kategori, ['Main', 'Flash', 'Special'], 'Kategori'),
    harga: bulat_(d.harga, 'Harga', 0),
    harga_bebas: d.harga_bebas === true,
    durasi_menit: bulat_(d.durasi_menit, 'Durasi', 0),
    aktif: d.aktif !== false,
  };
  if (!d.id_jenis) return tambah_('JENIS_TREATMENT', isi);
  const lama = Object.assign({}, wajib_('JENIS_TREATMENT', d.id_jenis, 'Treatment'));
  const baru = ubah_('JENIS_TREATMENT', d.id_jenis, isi);
  audit_(sesi, 'ubah_treatment', 'JENIS_TREATMENT', d.id_jenis, lama, baru);
  return baru;
}
