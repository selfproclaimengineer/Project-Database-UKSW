import { useState } from 'react';
import { api } from '../api';
import { Baris, Isian, Kartu, Layar, Memuat, Pesan, Pilih, Teks, Tombol, rupiah, useMuat } from '../ui';

const FILTER = [
  { nilai: 'hari_ini', label: 'Hari ini' },
  { nilai: 'proses', label: 'Treatment berjalan' },
  { nilai: 'belum_lunas', label: 'Belum lunas' },
  { nilai: 'po', label: 'PO belum diserahkan' },
  { nilai: 'cari', label: 'Cari' },
];
export const LABEL_STATUS = { proses: 'Proses', ready_to_contact: 'Siap dihubungi', selesai: 'Selesai' };
export const LABEL_BAYAR = { lunas: 'Lunas', dp: 'DP / sebagian', belum_bayar: 'Belum bayar' };

export default function DaftarNota({ kembali, buka }) {
  const [filter, setFilter] = useState('hari_ini');
  const [q, setQ] = useState('');
  const [kunciCari, setKunciCari] = useState('');
  const [daftar, galat, muat] = useMuat(() => api('transaksi_daftar', { filter, q: kunciCari }), [filter, kunciCari]);

  return (
    <Layar judul="Daftar nota" kembali={kembali} kanan={<Tombol kecil label="Muat ulang" onPress={muat} />}>
      <Pilih pilihan={FILTER} nilai={filter} onPilih={setFilter} />
      {filter === 'cari' && (
        <Baris>
          <Isian placeholder="No. nota / nama / HP" value={q} onChangeText={setQ} style={{ minWidth: 200 }} />
          <Tombol kecil label="Cari" onPress={() => setKunciCari(q.trim())} />
        </Baris>
      )}
      <Pesan teks={galat} jenis="galat" />
      {daftar === null && !galat ? <Memuat /> : null}
      {daftar && !daftar.length ? <Teks redup>Tidak ada nota.</Teks> : null}
      {daftar && daftar.map((t) => (
        <Kartu key={t.id_transaksi} onPress={() => buka('DetailNota', { id: t.id_transaksi })}
          style={t.status_nota === 'ready_to_contact' ? { borderColor: '#22c55e', borderWidth: 2 } : null}>
          <Teks tebal>{t.id_transaksi}{t.is_po ? ' · PO' : ''}{t.status === 'batal' ? ' · BATAL' : ''}</Teks>
          <Teks>{t.pelanggan ? `${t.pelanggan.nama} · ` : ''}{rupiah(t.total)} · {LABEL_BAYAR[t.status_bayar]}</Teks>
          {t.status_nota ? <Teks redup>{t.jumlah_item} barang · {LABEL_STATUS[t.status_nota]}</Teks> : null}
        </Kartu>
      ))}
    </Layar>
  );
}
