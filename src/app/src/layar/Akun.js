import { useState } from 'react';
import { api } from '../api';
import { Baris, Isian, Kartu, LABEL_ROLE, Layar, Memuat, Pesan, PilihBulan, Tabel, Teks, Tombol, bulanIni, namaHari, useAksi, useMuat } from '../ui';

const KOLOM_ABSEN = [{ label: 'Tanggal', flex: 1.3 }, { label: 'Shift' }, { label: 'Masuk', flex: 1.2 }, { label: 'Keluar', flex: 1.2 }, { label: 'Ket.', flex: 1.1 }];

export default function Akun({ sesi, kembali, keluar }) {
  const [bulan, setBulan] = useState(bulanIni);
  const [dimuat, galat] = useMuat(() => api('absensi_saya', { bulan }).then((r) => ({ ...r, bulan })), [bulan]);
  const absen = dimuat && dimuat.bulan === bulan ? dimuat : null; // hide the previous month while the next one loads
  const riwayat = absen ? [...absen.riwayat].sort((a, b) => b.tanggal.localeCompare(a.tanggal)) : [];
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [jalankan, sibuk, pesan] = useAksi();
  const angka = (f) => (t) => f(t.replace(/\D/g, '').slice(0, 6));

  return (
    <Layar judul="Akun" kembali={kembali}>
      <Teks>{sesi.pegawai.nama} · {sesi.pegawai.id_pegawai} · {LABEL_ROLE[sesi.pegawai.role]}</Teks>
      <Kartu>
        <Teks tebal>Ganti PIN</Teks>
        <Isian label="PIN lama" value={lama} onChangeText={angka(setLama)} keyboardType="number-pad" secureTextEntry />
        <Isian label="PIN baru (6 angka)" value={baru} onChangeText={angka(setBaru)} keyboardType="number-pad" secureTextEntry />
        <Pesan {...pesan} />
        <Tombol jenis="utama" label="Simpan PIN" disabled={sibuk || lama.length !== 6 || baru.length !== 6}
          onPress={async () => { if (await jalankan(() => api('ganti_pin', { pin_lama: lama, pin_baru: baru }), 'PIN diganti')) { setLama(''); setBaru(''); } }} />
      </Kartu>
      <Kartu>
        <Teks tebal>Absensi saya</Teks>
        <PilihBulan bulan={bulan} onPilih={setBulan} />
        <Pesan teks={galat} jenis="galat" />
        {!absen && !galat && <Memuat />}
        <Baris style={{ flexWrap: 'nowrap' }}>
          <Kartu style={{ flex: 1, alignItems: 'center', backgroundColor: '#f3f4f6' }}><Teks tebal besar>{riwayat.length}</Teks><Teks redup>hari hadir</Teks></Kartu>
          <Kartu style={{ flex: 1, alignItems: 'center', backgroundColor: '#f3f4f6' }}><Teks tebal besar style={{ color: '#b91c1c' }}>{riwayat.filter((a) => a.terlambat).length}</Teks><Teks redup>kali terlambat</Teks></Kartu>
        </Baris>
        {absen && !riwayat.length && <Teks redup>Belum ada absen di bulan ini.</Teks>}
        {riwayat.length > 0 && (
          <Tabel kolom={KOLOM_ABSEN} baris={riwayat.map((a) => ({
            kunci: a.id_absensi,
            sorot: a.terlambat,
            sel: [namaHari(a.tanggal), String(a.shift), a.jam_masuk.slice(11, 16), a.jam_keluar ? a.jam_keluar.slice(11, 16) : '…', a.terlambat ? 'Telat' : 'Tepat'],
          }))} />
        )}
      </Kartu>
      <Tombol jenis="merah" label="Keluar" onPress={async () => { await api('logout').catch(() => {}); keluar(); }} />
    </Layar>
  );
}
