// Runs the PostgreSQL reference schema and its SQL tests.
//
//   node db/uji.js          test mode: scratch database endar_uji, load the schema,
//                           run every db/tes/[1-9]*.sql in its own rolled-back
//                           transaction (deferred checks are forced before ROLLBACK), drop the database, exit 1 on any failure.
//   node db/uji.js --muat   load the same files into database endar_demo and keep it
//                           (for the live demo in psql).
//
// psql authenticates with the user's own pgpass.conf (-w never prompts). Override
// the psql binary with the PSQL environment variable.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PSQL = process.env.PSQL || path.join(process.env.PROGRAMFILES || 'C:/Program Files',
  'PostgreSQL/18/bin/psql.exe');
const DIR = __dirname;
const MUAT = process.argv.includes('--muat');
const DB = MUAT ? 'endar_demo' : 'endar_uji';
const FILE = ['01_skema.sql', '02_trigger.sql', '03_view.sql', '04_seed.sql', '05_keamanan.sql', '06_prosedur.sql'];

function psql(db, args, input) {
  return spawnSync(PSQL, ['-w', '-X', '-q', '-h', 'localhost', '-U', 'postgres', '-d', db,
    '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8' });
}

function galat(r) {
  const teks = (r.stderr || '') + (r.stdout || '');
  const baris = teks.split('\n').find((b) => /ERROR|FATAL|error/.test(b));
  return (baris || teks || String(r.error)).trim();
}

function wajib(r, apa) {
  if (r.status !== 0) {
    console.error('Gagal ' + apa + ': ' + galat(r));
    process.exit(1);
  }
}

function posix(p) {
  return p.split(path.sep).join('/');
}

wajib(psql('postgres', ['-c', 'DROP DATABASE IF EXISTS ' + DB + ' WITH (FORCE)']), 'menghapus ' + DB);
wajib(psql('postgres', ['-c', 'CREATE DATABASE ' + DB]), 'membuat ' + DB);

let gagal = 0;
try {
  for (const f of FILE) {
    const p = path.join(DIR, f);
    if (!fs.existsSync(p)) continue;
    const r = psql(DB, ['-f', p]);
    if (r.status !== 0) {
      console.log('GAGAL memuat ' + f + ': ' + galat(r));
      gagal++;
      break;
    }
  }
  if (MUAT) {
    if (!gagal) console.log('Database ' + DB + ' siap. Buka dengan: psql -h localhost -U postgres -d ' + DB);
  } else if (!gagal) {
    const bantu = posix(path.join(DIR, 'tes', '00_bantu.sql'));
    const tes = fs.readdirSync(path.join(DIR, 'tes')).filter((f) => /^[1-9].*\.sql$/.test(f)).sort();
    for (const f of tes) {
      const isi = 'BEGIN;\n\\i \'' + bantu + '\'\n\\i \'' + posix(path.join(DIR, 'tes', f)) + '\'\nSET CONSTRAINTS ALL IMMEDIATE;\nROLLBACK;\n';
      const r = psql(DB, [], isi);
      if (r.status === 0) {
        console.log('LULUS tes/' + f);
      } else {
        console.log('GAGAL tes/' + f + ': ' + galat(r));
        gagal++;
      }
    }
  }
} finally {
  if (!MUAT) psql('postgres', ['-c', 'DROP DATABASE IF EXISTS ' + DB + ' WITH (FORCE)']);
}
process.exit(gagal ? 1 : 0);
