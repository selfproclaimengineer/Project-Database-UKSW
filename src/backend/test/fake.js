// Loads the Apps Script sources into a Node vm context with in-memory fakes of
// the Google services they use, so business rules can be tested without Google.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const SRC = path.join(__dirname, '..', 'src');

function fakeSheet(name) {
  const rows = [];
  const sheet = {
    name,
    rows,
    getLastRow: () => rows.length,
    appendRow: (values) => { rows.push(values.slice()); },
    getDataRange: () => ({ getValues: () => rows.map((r) => r.map(baca)) }),
    getRange: (row, col, numRows = 1, numCols = 1) => ({
      setValues(values) {
        values.forEach((v, i) => {
          while (rows.length < row + i) rows.push([]);
          v.forEach((cell, j) => { rows[row - 1 + i][col - 1 + j] = cell; });
        });
        return this;
      },
      getValues: () => rows.slice(row - 1, row - 1 + numRows).map((r) => r.slice(col - 1, col - 1 + numCols).map(baca)),
      clearContent() { rows.splice(row - 1, numRows); return this; },
      setNumberFormat() { return this; },
      setFontWeight() { return this; },
    }),
    setFrozenRows() {},
  };
  return sheet;
}

// Like Sheets: a leading apostrophe marks literal text and is not returned on read.
// `rows` keeps the raw stored value so tests can inspect it.
function baca(v) {
  return typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v;
}

function pad(n) { return String(n).padStart(2, '0'); }

function buatKonteks(namaSheet = 'Endar Database') {
  const sheets = {};
  const cache = new Map();
  const ss = {
    getName: () => namaSheet,
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = fakeSheet(n)),
  };
  const ctx = {
    console,
    JSON,
    Math,
    Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, String(v)); },
        remove: (k) => { cache.delete(k); },
      }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => [...crypto.createHash(alg).update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => crypto.randomUUID(),
      // Supports only the two formats the sources use. Jakarta is UTC+7 with no DST.
      formatDate(d, tz, fmt) {
        const j = new Date(d.getTime() + 7 * 3600 * 1000);
        const tgl = `${j.getUTCFullYear()}-${pad(j.getUTCMonth() + 1)}-${pad(j.getUTCDate())}`;
        if (fmt === 'yyyy-MM-dd') return tgl;
        return `${tgl} ${pad(j.getUTCHours())}:${pad(j.getUTCMinutes())}:${pad(j.getUTCSeconds())}`;
      },
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ isi: s, setMimeType() { return this; } }),
    },
    Logger: { log() {} },
  };
  vm.createContext(ctx);
  for (const f of fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort()) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  }
  ctx.__sheets = sheets;
  return ctx;
}

// Fresh database with setup done. Returns helpers bound to it.
function siapkan() {
  const ctx = buatKonteks();
  let waktu = new Date('2026-10-12T03:00:00Z'); // 10:00 WIB
  ctx.waktuSekarang_ = () => new Date(waktu.getTime());
  const pinOwner = ctx.setupDatabase_('111111');

  function panggil(aksi, data = {}, token) {
    const out = ctx.doPost({ postData: { contents: JSON.stringify({ aksi, token, data }) } });
    return JSON.parse(out.isi);
  }
  function berhasil(aksi, data, token) {
    const r = panggil(aksi, data, token);
    if (!r.ok) throw new Error(`${aksi} gagal: ${r.pesan}`);
    return r.data;
  }
  function masuk(id_pegawai, pin, id_cabang = 'CB1') {
    return berhasil('login', { id_pegawai, pin, id_cabang }).token;
  }
  const owner = masuk('PG0001', pinOwner);
  function buatPegawai(role, pin = '222222', id_cabang = 'CB1') {
    const p = berhasil('pegawai_simpan', { nama: `Peg ${role}`, telepon: '0811', alamat: 'x', role, id_cabang, pin }, owner);
    return { id: p.id_pegawai, token: masuk(p.id_pegawai, pin, id_cabang) };
  }
  return {
    ctx,
    panggil,
    berhasil,
    masuk,
    owner,
    buatPegawai,
    setWaktu: (iso) => { waktu = new Date(iso); },
    tabel: (n) => ctx.__sheets[n].rows,
  };
}

module.exports = { buatKonteks, siapkan };
