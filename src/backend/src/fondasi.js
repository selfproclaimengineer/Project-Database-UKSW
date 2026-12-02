// BR-101..103: employees, login sessions, roles, daily attendance, branches.

// owner and manager (store manager) see everything; staf = shopkeeper (answers A1, A2, C6).
const ROLE = ['owner', 'manager', 'staf'];
const SHIFT_MULAI = { 1: '09:00', 2: '13:00' }; // A3: shift 1 09-17, shift 2 13-21
const TOLERANSI_MENIT = 15;
const RADIUS_DEFAULT = 100;
const MAKS_GAGAL = 5;
const KUNCI_DETIK = 15 * 60;
const SESI_JAM = 12;

function hashPin_(salt, pin) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + pin, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join('');
}

function cekPin_(pin) {
  if (!/^\d{6}$/.test(String(pin || ''))) throw galat_('PIN harus 6 angka');
  return String(pin);
}

// Active branch names for the login screen (no session yet). Exposes names only.
function aksiCabangPublik_() {
  return baca_('CABANG').filter(function (c) { return c.aktif; }).map(function (c) { return { id_cabang: c.id_cabang, nama: c.nama }; });
}

function aksiLogin_(_, d) {
  const id = String(d.id_pegawai || '').trim().toUpperCase();
  const cache = CacheService.getScriptCache();
  const kunciGagal = 'gagal:' + id;
  const gagal = Number(cache.get(kunciGagal) || 0);
  if (gagal >= MAKS_GAGAL) throw galat_('Terlalu banyak PIN salah. Coba lagi 15 menit lagi');
  const p = cari_('PEGAWAI', 'id_pegawai', id);
  if (!p || !p.aktif || p.pin_hash !== hashPin_(p.pin_salt, String(d.pin || ''))) {
    cache.put(kunciGagal, String(gagal + 1), KUNCI_DETIK);
    throw galat_('ID pegawai atau PIN salah');
  }
  cache.remove(kunciGagal);
  const cabang = wajibAktif_('CABANG', d.id_cabang || p.id_cabang, 'Cabang');
  const kedaluwarsa = Utilities.formatDate(new Date(waktuSekarang_().getTime() + SESI_JAM * 3600 * 1000), ZONA, 'yyyy-MM-dd HH:mm:ss');
  const s = tambah_('SESI', {
    token: Utilities.getUuid(), id_pegawai: p.id_pegawai, id_cabang: cabang.id_cabang, dibuat: jam_(), kedaluwarsa: kedaluwarsa,
  });
  return { token: s.token, pegawai: { id_pegawai: p.id_pegawai, nama: p.nama, role: p.role }, cabang: cabang };
}

function aksiLogout_(sesi) {
  ubah_('SESI', sesi.token, { kedaluwarsa: jam_() });
  return true;
}

function aksiSaya_(sesi) {
  return { pegawai: { id_pegawai: sesi.id_pegawai, nama: sesi.nama, role: sesi.role }, cabang: cari_('CABANG', 'id_cabang', sesi.id_cabang) };
}

function aksiGantiPin_(sesi, d) {
  const p = cari_('PEGAWAI', 'id_pegawai', sesi.id_pegawai);
  if (p.pin_hash !== hashPin_(p.pin_salt, String(d.pin_lama || ''))) throw galat_('PIN lama salah');
  const salt = Utilities.getUuid();
  ubah_('PEGAWAI', p.id_pegawai, { pin_salt: salt, pin_hash: hashPin_(salt, cekPin_(d.pin_baru)) });
  return true;
}

// Lookup lists the client needs for dropdowns (reference data).
function aksiDataAwal_() {
  return {
    cabang: baca_('CABANG'),
    jenis_treatment: baca_('JENIS_TREATMENT'),
  };
}

// ---- Attendance (BR-103). UNIQUE(id_pegawai, tanggal); times come from the server clock.

function menitDari_(jam) {
  return Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3, 5));
}

// Derived attribute: late when check-in is more than 15 minutes after the shift start.
function denganTerlambat_(a) {
  if (!a) return null;
  const mulai = SHIFT_MULAI[a.shift];
  return Object.assign({}, a, { terlambat: !!mulai && menitDari_(a.jam_masuk.slice(11, 16)) > menitDari_(mulai) + TOLERANSI_MENIT });
}

