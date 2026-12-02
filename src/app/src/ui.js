// Shared look, following the canteen app: white, orange, big buttons, one column.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export const warna = {
  utama: '#e4572e', hijau: '#22c55e', merah: '#b91c1c', abu: '#e5e7eb',
  teks: '#111827', redup: '#6b7280', garis: '#d1d5db', krem: '#fff7ed',
};

// Presentation copy: built with EXPO_PUBLIC_DEMO=1 and pointed at the DEMO sheet (see docs/demo.md).
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

export const METODE = [{ nilai: 'tunai', label: 'Tunai' }, { nilai: 'qris', label: 'QRIS' }, { nilai: 'transfer', label: 'Transfer' }, { nilai: 'edc', label: 'EDC' }];

// Owner and store manager share the same rights.
export const manajemen = (sesi) => sesi.pegawai.role !== 'staf';

export const LABEL_ROLE = { owner: 'Owner', manager: 'Store manager', staf: 'Shopkeeper' };

export function Layar({ judul, kembali, kanan, children }) {
  return (
    <View style={s.layar}>
      {DEMO ? <Text style={s.demo}>DEMO · data contoh, bukan data toko</Text> : null}
      <View style={s.kepala}>
        {kembali ? <Tombol kecil label="‹" onPress={kembali} aksesLabel="Kembali" /> : null}
        <Text style={s.judul} numberOfLines={1}>{judul}</Text>
        {kanan}
      </View>
      <ScrollView contentContainerStyle={s.isi} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

export function Tombol({ label, onPress, jenis = 'abu', kecil, disabled, aksesLabel, style }) {
  const latar = { utama: warna.utama, hijau: warna.hijau, merah: warna.merah, abu: warna.abu }[jenis];
  const teks = jenis === 'abu' ? warna.teks : jenis === 'hijau' ? '#052e16' : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={aksesLabel || label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.tombol, kecil && s.tombolKecil, { backgroundColor: latar, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }, style]}
    >
      <Text style={[s.tombolTeks, kecil && { fontSize: 14 }, { color: teks }]}>{label}</Text>
    </Pressable>
  );
}

export function Isian({ label, style, ...props }) {
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={warna.redup} style={[s.input, style]} accessibilityLabel={label} {...props} />
    </View>
  );
}

