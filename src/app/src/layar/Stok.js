import { Fragment, useState } from 'react';
import { api } from '../api';
import { Baris, Isian, Kartu, Layar, Memuat, Pesan, Pilih, Teks, Tombol, manajemen, rupiah, useAksi, useMuat } from '../ui';

const KATEGORI = ['Sepatu', 'Sandal', 'Kaos kaki', 'Topi', 'Tas', 'Kaos', 'Jaket', 'Tali sepatu', 'Lainnya'].map((k) => ({ nilai: k, label: k }));
const ALASAN = [
  { nilai: 'hilang', label: 'Hilang' }, { nilai: 'rusak', label: 'Rusak' }, { nilai: 'defect', label: 'Defect' },
  { nilai: 'giveaway', label: 'Giveaway/promo' }, { nilai: 'salah_catat', label: 'Salah catat' }, { nilai: 'lainnya', label: 'Lainnya' },
];
const LABEL_MUTASI = { restock: 'Restock', jual: 'Terjual', opname: 'Opname', transfer: 'Pindah cabang', tukar: 'Tukar kembali' };

// Ledger rows of one variant; management fills in purchase prices left empty at restock (B3).
function Riwayat({ varian }) {
  const [rows, galat, muat] = useMuat(() => api('mutasi_daftar', { id_varian: varian.id_varian }));
  const [edit, setEdit] = useState(null);
  const [harga, setHarga] = useState('');
  const [jalankan, sibuk, pesan] = useAksi();
  if (!rows) return galat ? <Pesan teks={galat} jenis="galat" /> : <Memuat />;
  return (
    <>
      {rows.slice(0, 20).map((m) => (
        <Fragment key={m.id_mutasi}>
          <Teks redup>{m.waktu.slice(0, 16)} · {LABEL_MUTASI[m.jenis] || m.jenis} {m.qty > 0 ? '+' : ''}{m.qty}{m.alasan ? ` · ${m.alasan}` : ''}{m.jenis === 'restock' ? ` · modal ${m.harga_beli ? rupiah(m.harga_beli) : 'belum diisi'}` : ''}</Teks>
          {m.jenis === 'restock' && (edit === m.id_mutasi ? (
            <>
              <Isian label="Harga beli per unit" keyboardType="number-pad" value={harga} onChangeText={(t) => setHarga(t.replace(/\D/g, ''))} />
              <Tombol kecil jenis="utama" label="Simpan harga beli" disabled={sibuk || !harga}
                onPress={async () => { if (await jalankan(() => api('harga_beli_ubah', { id_mutasi: m.id_mutasi, harga_beli: Number(harga) }))) { setEdit(null); muat(); } }} />
            </>
          ) : <Tombol kecil label="Isi/ubah harga beli" onPress={() => { setEdit(m.id_mutasi); setHarga(m.harga_beli ? String(m.harga_beli) : ''); }} />)}
        </Fragment>
      ))}
      <Pesan {...pesan} />
    </>
  );
}

// One form at a time per variant: opname, move to another branch, history. Restock has its own screen.
function FormVarian({ varian, cabang, atasan, onSelesai }) {
  const [mode, setMode] = useState('opname');
  const [f, setF] = useState({ qty: '', stok_fisik: '', alasan: 'salah_catat', catatan: '', ke_cabang: '' });
  const [jalankan, sibuk, pesan] = useAksi();
  const isi = (k) => (v) => setF({ ...f, [k]: v });
  const angka = (k) => (v) => setF({ ...f, [k]: v.replace(/\D/g, '') });
  const kirim = async (aksi, data, ok) => { const r = await jalankan(() => api(aksi, data), ok); if (r) onSelesai(r.stok); };

  const pilihanMode = [
    { nilai: 'opname', label: 'Stok opname' }, { nilai: 'transfer', label: 'Pindah cabang' },
    atasan && { nilai: 'riwayat', label: 'Riwayat & modal' },
  ].filter(Boolean);
  return (
    <Kartu style={{ backgroundColor: '#fff7ed' }}>
      <Pilih pilihan={pilihanMode} nilai={mode} onPilih={setMode} />
      {mode === 'opname' && (
        <>
          <Teks>Stok di sistem: {varian.stok}</Teks>
          <Isian label="Stok fisik hasil hitung" keyboardType="number-pad" value={f.stok_fisik} onChangeText={angka('stok_fisik')} />
          {f.stok_fisik !== '' && Number(f.stok_fisik) !== varian.stok && (
            <>
              <Pilih label={`Alasan selisih (${Number(f.stok_fisik) - varian.stok})`} pilihan={ALASAN} nilai={f.alasan} onPilih={isi('alasan')} />
              <Isian label="Catatan" value={f.catatan} onChangeText={isi('catatan')} />
            </>
          )}
          <Tombol jenis="utama" label="Simpan opname" disabled={sibuk || f.stok_fisik === ''}
            onPress={() => kirim('opname', { id_varian: varian.id_varian, stok_fisik: Number(f.stok_fisik), alasan: f.alasan, catatan: f.catatan }, 'Stok disesuaikan')} />
        </>
      )}
      {mode === 'transfer' && (
        <>
          <Pilih label="Ke cabang" pilihan={cabang.map((c) => ({ nilai: c.id_cabang, label: c.nama }))} nilai={f.ke_cabang} onPilih={isi('ke_cabang')} />
          <Isian label="Jumlah dipindah" keyboardType="number-pad" value={f.qty} onChangeText={angka('qty')} />
          <Tombol jenis="utama" label="Pindahkan" disabled={sibuk || !f.qty || !f.ke_cabang}
            onPress={() => kirim('transfer_stok', { id_varian: varian.id_varian, qty: Number(f.qty), ke_cabang: f.ke_cabang }, 'Stok dipindah')} />
        </>
      )}
      {mode === 'riwayat' && (
        <>
          <Riwayat varian={varian} />
          <Tombol jenis="merah" label="Nonaktifkan ukuran ini" disabled={sibuk}
            onPress={async () => { if (await jalankan(() => api('varian_simpan', { ...varian, aktif: false }), 'Ukuran dinonaktifkan')) onSelesai(); }} />
        </>
      )}
      <Pesan {...pesan} />
    </Kartu>
  );
}