function absensiHariIni_(id_pegawai) {
  const hari = hariIni_();
  return baca_('ABSENSI').find(function (a) { return a.id_pegawai === id_pegawai && a.tanggal === hari; }) || null;
}

function jarakMeter_(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const a = Math.pow(Math.sin((lat2 - lat1) * rad / 2), 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.pow(Math.sin((lng2 - lng1) * rad / 2), 2);
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

// A4: once the store location is set, check-in and check-out must happen near it.
// ponytail: trusts the phone's GPS; a spoofed location passes. Add a selfie or
// store Wi-Fi check if this is abused.
function cekLokasi_(sesi, d) {
  const c = cari_('CABANG', 'id_cabang', sesi.id_cabang);
  if (!c || (!c.lat && !c.lng)) return;
  if (d.lat === undefined || d.lat === null || d.lng === undefined || d.lng === null) throw galat_('Lokasi HP wajib aktif untuk absen');
  const jarak = jarakMeter_(Number(d.lat), Number(d.lng), c.lat, c.lng);
  if (!(jarak <= (c.radius_m || RADIUS_DEFAULT))) throw galat_('Anda di luar area toko (' + Math.round(jarak) + ' m dari toko)');
}

function aksiAbsenMasuk_(sesi, d) {
  if (absensiHariIni_(sesi.id_pegawai)) throw galat_('Anda sudah absen masuk hari ini');
  const shift = Number(d.shift);
  if (!SHIFT_MULAI[shift]) throw galat_('Pilih shift 1 (09.00) atau shift 2 (13.00)');
  cekLokasi_(sesi, d);
  return denganTerlambat_(tambah_('ABSENSI', {
    id_pegawai: sesi.id_pegawai, id_cabang: sesi.id_cabang, tanggal: hariIni_(), jam_masuk: jam_(), jam_keluar: '', shift: shift,
  }));
}

function aksiAbsenKeluar_(sesi, d) {
  const a = absensiHariIni_(sesi.id_pegawai);
  if (!a) throw galat_('Anda belum absen masuk hari ini');
  if (a.jam_keluar) throw galat_('Anda sudah absen keluar hari ini');
  cekLokasi_(sesi, d);
  return denganTerlambat_(ubah_('ABSENSI', a.id_absensi, { jam_keluar: jam_() }));
}

function aksiAbsensiSaya_(sesi, d) {
  const bulan = d.bulan || hariIni_().slice(0, 7);
  return {
    hari_ini: denganTerlambat_(absensiHariIni_(sesi.id_pegawai)),
    riwayat: baca_('ABSENSI').filter(function (a) { return a.id_pegawai === sesi.id_pegawai && a.tanggal.indexOf(bulan) === 0; }).map(denganTerlambat_),
  };
}

function aksiAbsensiDaftar_(_, d) {
  const bulan = d.bulan || hariIni_().slice(0, 7);
  return baca_('ABSENSI').filter(function (a) { return a.tanggal.indexOf(bulan) === 0; }).map(denganTerlambat_);
}

// Owner or store manager corrects or adds an attendance record (A5). Old values go to AUDIT_LOG.
function aksiAbsensiKoreksi_(sesi, d) {
  const alasan = teks_(d.alasan, 'Alasan');
  const pola = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
  if (d.jam_masuk && !pola.test(d.jam_masuk)) throw galat_('Format jam masuk: YYYY-MM-DD HH:mm:ss');
  if (d.jam_keluar && !pola.test(d.jam_keluar)) throw galat_('Format jam keluar: YYYY-MM-DD HH:mm:ss');
  if (d.id_absensi) {
    const lama = Object.assign({}, wajib_('ABSENSI', d.id_absensi, 'Absensi'));
    const baru = ubah_('ABSENSI', d.id_absensi, {
      jam_masuk: d.jam_masuk || lama.jam_masuk, jam_keluar: d.jam_keluar === undefined ? lama.jam_keluar : d.jam_keluar,
    });
    audit_(sesi, 'koreksi_absensi: ' + alasan, 'ABSENSI', d.id_absensi, lama, baru);
    return baru;
  }
  const p = wajib_('PEGAWAI', d.id_pegawai, 'Pegawai');
  if (!d.jam_masuk) throw galat_('Jam masuk wajib diisi');
  const tanggal = d.jam_masuk.slice(0, 10);
  if (baca_('ABSENSI').some(function (a) { return a.id_pegawai === p.id_pegawai && a.tanggal === tanggal; })) {
    throw galat_('Absensi tanggal itu sudah ada; koreksi yang ada');
  }
  const baru = tambah_('ABSENSI', {
    id_pegawai: p.id_pegawai, id_cabang: d.id_cabang || p.id_cabang, tanggal: tanggal, jam_masuk: d.jam_masuk, jam_keluar: d.jam_keluar || '',
    shift: SHIFT_MULAI[Number(d.shift)] ? Number(d.shift) : 1,
  });
  audit_(sesi, 'koreksi_absensi: ' + alasan, 'ABSENSI', baru.id_absensi, null, baru);
  return baru;
}

// ---- Employees (BR-101). A leaving employee is deactivated (soft delete), not removed,
// so attendance and notas keep a valid FK (answer A7, default).

function tanpaPin_(p) {
  return { id_pegawai: p.id_pegawai, nama: p.nama, telepon: p.telepon, alamat: p.alamat, role: p.role, id_cabang: p.id_cabang, aktif: p.aktif };
}

function aksiPegawaiDaftar_() {
  return baca_('PEGAWAI').map(tanpaPin_);
}

// Create (no id_pegawai) or update. `pin` sets/resets the PIN.
function aksiPegawaiSimpan_(sesi, d) {
  const isi = {
    nama: teks_(d.nama, 'Nama'),
    telepon: teks_(d.telepon, 'Telepon'),
    alamat: teks_(d.alamat, 'Alamat', false),
    role: pilihan_(d.role, ROLE, 'Role'),
    id_cabang: wajibAktif_('CABANG', d.id_cabang, 'Cabang').id_cabang,
    aktif: d.aktif !== false,
  };
  if (d.pin) {
    isi.pin_salt = Utilities.getUuid();
    isi.pin_hash = hashPin_(isi.pin_salt, cekPin_(d.pin));
  }
  if (!d.id_pegawai) {
    if (!d.pin) throw galat_('PIN wajib diisi untuk pegawai baru');
    return tanpaPin_(tambah_('PEGAWAI', isi));
  }
  const lama = wajib_('PEGAWAI', d.id_pegawai, 'Pegawai');
  if (lama.id_pegawai === sesi.id_pegawai && (isi.role !== lama.role || !isi.aktif)) {
    throw galat_('Tidak bisa menurunkan role atau menonaktifkan akun sendiri');
  }
  const sebelum = tanpaPin_(lama);
  const baru = ubah_('PEGAWAI', d.id_pegawai, isi);
  audit_(sesi, 'ubah_pegawai' + (d.pin ? ' + reset PIN' : ''), 'PEGAWAI', d.id_pegawai, sebelum, tanpaPin_(baru));
  return tanpaPin_(baru);
}

function aksiCabangSimpan_(sesi, d) {
  const isi = {
    nama: teks_(d.nama, 'Nama cabang'), alamat: teks_(d.alamat, 'Alamat', false), telepon: teks_(d.telepon, 'Telepon', false), aktif: d.aktif !== false,
    lat: Number(d.lat) || 0, lng: Number(d.lng) || 0, radius_m: d.radius_m ? bulat_(d.radius_m, 'Radius', 10) : RADIUS_DEFAULT,
    kota: teks_(d.kota, 'Kota', false), instagram: teks_(d.instagram, 'Instagram', false).replace(/^@/, ''),
  };
  if (Math.abs(isi.lat) > 90 || Math.abs(isi.lng) > 180) throw galat_('Koordinat lokasi tidak valid');
  if (!d.id_cabang) return tambah_('CABANG', isi);
  const lama = Object.assign({}, wajib_('CABANG', d.id_cabang, 'Cabang'));
  const baru = ubah_('CABANG', d.id_cabang, isi);
  audit_(sesi, 'ubah_cabang', 'CABANG', d.id_cabang, lama, baru);
  return baru;
}
