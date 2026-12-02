import { useState } from 'react';
import { api, lokasiHp } from '../api';
import { Baris, Kartu, LABEL_ROLE, Memuat, Pesan, Pilih, Teks, Tombol, Layar, manajemen, useAksi, useMuat } from '../ui';

const SHIFT = [{ nilai: 1, label: 'Shift 1 (09–17)' }, { nilai: 2, label: 'Shift 2 (13–21)' }];

export default function Beranda({ sesi, buka }) {
  const atasan = manajemen(sesi);
  const [absen, galat, muat] = useMuat(() => api('absensi_saya'));
  const [shift, setShift] = useState(new Date().getHours() < 12 ? 1 : 2);
  const [jalankan, sibuk, pesan] = useAksi();

  const absenAksi = async (aksi) => {
    const ok = await jalankan(async () => api(aksi, { shift, ...(await lokasiHp()) }), aksi === 'absen_masuk' ? 'Absen masuk tercatat' : 'Absen keluar tercatat');
    if (ok) muat();
  };
  const hari = absen && absen.hari_ini;
  const jam = (w) => (w ? w.slice(11, 16) : '-');

  const menu = [
    ['Nota baru', 'NotaBaru', 'utama'],
    ['Daftar nota & treatment', 'DaftarNota'],
    ['Stok barang', 'Stok'],
    ['Restock barang masuk', 'Restock'],
    ['Pengeluaran harian', 'Pengeluaran'],
    ['Tutup kas / settlement', 'TutupKas'],
    atasan && ['Laporan bulanan', 'Laporan'],
    atasan && ['Master data', 'Master'],
    ['Akun & riwayat absen', 'Akun'],
  ].filter(Boolean);

  return (
    <Layar judul={`Halo, ${sesi.pegawai.nama}`}>
      <Teks redup>{sesi.cabang.nama} · {LABEL_ROLE[sesi.pegawai.role]}</Teks>
      <Kartu>
        <Teks tebal>Absensi hari ini</Teks>
        {absen === null && !galat ? <Memuat /> : (
          <>
            <Teks>Masuk {jam(hari && hari.jam_masuk)} · Keluar {jam(hari && hari.jam_keluar)}{hari ? ` · shift ${hari.shift}` : ''}</Teks>
            {hari && hari.terlambat ? <Pesan teks="Terlambat lebih dari 15 menit" jenis="galat" /> : null}
            {!hari && <Pilih pilihan={SHIFT} nilai={shift} onPilih={setShift} />}
            <Baris>
              <Tombol jenis="hijau" label="Absen masuk" disabled={sibuk || !!hari} onPress={() => absenAksi('absen_masuk')} />
              <Tombol label="Absen keluar" disabled={sibuk || !hari || !!hari.jam_keluar} onPress={() => absenAksi('absen_keluar')} />
            </Baris>
          </>
        )}
        <Pesan teks={galat} jenis="galat" />
        <Pesan {...pesan} />
      </Kartu>
      {menu.map(([label, layar, jenis]) => (
        <Tombol key={layar} label={label} jenis={jenis || 'abu'} onPress={() => buka(layar)} />
      ))}
    </Layar>
  );
}
