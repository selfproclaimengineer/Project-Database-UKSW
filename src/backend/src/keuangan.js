// BR-601..604: daily expenses, Daily Settlement, cash closing, monthly recap.
// Reports are computed on request from the base tables; nothing derived is stored.

// C3: expenses under 500k come from the cash drawer; larger ones the owner transfers.
const BATAS_KAS = 500000;

function sumber_(p) {
  return p.nominal < BATAS_KAS ? 'kas' : 'transfer_owner';
}

function denganSumber_(p) {
  return Object.assign({}, p, { sumber: sumber_(p) });
}

// BR-601 + C1/C2: one expense group; a shopkeeper's entry waits for the owner or
// store manager to approve it (the receipt photo goes to the WhatsApp group).
// The date is always today (server clock), so entries cannot be backdated.
function aksiPengeluaranTambah_(sesi, d) {
  if (cari_('TUTUP_KAS', 'id_tutup', idTutup_(hariIni_(), sesi.id_cabang))) throw galat_('Kas hari ini sudah ditutup');
  const disetujui = manajemen_(sesi);
  return denganSumber_(tambah_('PENGELUARAN', {
    tanggal: hariIni_(), id_cabang: sesi.id_cabang,
    nominal: bulat_(d.nominal, 'Nominal', 1), deskripsi: teks_(d.deskripsi, 'Deskripsi'),
    id_pegawai: sesi.id_pegawai, disetujui: disetujui, disetujui_oleh: disetujui ? sesi.id_pegawai : '',
  }));
}

function aksiPengeluaranSetujui_(sesi, d) {
  const p = wajib_('PENGELUARAN', d.id_pengeluaran, 'Pengeluaran');
  if (p.disetujui) throw galat_('Pengeluaran ini sudah disetujui');
  return denganSumber_(ubah_('PENGELUARAN', p.id_pengeluaran, { disetujui: true, disetujui_oleh: sesi.id_pegawai }));
}

function aksiPengeluaranDaftar_(sesi, d) {
  const tanggal = d.tanggal || hariIni_();
  return baca_('PENGELUARAN').filter(function (p) { return p.tanggal === tanggal && p.id_cabang === sesi.id_cabang; }).map(denganSumber_);
}

// Natural key as PK: one closing per branch per day, enforced by the key itself.
function idTutup_(tanggal, id_cabang) {
  return 'TK-' + tanggal + '-' + id_cabang;
}

// Cash basis (C5): a payment counts on the day it was received. Payments of a
// cancelled sale were refunded, so they drop out; a cancelled Pre-Order's DP is
// forfeited (D3), so it stays.
function pembayaranDiakui_() {
  const nota = {};
  baca_('TRANSAKSI').forEach(function (t) { nota[t.id_transaksi] = t; });
  return baca_('PEMBAYARAN').filter(function (b) {
    const t = nota[b.id_transaksi];
    return t && (t.status === 'aktif' || t.is_po);
  });
}

function perMetode_() {
  const o = {};
  METODE.forEach(function (m) { o[m] = 0; });
  return o;
}

// BR-602: money received that day by payment method, and the cash expected in the drawer.
function settlement_(tanggal, id_cabang) {
  const masuk = perMetode_();
  const nota = {};
  pembayaranDiakui_().forEach(function (b) {
    if (b.id_cabang === id_cabang && b.waktu.indexOf(tanggal) === 0) {
      masuk[b.metode] += b.nominal;
      nota[b.id_transaksi] = true;
    }
  });
  const pengeluaran = baca_('PENGELUARAN').filter(function (p) { return p.id_cabang === id_cabang && p.tanggal === tanggal; }).map(denganSumber_);
  const keluarKas = jumlah_(pengeluaran.filter(function (p) { return p.sumber === 'kas'; }), function (p) { return p.nominal; });
  return {
    tanggal: tanggal,
    id_cabang: id_cabang,
    pemasukan: masuk,
    total_pemasukan: jumlah_(METODE, function (m) { return masuk[m]; }),
    jumlah_nota_dibayar: Object.keys(nota).length,
    daftar_pengeluaran: pengeluaran,
    total_pengeluaran: jumlah_(pengeluaran, function (p) { return p.nominal; }),
    total_pengeluaran_kas: keluarKas,
    kas_seharusnya: masuk.tunai - keluarKas,
    tutup_kas: cari_('TUTUP_KAS', 'id_tutup', idTutup_(tanggal, id_cabang)),
  };
}

// Shopkeepers see today only; owner and store manager can pick any date and branch.
function aksiSettlement_(sesi, d) {
  const boleh = manajemen_(sesi);
  return settlement_(boleh && d.tanggal ? d.tanggal : hariIni_(), boleh && d.id_cabang ? d.id_cabang : sesi.id_cabang);
}

function aksiTutupKas_(sesi, d) {
  const s = settlement_(hariIni_(), sesi.id_cabang);
  if (s.tutup_kas) throw galat_('Kas hari ini sudah ditutup');
  const fisik = bulat_(d.kas_fisik, 'Uang fisik', 0);
  return tambah_('TUTUP_KAS', {
    id_tutup: idTutup_(s.tanggal, sesi.id_cabang), tanggal: s.tanggal, id_cabang: sesi.id_cabang,
    kas_seharusnya: s.kas_seharusnya, kas_fisik: fisik, selisih: fisik - s.kas_seharusnya, id_pegawai: sesi.id_pegawai,
  });
}

