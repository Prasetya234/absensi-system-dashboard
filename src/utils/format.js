export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
export const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Urutan pilihan hari kerja (Senin dulu). value: 0 = Minggu ... 6 = Sabtu
export const PILIHAN_HARI = [1, 2, 3, 4, 5, 6, 0].map((value) => ({ value, label: HARI[value] }));

// Status absen masuk & pulang
export const STATUS = {
  early: { label: 'Early', className: 'status-early' },
  on_time: { label: 'On Time', className: 'status-on_time' },
  late: { label: 'Late', className: 'status-late' },
};

export function statusLabel(status) {
  return STATUS[status]?.label || '-';
}

// Date -> "2026-12-18" (waktu lokal)
export function toDateString(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "2026-12-18" -> Date
export function parseDate(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateString, days) {
  const date = parseDate(dateString);
  date.setDate(date.getDate() + days);
  return toDateString(date);
}

export function getToday() {
  return toDateString(new Date());
}

// Hari kerja terakhir (jika hari ini Sabtu/Minggu mundur ke Jumat)
export function getLastWorkday() {
  const date = new Date();
  while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() - 1);
  return toDateString(date);
}

// "2026-12-18" -> "Jumat, 18 Desember 2026"
export function formatTanggal(dateString) {
  const date = parseDate(dateString);
  return `${HARI[date.getDay()]}, ${date.getDate()} ${BULAN[date.getMonth()]} ${date.getFullYear()}`;
}

// "2026-12-18" -> "18 Des 2026"
export function formatTanggalSingkat(dateString) {
  const date = parseDate(dateString);
  return `${date.getDate()} ${BULAN_SINGKAT[date.getMonth()]} ${date.getFullYear()}`;
}

// "08:59:10" -> "08:59"
export function formatJam(time) {
  return time ? time.slice(0, 5) : '-';
}

// Masa kerja dari tanggal bergabung sampai tanggal tertentu: "2 th 3 bln", "5 bln", "12 hari"
export function masaKerja(joinDate, sampai) {
  if (!joinDate || !sampai || sampai < joinDate) return '-';
  const [y1, m1, d1] = joinDate.split('-').map(Number);
  const [y2, m2, d2] = sampai.split('-').map(Number);
  let bulan = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (bulan < 1) {
    const hari = Math.round((Date.parse(sampai) - Date.parse(joinDate)) / 86400000) + 1;
    return `${hari} hari`;
  }
  const tahun = Math.floor(bulan / 12);
  bulan %= 12;
  return [tahun ? `${tahun} th` : '', bulan ? `${bulan} bln` : ''].filter(Boolean).join(' ');
}

// "08:30" -> 510 (menit)
function keMenit(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// "09:00" dikurangi 60 menit -> "08:00" ("00:30" - 60 -> "23:30")
export function kurangiMenit(jam, menit) {
  if (!jam) return '-';
  const total = (((keMenit(jam) - Number(menit || 0)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// true jika jam selesai <= jam mulai (shift lewat tengah malam, contoh 23:00 - 07:00)
export function lewatTengahMalam(start, end) {
  return Boolean(start && end) && keMenit(end) <= keMenit(start);
}

// Lama shift (menit): 08:00-16:00 = 480, 23:00-07:00 = 480
export function lamaShift(start, end) {
  if (!start || !end) return 0;
  const lama = (keMenit(end) - keMenit(start) + 1440) % 1440;
  return lama === 0 ? 1440 : lama;
}

// 525 -> "8j 45m", 60 -> "1j", 30 -> "30m"
export function formatMenit(menit) {
  if (!menit) return '-';
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  if (!jam) return `${sisa}m`;
  return sisa ? `${jam}j ${sisa}m` : `${jam}j`;
}

// Durasi kerja dari jam masuk & pulang (pulang besok pagi tetap dihitung benar)
export function hitungDurasi(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  return (keMenit(checkOut) - keMenit(checkIn) + 1440) % 1440;
}

export function getSalam() {
  const jam = new Date().getHours();
  if (jam < 11) return 'Selamat Pagi';
  if (jam < 15) return 'Selamat Siang';
  if (jam < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function getInisial(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((kata) => kata[0].toUpperCase())
    .join('');
}

// Persentase perubahan: (8, 7) -> 14.3
export function persenPerubahan(sekarang, sebelumnya) {
  if (!sebelumnya) return sekarang ? 100 : 0;
  return Math.round(((sekarang - sebelumnya) / sebelumnya) * 1000) / 10;
}

// Status pengajuan izin & reimburse
export const STATUS_PENGAJUAN = {
  pending: { label: 'Menunggu', className: 'status-pending' },
  approved: { label: 'Disetujui', className: 'status-approved' },
  rejected: { label: 'Ditolak', className: 'status-rejected' },
};

export const JENIS_IZIN = { sakit: 'Sakit', izin: 'Izin', cuti: 'Cuti' };

// 141900 -> "Rp 141.900"
export function formatRupiah(angka) {
  if (angka === null || angka === undefined || angka === '') return '-';
  return `Rp ${String(Math.round(angka)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

// Jumlah hari (inklusif): 2026-12-21 s/d 2026-12-22 -> 2
export function hitungHari(start, end) {
  return Math.round((parseDate(end) - parseDate(start)) / 86400000) + 1;
}

// "2026-12-20T02:23:16.000Z" -> "20 Des 2026 09:23"
export function formatWaktu(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, '0');
  return `${formatTanggalSingkat(toDateString(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
