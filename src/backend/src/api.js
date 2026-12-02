// Single HTTP entry point. Body: {aksi, token, data}. Reply: {ok, data} or {ok:false, pesan}.

const SEMUA = ['owner', 'manager', 'staf'];
const MANAJEMEN = ['owner', 'manager'];

// aksi: [handler, roles allowed, writes data?]. Built lazily so file load order does not matter.
function daftarAksi_() {
  return {
    cabang_publik: [aksiCabangPublik_, null, false],
    login: [aksiLogin_, null, true],
    logout: [aksiLogout_, SEMUA, true],
    saya: [aksiSaya_, SEMUA, false],
    ganti_pin: [aksiGantiPin_, SEMUA, true],
    data_awal: [aksiDataAwal_, SEMUA, false],

    absen_masuk: [aksiAbsenMasuk_, SEMUA, true],
    absen_keluar: [aksiAbsenKeluar_, SEMUA, true],
    absensi_saya: [aksiAbsensiSaya_, SEMUA, false],
    absensi_daftar: [aksiAbsensiDaftar_, MANAJEMEN, false],
    absensi_koreksi: [aksiAbsensiKoreksi_, MANAJEMEN, true],

    pegawai_daftar: [aksiPegawaiDaftar_, MANAJEMEN, false],
    pegawai_simpan: [aksiPegawaiSimpan_, MANAJEMEN, true],
    cabang_simpan: [aksiCabangSimpan_, MANAJEMEN, true],
    jenis_treatment_simpan: [aksiJenisTreatmentSimpan_, MANAJEMEN, true],

    stok_daftar: [aksiStokDaftar_, SEMUA, false],
    artikel_simpan: [aksiArtikelSimpan_, SEMUA, true],
    varian_simpan: [aksiVarianSimpan_, SEMUA, true],
    restock: [aksiRestock_, SEMUA, true],
    restock_banyak: [aksiRestockBanyak_, SEMUA, true],
    harga_beli_ubah: [aksiHargaBeliUbah_, MANAJEMEN, true],
    opname: [aksiOpname_, SEMUA, true],
    transfer_stok: [aksiTransferStok_, SEMUA, true],
    mutasi_daftar: [aksiMutasiDaftar_, SEMUA, false],

    pelanggan_cari: [aksiPelangganCari_, SEMUA, false],
    pelanggan_simpan: [aksiPelangganSimpan_, SEMUA, true],
    transaksi_buat: [aksiTransaksiBuat_, SEMUA, true],
    transaksi_daftar: [aksiTransaksiDaftar_, SEMUA, false],
    transaksi_detail: [aksiTransaksiDetail_, SEMUA, false],
    bayar: [aksiBayar_, SEMUA, true],
    serah_po: [aksiSerahPo_, SEMUA, true],
    tukar_barang: [aksiTukarBarang_, SEMUA, true],
    transaksi_batal: [aksiTransaksiBatal_, SEMUA, true],
    item_status: [aksiItemStatus_, SEMUA, true],

    pengeluaran_tambah: [aksiPengeluaranTambah_, SEMUA, true],
    pengeluaran_setujui: [aksiPengeluaranSetujui_, MANAJEMEN, true],
    pengeluaran_daftar: [aksiPengeluaranDaftar_, SEMUA, false],
    settlement: [aksiSettlement_, SEMUA, false],
    tutup_kas: [aksiTutupKas_, SEMUA, true],
    rekap_bulanan: [aksiRekapBulanan_, MANAJEMEN, false],
  };
}

function doPost(e) {
  let hasil;
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    hasil = { ok: true, data: jalankan_(body.aksi, body.token, body.data || {}) };
  } catch (err) {
    if (err.pengguna) {
      hasil = { ok: false, pesan: err.message, keluar: !!err.keluar };
    } else {
      console.error(err && err.stack ? err.stack : err);
      hasil = { ok: false, pesan: 'Terjadi kesalahan server' };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, data: 'API Endar aktif' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function jalankan_(aksi, token, data) {
  const def = daftarAksi_()[aksi];
  if (!def) throw galat_('Aksi tidak dikenal: ' + aksi);
  const handler = def[0];
  const roles = def[1];
  const tulis = def[2];
  if (!tulis) {
    resetCache_();
    return handler(roles ? sesi_(token, roles) : null, data);
  }
  // Writes run one at a time (mutual exclusion), so check-then-write is atomic.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw galat_('Server sibuk, coba lagi');
  try {
    resetCache_();
    const hasil = handler(roles ? sesi_(token, roles) : null, data);
    SpreadsheetApp.flush();
    return hasil;
  } finally {
    lock.releaseLock();
  }
}

// Authentication + authorization. Returns the session with the employee's role.
function sesi_(token, roles) {
  const s = token ? cari_('SESI', 'token', String(token)) : null;
  if (!s || s.kedaluwarsa < jam_()) {
    const e = galat_('Sesi habis, silakan masuk lagi');
    e.keluar = true;
    throw e;
  }
  const p = cari_('PEGAWAI', 'id_pegawai', s.id_pegawai);
  if (!p || !p.aktif) {
    const e = galat_('Akun nonaktif');
    e.keluar = true;
    throw e;
  }
  if (roles.indexOf(p.role) === -1) throw galat_('Anda tidak berhak melakukan ini');
  return { token: s.token, id_pegawai: p.id_pegawai, nama: p.nama, role: p.role, id_cabang: s.id_cabang };
}