function tambahKe_(peta, kunci, nilai) {
  peta[kunci] = (peta[kunci] || 0) + nilai;
}

// BR-603 + C4. id_cabang empty = all branches. The owner works out net profit
// himself, so the recap gives the selling list (what sold, per article), money
// in by method (cash basis), expenses, the treatment table and attendance.
// A nota's goods and treatments count in the month the goods left or the nota was made.
function aksiRekapBulanan_(_, d) {
  const bulan = String(d.bulan || hariIni_().slice(0, 7));
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw galat_('Format bulan: YYYY-MM');
  const cocokCabang = function (id) { return !d.id_cabang || id === d.id_cabang; };

  const notaBulanIni = {};
  baca_('TRANSAKSI').forEach(function (t) {
    const diakui = t.is_po ? t.waktu_serah : t.waktu;
    if (t.status === 'aktif' && diakui && diakui.indexOf(bulan) === 0 && cocokCabang(t.id_cabang)) {
      notaBulanIni[t.id_transaksi] = diakui.slice(0, 10);
    }
  });

  // Selling list per article. Exchanged goods come back as negative lines.
  const varian = {};
  baca_('VARIAN').forEach(function (v) { varian[v.id_varian] = v; });
  const artikel = {};
  baca_('ARTIKEL').forEach(function (a) { artikel[a.id_artikel] = a; });
  const perArtikel = {};
  baca_('DETAIL_PENJUALAN').forEach(function (dj) {
    if (!notaBulanIni[dj.id_transaksi]) return;
    const a = artikel[varian[dj.id_varian].id_artikel];
    const r = perArtikel[a.id_artikel] || (perArtikel[a.id_artikel] = { id_artikel: a.id_artikel, merek: a.merek, nama: a.merek + ' ' + a.nama, unit: 0, omzet: 0 });
    r.unit += dj.qty;
    r.omzet += dj.qty * dj.harga_satuan;
  });

  // Treatment per type and the date x type table (replaces the paper ledger).
  const jenis = {};
  baca_('JENIS_TREATMENT').forEach(function (j) { jenis[j.id_jenis] = j; });
  const notaItem = {};
  baca_('ITEM_TREATMENT').forEach(function (i) { if (notaBulanIni[i.id_transaksi]) notaItem[i.id_item] = notaBulanIni[i.id_transaksi]; });
  const perJenis = {};
  const harian = {};
  baca_('DETAIL_TREATMENT').forEach(function (dt) {
    const tanggal = notaItem[dt.id_item];
    if (!tanggal) return;
    const j = jenis[dt.id_jenis];
    const pj = perJenis[j.nama] || (perJenis[j.nama] = { nama: j.nama, kategori: j.kategori, qty: 0, omzet: 0 });
    pj.qty++;
    pj.omzet += dt.harga;
    tambahKe_(harian[tanggal] || (harian[tanggal] = {}), j.nama, 1);
  });

  // Money in, cash basis; per day too, for the chart.
  const masuk = perMetode_();
  const perHari = {};
  const hari = function (tanggal) { return perHari[tanggal] || (perHari[tanggal] = { masuk: 0, keluar: 0 }); };
  pembayaranDiakui_().forEach(function (b) {
    if (b.waktu.indexOf(bulan) !== 0 || !cocokCabang(b.id_cabang)) return;
    masuk[b.metode] += b.nominal;
    hari(b.waktu.slice(0, 10)).masuk += b.nominal;
  });
  const totalMasuk = jumlah_(METODE, function (m) { return masuk[m]; });

  const pengeluaran = baca_('PENGELUARAN').filter(function (p) { return p.tanggal.indexOf(bulan) === 0 && cocokCabang(p.id_cabang); });
  const totalKeluar = jumlah_(pengeluaran, function (p) { return p.nominal; });
  pengeluaran.forEach(function (p) { hari(p.tanggal.slice(0, 10)).keluar += p.nominal; });

  // Attendance: days present and late arrivals per employee.
  const hadir = {};
  const telat = {};
  baca_('ABSENSI').forEach(function (a) {
    if (a.tanggal.indexOf(bulan) !== 0 || !cocokCabang(a.id_cabang)) return;
    tambahKe_(hadir, a.id_pegawai, 1);
    if (denganTerlambat_(a).terlambat) tambahKe_(telat, a.id_pegawai, 1);
  });
  const absensi = baca_('PEGAWAI').filter(function (p) { return p.aktif || hadir[p.id_pegawai]; }).map(function (p) {
    return { id_pegawai: p.id_pegawai, nama: p.nama, hari_hadir: hadir[p.id_pegawai] || 0, terlambat: telat[p.id_pegawai] || 0 };
  });

  const nilai = function (o) { return Object.keys(o).map(function (k) { return o[k]; }); };
  return {
    bulan: bulan,
    id_cabang: d.id_cabang || '',
    selling_list: nilai(perArtikel),
    treatment_per_jenis: nilai(perJenis),
    treatment_harian: harian,
    pemasukan: masuk,
    harian: perHari,
    total_pemasukan: totalMasuk,
    total_pengeluaran: totalKeluar,
    pengeluaran_belum_disetujui: pengeluaran.filter(function (p) { return !p.disetujui; }).length,
    absensi: absensi,
    // C4 formula as the store wrote it: money in minus daily expenses.
    pendapatan_bersih: totalMasuk - totalKeluar,
  };
}
