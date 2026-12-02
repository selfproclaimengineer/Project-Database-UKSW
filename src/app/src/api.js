import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { API_URL } from './config';

// Phone location for attendance; {} when the user refuses, so the server decides.
export async function lokasiHp() {
  try {
    const izin = await Location.requestForegroundPermissionsAsync();
    if (izin.status !== 'granted') return {};
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return {};
  }
}

const KUNCI_SESI = 'sesi';
let token = null;
let saatKeluar = () => {};

export async function muatSesi() {
  const s = await AsyncStorage.getItem(KUNCI_SESI);
  const sesi = s ? JSON.parse(s) : null;
  token = sesi ? sesi.token : null;
  return sesi;
}

export async function simpanSesi(sesi) {
  token = sesi ? sesi.token : null;
  if (sesi) await AsyncStorage.setItem(KUNCI_SESI, JSON.stringify(sesi));
  else await AsyncStorage.removeItem(KUNCI_SESI);
}

export function aturSaatKeluar(f) {
  saatKeluar = f;
}

// Calls one API action. Throws Error with a message ready to show the user.
// text/plain avoids the CORS preflight that Apps Script cannot answer.
export async function api(aksi, data = {}) {
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi, token, data }),
    });
  } catch {
    throw new Error('Tidak ada koneksi internet');
  }
  let hasil;
  try {
    hasil = await res.json();
  } catch {
    throw new Error('Server tidak menjawab dengan benar (cek URL API)');
  }
  if (!hasil.ok) {
    if (hasil.keluar) saatKeluar();
    throw new Error(hasil.pesan);
  }
  return hasil.data;
}
