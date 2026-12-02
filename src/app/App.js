import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { api, aturSaatKeluar, muatSesi, simpanSesi } from './src/api';
import { Memuat } from './src/ui';
import Masuk from './src/layar/Masuk';
import Beranda from './src/layar/Beranda';
import NotaBaru from './src/layar/NotaBaru';
import DaftarNota from './src/layar/DaftarNota';
import DetailNota from './src/layar/DetailNota';
import Stok from './src/layar/Stok';
import Restock from './src/layar/Restock';
import Pengeluaran from './src/layar/Pengeluaran';
import TutupKas from './src/layar/TutupKas';
import Laporan from './src/layar/Laporan';
import Master from './src/layar/Master';
import Akun from './src/layar/Akun';

const LAYAR = { Beranda, NotaBaru, DaftarNota, DetailNota, Stok, Restock, Pengeluaran, TutupKas, Laporan, Master, Akun };

export default function App() {
  const [sesi, setSesi] = useState(undefined); // undefined = still loading
  const [master, setMaster] = useState(null);
  const [tumpukan, setTumpukan] = useState([{ nama: 'Beranda' }]);

  const keluar = async () => {
    await simpanSesi(null);
    setSesi(null);
    setMaster(null);
    setTumpukan([{ nama: 'Beranda' }]);
  };

  useEffect(() => {
    aturSaatKeluar(keluar);
    muatSesi().then(setSesi);
  }, []);

  // Reference data (branches, treatment prices, discounts) for choices.
  const muatMaster = () => api('data_awal').then(setMaster).catch(() => {});
  useEffect(() => { if (sesi) muatMaster(); }, [sesi]);

  // Simple screen stack: open pushes, back pops. The Android back button pops too.
  const buka = (nama, props = {}) => setTumpukan((t) => [...t, { nama, props }]);
  const kembali = () => setTumpukan((t) => (t.length > 1 ? t.slice(0, -1) : t));
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tumpukan.length > 1) { kembali(); return true; }
      return false;
    });
    return () => h.remove();
  }, [tumpukan]);

  let isi;
  if (sesi === undefined) isi = <Memuat />;
  else if (!sesi) isi = <Masuk onMasuk={async (s) => { await simpanSesi(s); setSesi(s); }} />;
  else {
    const atas = tumpukan[tumpukan.length - 1];
    const Komponen = LAYAR[atas.nama];
    isi = <Komponen key={tumpukan.length} {...atas.props} sesi={sesi} master={master} muatMaster={muatMaster} buka={buka} kembali={kembali} keluar={keluar} />;
  }

  return (
    <View style={gaya.akar}>
      <StatusBar style="dark" />
      {isi}
    </View>
  );
}

const gaya = StyleSheet.create({ akar: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'web' ? 0 : 32 } });
