// Local stand-in for the Apps Script Web App: runs the same backend sources
// over the in-memory fake Sheets, so the app can be tried without Google.
// Data lives in memory and is lost on restart. Usage: npm run dev:api
const http = require('node:http');
const { buatKonteks } = require('./test/fake');

const PORT = Number(process.env.PORT) || 8787;
const PIN = '123456';
const ctx = buatKonteks();
ctx.setupDatabase_(PIN);

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') { res.end(JSON.stringify({ ok: true, data: 'dev API' })); return; }
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const out = ctx.doPost({ postData: { contents: body } });
    res.setHeader('Content-Type', 'application/json');
    res.end(out.isi);
  });
}).listen(PORT, () => console.log(`dev API http://localhost:${PORT} — masuk PG0001 / PIN ${PIN}`));
