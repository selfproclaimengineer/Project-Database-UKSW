import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../api';
import { Baris, Isian, Kartu, Layar, Pesan, Tabel, Teks, Tombol, manajemen, useAksi } from '../ui';
import { FormArtikel } from './Stok';

const BARIS_KOSONG = { ukuran: '', qty: '' };

// One delivery of one article: pick (or create) the article, then one row per size.
// The server writes every size or none.
export default function Restock({ sesi, kembali }) {
  const atasan = manajemen(sesi);
  const [q, setQ] = useState('');
  const [hasil, setHasil] = useState(null);
  const [artikel, setArtikel] = useState(null);
  const [baru, setBaru] = useState(false);
  const [baris, setBaris] = useState([BARIS_KOSONG]);
  const [beli, setBeli] = useState({ harga_beli: '', supplier: '' });
  const [tercatat, setTercatat] = useState(null);
  const [cari, mencari, pesanCari] = useAksi();
  const [simpan, menyimpan, pesan] = useAksi();

  const jalankanCari = async () => { const r = await cari(() => api('stok_daftar', { q })); if (r) setHasil(r.artikel); };
  const pilih = (a) => { setArtikel(a); setHasil(null); setBaru(false); setBaris([BARIS_KOSONG]); setTercatat(null); };
  const ubah = (i, isi) => setBaris((bs) => bs.map((b, j) => (j === i ? { ...b, ...isi } : b)));
  // A size chip fills the empty first row, otherwise adds a row; a size already listed is not added twice.
  const tambah = (ukuran) => setBaris((bs) => {
    if (ukuran && bs.some((b) => b.ukuran.trim().toLowerCase() === ukuran.toLowerCase())) return bs;
    if (ukuran && bs.length === 1 && !bs[0].ukuran && !bs[0].qty) return [{ ukuran, qty: '' }];
    return [...bs, { ukuran: ukuran || '', qty: '' }];
  });
  const terisi = baris.filter((b) => b.ukuran.trim() || b.qty);
  const kirim = async () => {
    const r = await simpan(() => api('restock_banyak', {
      id_artikel: artikel.id_artikel, harga_beli: Number(beli.harga_beli || 0), supplier: beli.supplier,
      baris: terisi.map((b) => ({ ukuran: b.ukuran, qty: Number(b.qty || 0) })),
    }), 'Restock tercatat');
    if (!r) return;
    const masuk = Object.fromEntries(terisi.map((b) => [b.ukuran.trim().toLowerCase(), Number(b.qty)]));
    setTercatat(r.varian.map((v) => ({ ...v, masuk: masuk[v.ukuran.toLowerCase()] })));
    // Size chips show the new stock, including sizes this delivery created.
    setArtikel((a) => ({ ...a, varian: [...a.varian.filter((v) => !r.varian.some((x) => x.id_varian === v.id_varian)), ...r.varian] }));
    setBaris([BARIS_KOSONG]);
  };

  return (
    <Layar judul="Restock barang masuk" kembali={kembali}>
      {!artikel ? (
        <>
          <Isian label="Cari artikel (merek / nama)" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => { if (q.trim()) jalankanCari(); }} />
          <Tombol jenis="utama" label={mencari ? 'Mencari...' : 'Cari'} disabled={mencari || !q.trim()} onPress={jalankanCari} />
          <Pesan {...pesanCari} />
          {hasil && !hasil.length && <Teks redup>Artikel tidak ditemukan. Buat artikel baru di bawah.</Teks>}
          {hasil && hasil.map((a) => (
            <Tombol key={a.id_artikel} kecil style={{ alignItems: 'flex-start' }} label={`${a.merek} ${a.nama}`} onPress={() => pilih(a)} />
          ))}
          <Tombol label={baru ? 'Tutup form artikel baru' : '+ Artikel baru'} onPress={() => setBaru(!baru)} />
          {baru && <FormArtikel atasan={atasan} onSelesai={(a) => pilih({ ...a, varian: [] })} />}
        </>
      ) : (
        <>
          <Kartu style={{ backgroundColor: '#fff7ed' }}>
            <Teks tebal besar>{artikel.merek} {artikel.nama}</Teks>
            <Tombol kecil label="Ganti artikel" onPress={() => { setArtikel(null); setTercatat(null); }} />
          </Kartu>

          {tercatat && (
            <Kartu>
              <Teks tebal>Restock tercatat</Teks>
              <Tabel kolom={[{ label: 'Ukuran' }, { label: 'Masuk', kanan: true }, { label: 'Stok sekarang', flex: 1.4, kanan: true }]}
                baris={tercatat.map((v) => ({ kunci: v.id_varian, sel: [v.ukuran || '(tanpa ukuran)', `+${v.masuk}`, String(v.stok)] }))} />
            </Kartu>
          )}

          {artikel.varian.length > 0 && (
            <>
              <Teks redup>Ukuran yang sudah ada (ketuk untuk menambah baris):</Teks>
              <Baris>
                {artikel.varian.map((v) => <Tombol key={v.id_varian} kecil label={`${v.ukuran || 'tanpa ukuran'} · stok ${v.stok}`} onPress={() => tambah(v.ukuran)} />)}
              </Baris>
            </>
          )}
          {baris.map((b, i) => (
            <Baris key={i} style={{ flexWrap: 'nowrap' }}>
              <View style={{ flex: 1 }}>
                <Isian label={i ? undefined : 'Ukuran'} accessibilityLabel={`Ukuran baris ${i + 1}`} placeholder="42" value={b.ukuran} onChangeText={(ukuran) => ubah(i, { ukuran })} />
              </View>
              <View style={{ flex: 1 }}>
                <Isian label={i ? undefined : 'Jumlah masuk'} accessibilityLabel={`Jumlah baris ${i + 1}`} placeholder="0" keyboardType="number-pad" value={b.qty} onChangeText={(t) => ubah(i, { qty: t.replace(/\D/g, '') })} />
              </View>
              {baris.length > 1 && <Tombol kecil jenis="merah" label="Hapus" aksesLabel={`Hapus baris ${i + 1}`} onPress={() => setBaris((bs) => bs.filter((_, j) => j !== i))} style={{ alignSelf: 'flex-end' }} />}
            </Baris>
          ))}
          <Tombol kecil label="+ Ukuran" onPress={() => tambah('')} />
          <Isian label="Harga beli per unit (boleh kosong, diisi owner)" keyboardType="number-pad" value={beli.harga_beli} onChangeText={(t) => setBeli({ ...beli, harga_beli: t.replace(/\D/g, '') })} />
          <Isian label="Supplier (opsional)" value={beli.supplier} onChangeText={(supplier) => setBeli({ ...beli, supplier })} />
          <Pesan {...pesan} />
          <Tombol jenis="utama" label={menyimpan ? 'Menyimpan...' : 'Simpan restock'} disabled={menyimpan || !terisi.length} onPress={kirim} />
        </>
      )}
    </Layar>
  );
}