// New article (anyone) or edit article: price, potongan, active (management only).
export function FormArtikel({ awal, atasan, onSelesai }) {
  const teks = (n) => (n ? String(n) : '');
  const [f, setF] = useState({ kategori: 'Sepatu', merek: '', nama: '', aktif: true, ...awal, harga_jual: teks(awal && awal.harga_jual), potongan: teks(awal && awal.potongan) });
  const [jalankan, sibuk, pesan] = useAksi();
  const angka = (k) => (t) => setF({ ...f, [k]: t.replace(/\D/g, '') });
  const akhir = Number(f.harga_jual || 0) - Number(f.potongan || 0);
  return (
    <Kartu style={awal ? { backgroundColor: '#fff7ed' } : null}>
      {!awal && <Teks tebal>Artikel baru (beda warna = artikel baru)</Teks>}
      <Pilih label="Kategori" pilihan={KATEGORI} nilai={f.kategori} onPilih={(kategori) => setF({ ...f, kategori })} />
      <Isian label="Merek" placeholder="Vans" value={f.merek} onChangeText={(merek) => setF({ ...f, merek })} />
      <Isian label="Nama artikel" placeholder="Oldskool Classic Black White" value={f.nama} onChangeText={(nama) => setF({ ...f, nama })} />
      <Isian label="Harga jual" keyboardType="number-pad" value={f.harga_jual} onChangeText={angka('harga_jual')} />
      {atasan && <Isian label="Potongan sale (Rp, kosong = tidak sale)" keyboardType="number-pad" value={f.potongan} onChangeText={angka('potongan')} />}
      {atasan && Number(f.potongan) > 0 && <Teks redup>Harga setelah potongan: {rupiah(akhir)}</Teks>}
      {awal && <Pilih label="Aktif" pilihan={[{ nilai: true, label: 'Ya' }, { nilai: false, label: 'Tidak' }]} nilai={f.aktif} onPilih={(aktif) => setF({ ...f, aktif })} />}
      <Pesan {...pesan} />
      <Tombol jenis="utama" label="Simpan artikel" disabled={sibuk || !f.merek || !f.nama || f.harga_jual === ''}
        onPress={async () => {
          const data = { id_artikel: f.id_artikel, kategori: f.kategori, merek: f.merek, nama: f.nama, harga_jual: Number(f.harga_jual), potongan: Number(f.potongan || 0), aktif: f.aktif };
          const a = await jalankan(() => api('artikel_simpan', data), 'Artikel disimpan');
          if (a) onSelesai(a);
        }} />
    </Kartu>
  );
}

function FormUkuran({ artikel, onSelesai }) {
  const [ukuran, setUkuran] = useState('');
  const [jalankan, sibuk, pesan] = useAksi();
  return (
    <Kartu style={{ backgroundColor: '#fff7ed' }}>
      <Isian label="Ukuran" placeholder="43 / 43 1/3 / XL / kosong" value={ukuran} onChangeText={setUkuran} />
      <Pesan {...pesan} />
      <Tombol jenis="utama" label="Simpan ukuran" disabled={sibuk}
        onPress={async () => { if (await jalankan(() => api('varian_simpan', { id_artikel: artikel.id_artikel, ukuran }))) onSelesai(); }} />
    </Kartu>
  );
}

const KETERSEDIAAN = [{ nilai: 'semua', label: 'Semua' }, { nilai: 'ada', label: 'Ada stok' }, { nilai: 'habis', label: 'Habis' }];
const FILTER_KOSONG = { q: '', ukuran: '', ketersediaan: 'semua', harga_min: '', harga_maks: '' };