// Tap-to-open list for long option sets (e.g. treatment types). The list opens
// inline below the field in its own scroll area, grouped by `grup`; no extra library.
export function Dropdown({ pilihan, nilai, onPilih, kosong = 'Pilih...', aksesLabel }) {
  const [buka, setBuka] = useState(false);
  const dipilih = pilihan.find((p) => p.nilai === nilai);
  const grup = [...new Set(pilihan.map((p) => p.grup || ''))];
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={aksesLabel} accessibilityState={{ expanded: buka }} onPress={() => setBuka(!buka)}
        style={[s.input, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <Text style={{ color: dipilih ? warna.teks : warna.redup, flexShrink: 1 }} numberOfLines={1}>{dipilih ? dipilih.label : kosong}</Text>
        <Text style={{ color: warna.redup }}>{buka ? '▴' : '▾'}</Text>
      </Pressable>
      {buka && (
        // Own scroll area (about 5 rows) so a long list does not push the page down.
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 240, borderWidth: 1, borderColor: warna.garis, borderRadius: 10, backgroundColor: '#fff' }}>
          {grup.map((g) => (
            <View key={g}>
              {g ? <Text style={{ fontSize: 12, color: warna.redup, paddingHorizontal: 10, paddingTop: 6 }}>{g}</Text> : null}
              {pilihan.filter((p) => (p.grup || '') === g).map((p) => (
                <Pressable key={String(p.nilai)} accessibilityRole="menuitem" onPress={() => { onPilih(p.nilai); setBuka(false); }}
                  style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 10, backgroundColor: pressed || p.nilai === nilai ? warna.krem : '#fff' })}>
                  <Text style={{ color: warna.teks }}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// Row of choice chips; replaces a dropdown without extra libraries.
export function Pilih({ label, pilihan, nilai, onPilih }) {
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={s.baris}>
        {pilihan.map((p) => {
          const aktif = p.nilai === nilai;
          return (
            <Pressable
              key={String(p.nilai)}
              accessibilityRole="radio"
              accessibilityState={{ selected: aktif }}
              onPress={() => onPilih(p.nilai)}
              style={[s.chip, aktif && { backgroundColor: warna.utama, borderColor: warna.utama }]}
            >
              <Text style={{ fontWeight: '700', color: aktif ? '#fff' : warna.teks }}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Kartu({ children, onPress, style }) {
  const Wadah = onPress ? Pressable : View;
  return <Wadah onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} style={[s.kartu, style]}>{children}</Wadah>;
}

export function Pesan({ teks, jenis }) {
  if (!teks) return null;
  const gaya = jenis === 'galat' ? { backgroundColor: warna.merah } : jenis === 'ok' ? { backgroundColor: warna.hijau } : null;
  const warnaTeks = jenis === 'galat' ? '#fff' : jenis === 'ok' ? '#052e16' : warna.teks;
  return <Text accessibilityLiveRegion="polite" style={[s.pesan, gaya, { color: warnaTeks }]}>{teks}</Text>;
}

export const Teks = ({ children, redup, tebal, besar, style }) => (
  <Text style={[{ color: redup ? warna.redup : warna.teks, fontWeight: tebal ? '700' : '400', fontSize: besar ? 20 : 15 }, style]}>{children}</Text>
);

export const Baris = ({ children, style }) => <View style={[s.baris, style]}>{children}</View>;

// Simple table: kolom [{ label, flex, kanan }], baris [{ kunci, sel: [text...], sorot, pilih, onPress }].
// sorot rows get a red tint (late, problem); pilih marks the tapped row.
export function Tabel({ kolom, baris }) {
  const sel = (isi, i, kepala) => (
    <Text key={i} style={[s.sel, { flex: kolom[i].flex || 1, textAlign: kolom[i].kanan ? 'right' : 'left' }, kepala && { fontWeight: '700', color: warna.redup, fontSize: 13 }]}>{isi}</Text>
  );
  return (
    <View>
      <View style={[s.barisTabel, { borderColor: warna.garis }]}>{kolom.map((k, i) => sel(k.label, i, true))}</View>
      {baris.map((b) => {
        const gaya = [s.barisTabel, b.sorot && { backgroundColor: '#fef2f2' }, b.pilih && { backgroundColor: warna.krem }];
        const isi = b.sel.map((x, i) => sel(x, i));
        return b.onPress
          ? <Pressable key={b.kunci} onPress={b.onPress} accessibilityRole="button" style={gaya}>{isi}</Pressable>
          : <View key={b.kunci} style={gaya}>{isi}</View>;
      })}
    </View>
  );
}

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const NAMA_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const keBulan = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const bulanIni = () => keBulan(new Date());
export const namaBulan = (b) => `${NAMA_BULAN[Number(b.slice(5)) - 1]} ${b.slice(0, 4)}`;
// '2026-10-31' -> '31 Oktober 2026'
export const tanggalPanjang = (tanggal) => `${Number(tanggal.slice(8, 10))} ${NAMA_BULAN[Number(tanggal.slice(5, 7)) - 1]} ${tanggal.slice(0, 4)}`;
// '2026-10-31' -> 'Jum 31'
export const namaHari = (tanggal) => `${NAMA_HARI[new Date(`${tanggal}T00:00:00`).getDay()]} ${Number(tanggal.slice(8))}`;

// Month picker ‹ Oktober 2026 ›; months after the current one are not offered.
export function PilihBulan({ bulan, onPilih }) {
  const geser = (n) => keBulan(new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5)) - 1 + n, 1));
  return (
    <View style={[s.baris, { justifyContent: 'space-between', flexWrap: 'nowrap' }]}>
      <Tombol kecil label="‹" aksesLabel="Bulan sebelumnya" onPress={() => onPilih(geser(-1))} />
      <Teks tebal>{namaBulan(bulan)}</Teks>
      <Tombol kecil label="›" aksesLabel="Bulan berikutnya" disabled={bulan >= bulanIni()} onPress={() => onPilih(geser(1))} />
    </View>
  );
}

export const Memuat = () => <ActivityIndicator size="large" color={warna.utama} style={{ marginTop: 32 }} />;

// Loads data from one API call; returns [data, error, reload].
export function useMuat(fungsi, deps = []) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');
  const muat = useCallback(() => {
    setGalat('');
    return fungsi().then(setData).catch((e) => setGalat(e.message));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { muat(); }, [muat]);
  return [data, galat, muat];
}

// Runs an API action with busy flag and message; returns [run, busy, message].
export function useAksi() {
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState({ teks: '', jenis: '' });
  const jalankan = async (fungsi, pesanOk) => {
    setSibuk(true);
    setPesan({ teks: '', jenis: '' });
    try {
      const hasil = await fungsi();
      if (pesanOk) setPesan({ teks: pesanOk, jenis: 'ok' });
      return hasil;
    } catch (e) {
      setPesan({ teks: e.message, jenis: 'galat' });
      return undefined;
    } finally {
      setSibuk(false);
    }
  };
  return [jalankan, sibuk, pesan];
}

export const s = StyleSheet.create({
  demo: { backgroundColor: '#7c3aed', color: '#fff', textAlign: 'center', fontSize: 12, fontWeight: '700', paddingVertical: 3 },
  layar: { flex: 1, backgroundColor: '#fff' },
  kepala: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderBottomWidth: 1, borderColor: warna.abu },
  judul: { flex: 1, fontSize: 20, fontWeight: '800', color: warna.teks },
  isi: { padding: 12, gap: 10, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' },
  tombol: { minHeight: 48, minWidth: 48, borderRadius: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  tombolKecil: { minHeight: 40, minWidth: 40, paddingHorizontal: 10 },
  tombolTeks: { fontWeight: '700', fontSize: 16 },
  label: { fontWeight: '700', color: warna.teks },
  input: { minHeight: 44, borderWidth: 1, borderColor: warna.garis, borderRadius: 10, paddingHorizontal: 10, fontSize: 16, color: warna.teks, backgroundColor: '#fff' },
  baris: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: warna.garis, justifyContent: 'center' },
  kartu: { borderWidth: 1, borderColor: warna.abu, borderRadius: 12, padding: 12, gap: 6, backgroundColor: '#fff' },
  barisTabel: { flexDirection: 'row', borderBottomWidth: 1, borderColor: warna.abu, paddingVertical: 8 },
  sel: { paddingHorizontal: 3, fontSize: 15, color: warna.teks },
  pesan: { padding: 10, borderRadius: 10, backgroundColor: warna.krem, fontWeight: '600', overflow: 'hidden' },
});
