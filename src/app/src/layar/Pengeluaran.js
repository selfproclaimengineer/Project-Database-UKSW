import { useState } from 'react';
import { api } from '../api';
import { Isian, Kartu, Layar, Pesan, Teks, Tombol, manajemen, rupiah, useAksi, useMuat } from '../ui';

const BATAS_KAS = 500000;

export default function Pengeluaran({ sesi, kembali }) {
  const atasan = manajemen(sesi);
  const [daftar, galat, muat] = useMuat(() => api('pengeluaran_daftar'));
  const [f, setF] = useState({ nominal: '', deskripsi: '' });
  const [jalankan, sibuk, pesan] = useAksi();

  const simpan = async () => {
    if (await jalankan(() => api('pengeluaran_tambah', { ...f, nominal: Number(f.nominal) }), atasan ? 'Pengeluaran tercatat' : 'Pengeluaran tercatat, menunggu persetujuan')) {
      setF({ nominal: '', deskripsi: '' });
      muat();
    }
  };

  return (
    <Layar judul="Pengeluaran hari ini" kembali={kembali}>
      <Kartu>
        <Isian label="Nominal" keyboardType="number-pad" value={f.nominal} onChangeText={(t) => setF({ ...f, nominal: t.replace(/\D/g, '') })} />
        {f.nominal !== '' && <Teks redup>{Number(f.nominal) < BATAS_KAS ? 'Diambil dari kas laci toko' : 'Rp500rb ke atas: owner yang transfer, tidak mengurangi kas laci'}</Teks>}
        <Isian label="Keterangan" placeholder="Beli 2 galon air" value={f.deskripsi} onChangeText={(deskripsi) => setF({ ...f, deskripsi })} />
        {!atasan && <Teks redup>Kirim foto struk ke grup WhatsApp toko.</Teks>}
        <Pesan {...pesan} />
        <Tombol jenis="utama" label="Simpan" disabled={sibuk || !f.nominal || !f.deskripsi.trim()} onPress={simpan} />
      </Kartu>
      <Pesan teks={galat} jenis="galat" />
      {daftar && (
        <>
          <Teks tebal>Total hari ini {rupiah(daftar.reduce((t, p) => t + p.nominal, 0))}</Teks>
          {daftar.map((p) => (
            <Kartu key={p.id_pengeluaran}>
              <Teks>{p.deskripsi} · {rupiah(p.nominal)} · {p.sumber === 'kas' ? 'kas laci' : 'transfer owner'}</Teks>
              {p.disetujui ? <Teks redup>Disetujui</Teks> : (
                atasan
                  ? <Tombol kecil jenis="hijau" label="Setujui" disabled={sibuk} onPress={async () => { if (await jalankan(() => api('pengeluaran_setujui', { id_pengeluaran: p.id_pengeluaran }))) muat(); }} />
                  : <Teks redup>Menunggu persetujuan</Teks>
              )}
            </Kartu>
          ))}
        </>
      )}
    </Layar>
  );
}
