import { useState } from 'react';
import { api } from '../api';
import { Isian, Layar, Pesan, Pilih, Teks, Tombol, useAksi, useMuat } from '../ui';

export default function Masuk({ onMasuk }) {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [cabang, setCabang] = useState('CB1');
  const [jalankan, sibuk, pesan] = useAksi();
  const [cabangList, galatCabang] = useMuat(() => api('cabang_publik'));

  const masuk = async () => {
    const s = await jalankan(() => api('login', { id_pegawai: id.trim().toUpperCase(), pin, id_cabang: cabang }));
    if (s) onMasuk(s);
  };

  return (
    <Layar judul="Endar — Masuk">
      <Teks redup>Masuk dengan ID pegawai (contoh PG0002) dan PIN 6 angka.</Teks>
      <Isian label="ID pegawai" value={id} onChangeText={setId} autoCapitalize="characters" autoCorrect={false} />
      <Isian label="PIN" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry />
      <Pilih label="Cabang hari ini" pilihan={(cabangList || []).map((c) => ({ nilai: c.id_cabang, label: c.nama }))} nilai={cabang} onPilih={setCabang} />
      <Pesan teks={galatCabang} jenis="galat" />
      <Pesan {...pesan} />
      <Tombol jenis="utama" label={sibuk ? 'Memproses…' : 'Masuk'} disabled={sibuk || !id || pin.length !== 6} onPress={masuk} />
    </Layar>
  );
}
