import { useState } from 'react';
import { api } from '../api';
import { View } from 'react-native';
import { Baris, Dropdown, Isian, Kartu, Layar, METODE, Pesan, Pilih, Teks, Tombol, rupiah, useAksi } from '../ui';


// Product search on the server (same as the Stok screen); the price shown is after potongan.
export function TambahProduk({ onTambah }) {
  const [q, setQ] = useState('');
  const [ukuran, setUkuran] = useState('');
  const [daftar, setDaftar] = useState(null);
  const [jalankan, sibuk, pesan] = useAksi();
  const cari = async () => {
    const r = await jalankan(() => api('stok_daftar', { q, ukuran }));
    if (r) setDaftar(r.artikel.flatMap((a) => a.varian.map((v) => ({ ...v, harga: a.harga_akhir, nama: `${a.merek} ${a.nama} ${v.ukuran}`.trim() }))));
  };
  const bisa = !sibuk && !!(q.trim() || ukuran.trim());
  return (
    <Kartu>
      <Isian label="Cari produk (merek, nama)" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => { if (bisa) cari(); }} />
      <Baris>
        <Isian label="Ukuran (opsional)" value={ukuran} onChangeText={setUkuran} style={{ minWidth: 120 }} />
        <Tombol label={sibuk ? 'Mencari...' : 'Cari'} disabled={!bisa} onPress={cari} />
      </Baris>
      <Pesan {...pesan} />
      {daftar && !daftar.length && <Teks redup>Tidak ada produk yang cocok.</Teks>}
      {daftar && daftar.map((v) => (
        <Tombol key={v.id_varian} kecil label={`${v.nama} · ${rupiah(v.harga)} · stok ${v.stok}`} onPress={() => { onTambah(v); setDaftar(null); setQ(''); setUkuran(''); }} />
      ))}
    </Kartu>
  );
}

const SEPATU_KOSONG = { merek: '', warna: '', ukuran: '', tali: '', jenis: [] };

// One card per pair: shoe fields on the left, treatments (dropdown + price) on the right.
function KartuSepatu({ no, sepatu, jenisList, ubah, hapus }) {
  const isi = (k) => (t) => ubah({ ...sepatu, [k]: t });
  const pilihan = (kecuali) => jenisList
    .filter((j) => j.id_jenis === kecuali || !sepatu.jenis.some((x) => x.id_jenis === j.id_jenis))
    .map((j) => ({ nilai: j.id_jenis, grup: j.kategori, label: `${j.nama} · ${j.harga_bebas ? 'mulai ' : ''}${rupiah(j.harga)}` }));
  const jadi = (id) => { const j = jenisList.find((x) => x.id_jenis === id); return { id_jenis: id, harga: j.harga_bebas ? '' : j.harga }; };
  const setJenis = (jenis) => ubah({ ...sepatu, jenis });
  return (
    <Kartu>
      <Baris style={{ justifyContent: 'space-between' }}>
        <Teks tebal>Sepatu {no}</Teks>
        <Tombol kecil jenis="merah" label="Hapus" aksesLabel={`Hapus sepatu ${no}`} onPress={hapus} />
      </Baris>
      <Baris style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Isian label="Merek" accessibilityLabel={`Merek sepatu ${no}`} placeholder="Diadora" value={sepatu.merek} onChangeText={isi('merek')} />
          <Isian label="Warna" accessibilityLabel={`Warna sepatu ${no}`} placeholder="Navy White Gum" value={sepatu.warna} onChangeText={isi('warna')} />
          <Isian label="Ukuran" accessibilityLabel={`Ukuran sepatu ${no}`} placeholder="43" value={sepatu.ukuran} onChangeText={isi('ukuran')} />
          <Isian label="Tali sepatu" accessibilityLabel={`Tali sepatu ${no}`} placeholder="putih, ikut" value={sepatu.tali} onChangeText={isi('tali')} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Teks redup>Treatment</Teks>
          {sepatu.jenis.map((x, k) => {
            const j = jenisList.find((y) => y.id_jenis === x.id_jenis);
            return (
              <View key={x.id_jenis} style={{ gap: 4 }}>
                <Dropdown aksesLabel={`Treatment ${k + 1} sepatu ${no}`} pilihan={pilihan(x.id_jenis)} nilai={x.id_jenis}
                  onPilih={(id) => setJenis(sepatu.jenis.map((y, m) => (m === k ? jadi(id) : y)))} />
                <Baris style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                  {j && j.harga_bebas
                    ? <View style={{ flex: 1 }}><Isian accessibilityLabel={`Harga ${j.nama} sepatu ${no}`} placeholder={`min ${j.harga}`} keyboardType="number-pad" value={String(x.harga)}
                        onChangeText={(t) => setJenis(sepatu.jenis.map((y, m) => (m === k ? { ...y, harga: t.replace(/\D/g, '') } : y)))} /></View>
                    : <Teks style={{ flex: 1 }}>{rupiah(x.harga)}</Teks>}
                  <Tombol kecil label="✕" aksesLabel={`Hapus treatment ${k + 1} sepatu ${no}`} onPress={() => setJenis(sepatu.jenis.filter((_, m) => m !== k))} />
                </Baris>
              </View>
            );
          })}
          {pilihan().length > 0 && (
            <Dropdown aksesLabel={`Tambah treatment sepatu ${no}`} kosong="+ treatment" pilihan={pilihan()} nilai={null}
              onPilih={(id) => setJenis([...sepatu.jenis, jadi(id)])} />
          )}
        </View>
      </Baris>
    </Kartu>
  );
}