// Starts empty: the server sends only articles matching the search, so the
// screen never loads or draws the whole stock list.
export default function Stok({ sesi, master, kembali }) {
  const atasan = manajemen(sesi);
  const [f, setF] = useState(FILTER_KOSONG);
  const [hasil, setHasil] = useState(null); // { artikel, lebih }
  const [cari, sibuk, pesan] = useAksi();
  const [buka, setBuka] = useState(null); // id_varian, 'ukuran:<id>', 'artikel:<id>', 'baru'
  const isi = (k) => (v) => setF({ ...f, [k]: v });
  const angka = (k) => (t) => setF({ ...f, [k]: t.replace(/\D/g, '') });
  const adaFilter = !!(f.q.trim() || f.ukuran.trim() || f.ketersediaan !== 'semua' || f.harga_min || f.harga_maks);
  const jalankanCari = async () => {
    const r = await cari(() => api('stok_daftar', f));
    if (r) setHasil(r);
  };
  const alih = (k) => setBuka(buka === k ? null : k);
  // Stock forms return the new stock, so only that size changes on screen.
  const stokBaru = (id_varian) => (stok) => {
    setBuka(null);
    if (stok === undefined) { jalankanCari(); return; }
    setHasil((h) => ({ ...h, artikel: h.artikel.map((a) => ({ ...a, varian: a.varian.map((v) => (v.id_varian === id_varian ? { ...v, stok } : v)) })) }));
  };
  const selesai = () => { setBuka(null); jalankanCari(); };
  // A new article becomes the only result, with its size form open; the search
  // is set to its name so later refreshes find it again.
  const artikelBaru = (a) => {
    setF({ ...FILTER_KOSONG, q: `${a.merek} ${a.nama}` });
    setHasil({ artikel: [{ ...a, harga_akhir: a.harga_jual - a.potongan, varian: [] }], lebih: 0 });
    setBuka('ukuran:' + a.id_artikel);
  };
  const cabangLain = (master ? master.cabang : []).filter((c) => c.aktif && c.id_cabang !== sesi.cabang.id_cabang);

  return (
    <Layar judul="Stok barang" kembali={kembali}>
      <Isian placeholder="Cari kategori / merek / artikel" value={f.q} onChangeText={isi('q')} returnKeyType="search" onSubmitEditing={() => { if (adaFilter) jalankanCari(); }} />
      <Isian label="Ukuran" placeholder="42" value={f.ukuran} onChangeText={isi('ukuran')} />
      <Pilih label="Ketersediaan" pilihan={KETERSEDIAAN} nilai={f.ketersediaan} onPilih={isi('ketersediaan')} />
      <Baris>
        <Isian label="Harga min" keyboardType="number-pad" value={f.harga_min} onChangeText={angka('harga_min')} style={{ minWidth: 140 }} />
        <Isian label="Harga maks" keyboardType="number-pad" value={f.harga_maks} onChangeText={angka('harga_maks')} style={{ minWidth: 140 }} />
      </Baris>
      <Baris>
        <Tombol jenis="utama" label={sibuk ? 'Mencari...' : 'Cari'} disabled={sibuk || !adaFilter} onPress={jalankanCari} />
        <Tombol label="Kosongkan" onPress={() => { setF(FILTER_KOSONG); setHasil(null); setBuka(null); }} />
      </Baris>
      <Pesan {...pesan} />
      {hasil && !hasil.artikel.length && <Teks redup>Tidak ada barang yang cocok.</Teks>}
      {hasil && hasil.artikel.map((a) => (
        <Kartu key={a.id_artikel}>
          <Teks tebal>{a.merek} {a.nama} <Teks redup>({a.kategori})</Teks></Teks>
          <Teks>{a.harga_akhir < a.harga_jual ? `SALE ${rupiah(a.harga_akhir)} (normal ${rupiah(a.harga_jual)})` : rupiah(a.harga_jual)}</Teks>
          {a.varian.map((v) => (
            <Fragment key={v.id_varian}>
              <Tombol kecil jenis={v.stok <= 0 ? 'merah' : 'abu'} style={{ alignItems: 'flex-start' }}
                label={`${v.ukuran || 'tanpa ukuran'} · stok ${v.stok}${v.stok <= 0 ? ' (Habis)' : ''}`}
                onPress={() => alih(v.id_varian)} />
              {buka === v.id_varian && <FormVarian varian={v} cabang={cabangLain} atasan={atasan} onSelesai={stokBaru(v.id_varian)} />}
            </Fragment>
          ))}
          <Tombol kecil label="+ Ukuran" onPress={() => alih('ukuran:' + a.id_artikel)} />
          {buka === 'ukuran:' + a.id_artikel && <FormUkuran artikel={a} onSelesai={selesai} />}
          {atasan && <Tombol kecil label="Ubah artikel / harga / potongan" onPress={() => alih('artikel:' + a.id_artikel)} />}
          {buka === 'artikel:' + a.id_artikel && <FormArtikel awal={a} atasan={atasan} onSelesai={selesai} />}
        </Kartu>
      ))}
      {hasil && hasil.lebih > 0 && <Teks redup>{hasil.lebih} barang lain juga cocok. Perjelas pencarian untuk melihatnya.</Teks>}
      <Tombol label={buka === 'baru' ? 'Tutup form artikel baru' : '+ Artikel baru'} onPress={() => alih('baru')} />
      {buka === 'baru' && <FormArtikel atasan={atasan} onSelesai={artikelBaru} />}
    </Layar>
  );
}
