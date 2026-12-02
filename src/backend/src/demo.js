// Demo data for the course presentation. Runs only in a spreadsheet whose name
// contains "DEMO" (the separate "Endar DEMO" copy), never in the store's sheet.
// Editor entry points: isiDemo (first fill) and resetDemo (wipe and refill).
// All names, phones and stock are invented.

const PIN_DEMO = { owner: '111111', manager: '222222', stafCb1: '333333', stafCb2: '444444' };
const HARI_DEMO = 21; // days of past activity

function isiDemo() {
  const h = isiDemo_();
  Logger.log('Demo terisi: ' + JSON.stringify(h));
}

function resetDemo() {
  const ss = cekSheetDemo_();
  Object.keys(SKEMA).forEach(function (tabel) {
    const sh = ss.getSheetByName(tabel);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, kolom_(tabel).length).clearContent();
  });
  resetCache_();
  const h = isiDemo_();
  Logger.log('Demo direset: ' + JSON.stringify(h));
}

function cekSheetDemo_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!/DEMO/i.test(ss.getName())) throw new Error('Fungsi demo hanya boleh dijalankan di spreadsheet yang namanya mengandung DEMO.');
  return ss;
}

// Small deterministic random generator, so every reset gives the same data.
function acakDemo_(benih) {
  let a = benih;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isiDemo_() {
  cekSheetDemo_();
  resetCache_();
  setupDatabase_(PIN_DEMO.owner);
  if (baca_('TRANSAKSI').length || baca_('ARTIKEL').length) throw galat_('Sheet demo sudah berisi data. Jalankan resetDemo untuk mengulang dari awal.');

  const acak = acakDemo_(20261118);
  const pilih = function (xs) { return xs[Math.floor(acak() * xs.length)]; };
  const antara = function (a, b) { return a + Math.floor(acak() * (b - a + 1)); };

  const owner = { id_pegawai: 'PG0001', nama: 'Owner', role: 'owner', id_cabang: 'CB1' };
  const pegawai = [
    ['Rina Kartika', 'manager', 'CB1', PIN_DEMO.manager],
    ['Budi Santoso', 'staf', 'CB1', PIN_DEMO.stafCb1],
    ['Sari Wulandari', 'staf', 'CB2', PIN_DEMO.stafCb2],
  ].map(function (p, i) {
    const r = aksiPegawaiSimpan_(owner, { nama: p[0], telepon: '0812-0000-00' + (11 + i), role: p[1], id_cabang: p[2], pin: p[3] });
    return { id_pegawai: r.id_pegawai, nama: r.nama, role: r.role, id_cabang: r.id_cabang };
  });
  const sesiDi = function (p, cabang) { return Object.assign({}, p, { id_cabang: cabang }); };
  const ownerDi = { CB1: sesiDi(owner, 'CB1'), CB2: sesiDi(owner, 'CB2') };
  const staf = { CB1: [pegawai[0], pegawai[1]], CB2: [pegawai[2]] };

  // Articles and opening stock in both branches (bought before the history starts).
  const KATALOG = [
    ['DIADORA', 650000, ['Navy White Gum', 'Heritage Grey', 'Mi Basket Black', 'Equipe White', 'Camaro Blue']],
    ['NEW BALANCE', 1100000, ['520 White Grey', '327 Sea Salt', '550 White Green', '574 Navy', '9060 Rain Cloud']],
    ['ADIDAS', 1300000, ['Samba OG White', 'Gazelle Indoor Blue', 'Spezial Navy', 'Campus 00s Grey', 'Superstar White']],
    ['PUMA', 900000, ['Palermo Green', 'Speedcat Red', 'Suede Classic Black', 'Mostro Silver', 'Easy Rider White']],
    ['VANS', 750000, ['Old Skool Black', 'Authentic White', 'Sk8-Hi Navy', 'Era Checkerboard', 'Slip-On Black']],
    ['CONVERSE', 850000, ['Chuck 70 Hi Black', 'Chuck 70 Lo Parchment', 'One Star Navy', 'Run Star Hike White', 'Jack Purcell White']],
  ];
  const UKURAN = ['39', '40', '41', '42', '43', '44'];
  const asli = waktuSekarang_;
  const sekarang = asli();
  const hariIni = hariIni_();
  // Jakarta time on `tanggal`, `menit` may run past 59 (08:70 = 09:10).
  const pada = function (tanggal, jam, menit) { return new Date(new Date(tanggal + 'T' + String(jam).padStart(2, '0') + ':00:00+07:00').getTime() + menit * 60000); };
  const gagal = [];
  const varian = []; // { id_varian, harga }
  try {
    waktuSekarang_ = function () { return pada(tambahHari_(hariIni, -HARI_DEMO - 1), 10, 0); };
    KATALOG.forEach(function (k) {
      k[2].forEach(function (nama, i) {
        const harga = Math.round((k[1] + antara(-2, 3) * 50000) / 1000) * 1000;
        const a = aksiArtikelSimpan_(owner, { kategori: 'Sepatu', merek: k[0], nama: nama, harga_jual: harga, potongan: i === 0 ? 50000 : 0 });
        const ukuran = UKURAN.slice(antara(0, 1), antara(4, 6));
        ['CB1', 'CB2'].forEach(function (c) {
          const r = aksiRestockBanyak_(ownerDi[c], {
            id_artikel: a.id_artikel, harga_beli: Math.round(harga * 0.6), supplier: 'Distributor ' + k[0],
            baris: ukuran.map(function (u) { return { ukuran: u, qty: antara(2, 5) }; }),
          });
          if (c === 'CB1') r.varian.forEach(function (v) { varian.push({ id_varian: v.id_varian, harga: harga - a.potongan }); });
        });
      });
    });

    const NAMA = ['Andi', 'Bella', 'Citra', 'Dimas', 'Eka', 'Fajar', 'Gita', 'Hendra', 'Indah', 'Joko', 'Kevin', 'Lia', 'Maya', 'Nanda', 'Oki', 'Putri', 'Raka', 'Salsa', 'Tegar', 'Vina'];
    const pelanggan = function () { const i = antara(0, NAMA.length - 1); return { nama: NAMA[i] + ' (contoh)', telepon: '0812-0000-' + String(1000 + i * 37) }; };
    const METODE_DEMO = ['tunai', 'tunai', 'tunai', 'qris', 'qris', 'transfer', 'edc'];
    const jenis = baca_('JENIS_TREATMENT').filter(function (j) { return j.kategori === 'Main' && !j.harga_bebas; });
    const WARNA = ['White', 'Black', 'Navy', 'Grey', 'Cream', 'Red White'];
    const TALI = ['', '', 'putih, ikut', 'hitam, ikut', 'dilepas di rumah'];
    const PENGELUARAN = [['Galon', 20000], ['Plastik kresek', 35000], ['Sabun cuci sepatu', 85000], ['Parkir', 10000], ['Token listrik', 100000]];

    // Every action becomes an event at a time; events run in time order with the clock set to that time.
    const acara = [];
    const pada_ = function (t, fn) { acara.push({ t: t, fn: fn }); };
    // A treatment nota at `waktu`; with steps it moves on: working next day,
    // done after 2 days, paid and picked up after 4.
    const treatment = function (kasir, tgl, waktu, denganLangkah) {
      const nota = {};
      pada_(waktu, function () {
        const sepatu = Array.from({ length: antara(1, 2) }, function () {
          const j1 = pilih(jenis);
          const js = [{ id_jenis: j1.id_jenis }];
          if (acak() < 0.3) { const j2 = pilih(jenis); if (j2.id_jenis !== j1.id_jenis) js.push({ id_jenis: j2.id_jenis }); }
          return { merek: pilih(KATALOG)[0], warna: pilih(WARNA), ukuran: pilih(UKURAN), tali: pilih(TALI), jenis: js };
        });
        const harga = function (x) { return jenis.find(function (j) { return j.id_jenis === x.id_jenis; }).harga; };
        const total = sepatu.reduce(function (t, s) { return t + s.jenis.reduce(function (u, x) { return u + harga(x); }, 0); }, 0);
        const bayarDulu = acak() < 0.5;
        nota.t = aksiTransaksiBuat_(kasir, Object.assign(pelanggan(), { treatment: sepatu, pembayaran: bayarDulu ? [{ metode: pilih(METODE_DEMO), nominal: total }] : [] }));
      });
      if (!denganLangkah) return;
      const langkah = function (hari, jam, fn) { pada_(pada(tambahHari_(tgl, hari), jam, antara(0, 50)), function () { if (nota.t) fn(nota.t); }); };
      const status = function (st) { return function (t) { t.items.forEach(function (i) { aksiItemStatus_(kasir, { id_item: i.id_item, status: st }); }); }; };
      langkah(1, 10, status('dikerjakan'));
      langkah(2, 15, status('selesai'));
      langkah(4, 11, function (t) {
        const sisa = t.total - terbayar_(t.id_transaksi);
        if (sisa > 0) aksiBayar_(kasir, { id_transaksi: t.id_transaksi, metode: pilih(METODE_DEMO), nominal: sisa });
        status('diambil')(t);
      });
    };
    for (let d = -HARI_DEMO; d <= 0; d++) {
      const tgl = tambahHari_(hariIni, d);
      ['CB1', 'CB2'].forEach(function (c) {
        staf[c].forEach(function (p) {
          const s = sesiDi(p, c);
          pada_(pada(tgl, 8, antara(45, 59) + (acak() < 0.15 ? antara(15, 25) : 0)), function () { aksiAbsenMasuk_(s, { shift: 1 }); });
          pada_(pada(tgl, 17, antara(0, 20)), function () { aksiAbsenKeluar_(s, {}); });
        });
        const kasir = sesiDi(staf[c][staf[c].length - 1], c);
        for (let n = antara(1, 4); n > 0; n--) {
          pada_(pada(tgl, antara(10, 19), antara(0, 59)), function () {
            const ada = varian.filter(function (v) { return stok_(v.id_varian, c) > 0; });
            if (!ada.length) return;
            const v = pilih(ada);
            aksiTransaksiBuat_(kasir, Object.assign(pelanggan(), { produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: pilih(METODE_DEMO), nominal: v.harga }] }));
          });
        }
        for (let n = antara(1, 2); n > 0; n--) treatment(kasir, tgl, pada(tgl, antara(11, 17), antara(0, 59)), true);
        if (acak() < 0.35) {
          const e = pilih(PENGELUARAN);
          pada_(pada(tgl, 16, antara(0, 30)), function () {
            const p = aksiPengeluaranTambah_(kasir, { nominal: e[1], deskripsi: e[0] });
            if (!p.disetujui) aksiPengeluaranSetujui_(ownerDi[c], { id_pengeluaran: p.id_pengeluaran });
          });
        }
        if (d < 0) {
          const selisih = acak() < 0.15 ? -5000 : 0;
          pada_(pada(tgl, 20, 30), function () { aksiTutupKas_(kasir, { kas_fisik: Math.max(0, settlement_(hariIni_(), c).kas_seharusnya + selisih) }); });
        }
      });
    }
    // A fresh treatment this morning, so the 'diterima' status is always on screen.
    treatment(sesiDi(pegawai[1], 'CB1'), hariIni, pada(hariIni, 9, 30), false);
    // One Pre-Order with a 50% DP, still waiting for the goods.
    pada_(pada(tambahHari_(hariIni, -2), 13, 15), function () {
      const v = varian[varian.length - 1];
      aksiTransaksiBuat_(sesiDi(pegawai[1], 'CB1'), Object.assign(pelanggan(), { is_po: true, produk: [{ id_varian: v.id_varian, qty: 1 }], pembayaran: [{ metode: 'transfer', nominal: Math.ceil(v.harga / 2) }] }));
    });

    acara.filter(function (a) { return a.t <= sekarang; })
      .sort(function (a, b) { return a.t - b.t; })
      .forEach(function (a) {
        waktuSekarang_ = function () { return a.t; };
        try { a.fn(); } catch (err) { gagal.push(Utilities.formatDate(a.t, ZONA, 'yyyy-MM-dd HH:mm') + ' ' + err.message); }
      });
  } finally {
    waktuSekarang_ = asli;
  }
  SpreadsheetApp.flush();
  return { pegawai: baca_('PEGAWAI').length, artikel: baca_('ARTIKEL').length, nota: baca_('TRANSAKSI').length, gagal: gagal };
}