export default function NotaBaru({ master, kembali, buka }) {
  const [pelanggan, setPelanggan] = useState({ nama: '', telepon: '' });
  const [isPo, setIsPo] = useState(false);
  const [produk, setProduk] = useState([]);
  const [treatment, setTreatment] = useState([]);
  const [bayar, setBayar] = useState({ metode: 'tunai', nominal: '' });
  const [catatan, setCatatan] = useState('');
  const [jalankan, sibuk, pesan] = useAksi();

  const jenisList = (master ? master.jenis_treatment : []).filter((j) => j.aktif);

  // Display estimate only; the server recomputes and is authoritative.
  const total = produk.reduce((t, p) => t + p.qty * p.harga, 0) +
    treatment.reduce((t, i) => t + i.jenis.reduce((u, j) => u + Number(j.harga || 0), 0), 0);
  const dibayar = Number(bayar.nominal || 0);

  const tambahProduk = (v) => setProduk((ps) => {
    const ada = ps.find((p) => p.id_varian === v.id_varian);
    return ada ? ps.map((p) => (p === ada ? { ...p, qty: p.qty + 1 } : p)) : [...ps, { ...v, qty: 1 }];
  });

  const simpan = async () => {
    const t = await jalankan(() => api('transaksi_buat', {
      nama: pelanggan.nama,
      telepon: pelanggan.telepon,
      is_po: isPo,
      produk: produk.map((p) => ({ id_varian: p.id_varian, qty: p.qty })),
      // Untouched empty cards are skipped; half-filled ones go to the server, which names the missing field.
      treatment: treatment.filter((i) => i.merek.trim() || i.jenis.length),
      pembayaran: [{ metode: bayar.metode, nominal: dibayar }],
      catatan,
    }));
    if (t) { kembali(); buka('DetailNota', { id: t.id_transaksi }); }
  };

  return (
    <Layar judul="Nota baru" kembali={kembali}>
      <Teks tebal>Pelanggan</Teks>
      <Baris style={{ flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}><Isian label="Nama pelanggan" value={pelanggan.nama} onChangeText={(nama) => setPelanggan({ ...pelanggan, nama })} /></View>
        <View style={{ flex: 1 }}><Isian label="No HP pelanggan" placeholder="08..." keyboardType="phone-pad" value={pelanggan.telepon} onChangeText={(telepon) => setPelanggan({ ...pelanggan, telepon })} /></View>
      </Baris>
      <Pilih label="Jenis nota" pilihan={[{ nilai: false, label: 'Biasa' }, { nilai: true, label: 'Pre-Order (DP 50%)' }]} nilai={isPo} onPilih={(v) => { setIsPo(v); if (v) setTreatment([]); }} />

      <Teks tebal besar>Produk</Teks>
      {produk.map((p) => (
        <Kartu key={p.id_varian}>
          <Teks>{p.nama} · {rupiah(p.harga)}{!isPo && p.qty > p.stok ? ` · stok cuma ${p.stok}!` : ''}</Teks>
          <Baris>
            <Tombol kecil label="−" aksesLabel="Kurangi" onPress={() => setProduk((ps) => ps.map((x) => (x === p ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))} />
            <Teks tebal>{p.qty}</Teks>
            <Tombol kecil label="+" aksesLabel="Tambah" onPress={() => tambahProduk(p)} />
          </Baris>
        </Kartu>
      ))}
      <TambahProduk onTambah={tambahProduk} />

      {!isPo && (
        <>
          <Teks tebal besar>Treatment</Teks>
          {treatment.map((i, idx) => (
            <KartuSepatu key={i.kunci} no={idx + 1} sepatu={i} jenisList={jenisList}
              ubah={(baru) => setTreatment((ts) => ts.map((x, k) => (k === idx ? baru : x)))}
              hapus={() => setTreatment((ts) => ts.filter((_, k) => k !== idx))} />
          ))}
          <Tombol label="+ Sepatu untuk treatment" onPress={() => setTreatment((ts) => [...ts, { ...SEPATU_KOSONG, kunci: Date.now() }])} />
        </>
      )}

      <Kartu>
        <Teks tebal besar>Total {rupiah(total)}</Teks>
        {isPo ? <Teks redup>DP {rupiah(Math.ceil(total / 2))} (atau lunas), satu kali bayar</Teks>
          : !produk.length && treatment.length ? <Teks redup>Treatment: bayar lunas sekarang, atau kosongkan dan bayar saat diambil (tidak bisa DP)</Teks> : null}
      </Kartu>

      <Teks tebal besar>Pembayaran</Teks>
      <Kartu>
        <Pilih pilihan={METODE} nilai={bayar.metode} onPilih={(metode) => setBayar({ ...bayar, metode })} />
        <Baris>
          <Isian placeholder="Nominal" keyboardType="number-pad" value={bayar.nominal} onChangeText={(t) => setBayar({ ...bayar, nominal: t.replace(/\D/g, '') })} style={{ minWidth: 160 }} />
          <Tombol kecil label="Lunas" onPress={() => setBayar({ ...bayar, nominal: String(total) })} />
          {isPo && <Tombol kecil label="DP 50%" onPress={() => setBayar({ ...bayar, nominal: String(Math.ceil(total / 2)) })} />}
        </Baris>
      </Kartu>
      <Teks>Total {rupiah(total)} · Dibayar {rupiah(dibayar)} · {dibayar >= total ? 'Lunas' : `Kurang ${rupiah(total - dibayar)}`}</Teks>
      {dibayar > total && <Pesan jenis="galat" teks={`Lebih ${rupiah(dibayar - total)}, kurangi nominal`} />}
      <Teks redup>Foto bukti QRIS/transfer kirim ke grup WhatsApp toko.</Teks>
      <Isian label="Catatan (opsional)" value={catatan} onChangeText={setCatatan} />
      <Pesan {...pesan} />
      <Tombol jenis="utama" label={sibuk ? 'Menyimpan…' : 'Simpan nota'} disabled={sibuk || !pelanggan.nama.trim() || !pelanggan.telepon.trim() || (!produk.length && !treatment.length)} onPress={simpan} />
    </Layar>
  );
}
