// Export Report Absensi ke file Excel (.xlsx) memakai ExcelJS (gratis).
// Isi file:
//   Sheet 1 "Rekap per Karyawan" -> satu baris per karyawan + baris TOTAL
//   Sheet 2 "Detail Absensi"     -> satu baris per absen harian
// Kolom jam (di kantor, dalam shift, istirahat, jam kerja, overtime) memakai format Excel [h]:mm
// sehingga bisa dijumlah langsung di Excel.
import {
  HARI,
  formatTanggalSingkat,
  getToday,
  kurangiMenit,
  lewatTengahMalam,
  masaKerja,
  parseDate,
  statusLabel,
} from './format';

// Warna (format ARGB) mengikuti tema aplikasi
const WARNA = {
  primary: 'FF0B3B78',
  primarySoft: 'FFE3E8F4',
  putih: 'FFFFFFFF',
  abuMuda: 'FFF3F4F6',
  garis: 'FFE5E7EB',
  abu: 'FF6B7280',
  status: {
    early: { bg: 'FFEFE7FD', fg: 'FF6A2BE0' },
    on_time: { bg: 'FFE3E8F4', fg: 'FF0B3B78' },
    late: { bg: 'FFFEF3C7', fg: 'FFB45309' },
    absent: { bg: 'FFFEE2E2', fg: 'FFDC2626' },
    izin: { bg: 'FFDCFCE7', fg: 'FF16A34A' },
  },
};

const GARIS_TIPIS = {
  top: { style: 'thin', color: { argb: WARNA.garis } },
  left: { style: 'thin', color: { argb: WARNA.garis } },
  bottom: { style: 'thin', color: { argb: WARNA.garis } },
  right: { style: 'thin', color: { argb: WARNA.garis } },
};

const FORMAT_JAM = '[h]:mm'; // contoh 126:45 (bisa lebih dari 24 jam)
const CETAK_LANDSCAPE = {
  // Saat dicetak: landscape, semua kolom muat 1 halaman lebar
  pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
};

// ---------- Fungsi bantu ----------

function isiWarna(cell, bg, fg, bold = false) {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.font = { color: { argb: fg }, bold };
}

// "2026-12-01" -> Date (agar dibaca Excel sebagai tanggal, bisa diurutkan & difilter)
function keTanggalExcel(dateString) {
  if (!dateString) return null;
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

// Menit -> nilai waktu Excel (1 = 24 jam)
function keWaktuExcel(menit) {
  return (menit || 0) / 1440;
}

// Huruf kolom Excel: 1 -> A, 27 -> AA
function hurufKolom(nomor) {
  let hasil = '';
  while (nomor > 0) {
    const sisa = (nomor - 1) % 26;
    hasil = String.fromCharCode(65 + sisa) + hasil;
    nomor = Math.floor((nomor - 1) / 26);
  }
  return hasil;
}

// Teks aturan jadwal: "Shift 1 08:00-16:00 (early < 07:00, late > 08:00) · ..."
function teksJadwal(report) {
  const { company, shifts = [] } = report;
  const jadwal = [
    ...shifts.map((shift) => ({ name: shift.name, start: shift.startTime, end: shift.endTime })),
    { name: 'Default', start: company.workStart, end: company.workEnd },
  ];
  return jadwal
    .map(
      (item) =>
        `${item.name} ${item.start}-${item.end}${lewatTengahMalam(item.start, item.end) ? ' (besoknya)' : ''}` +
        ` [masuk early < ${kurangiMenit(item.start, company.earlyMinutes)}, late > ${item.start}]`
    )
    .join('  ·  ');
}

// Kop laporan di baris paling atas. Mengembalikan nomor baris berikutnya.
function tulisKop(sheet, report, judul, jumlahKolom) {
  const { company } = report;
  const akhir = hurufKolom(jumlahKolom);
  const abu = { size: 10, color: { argb: WARNA.abu } };
  const baris = [
    { teks: judul, font: { bold: true, size: 15, color: { argb: WARNA.primary } } },
    { teks: company.name, font: { bold: true, size: 11 } },
    {
      teks: `Periode: ${formatTanggalSingkat(report.start)} - ${formatTanggalSingkat(report.end)}  ·  Hari kerja: ${report.hariKerja} hari`,
      font: abu,
    },
    { teks: `Jadwal: ${teksJadwal(report)}`, font: abu },
    {
      teks:
        `Batas early ${company.earlyMinutes} menit (pulang: early < jam selesai - ${company.earlyMinutes} menit, late > jam selesai). ` +
        `Jam kerja = waktu di dalam jadwal shift (jam mulai - jam selesai) - istirahat ${company.breakMinutes} menit ` +
        '(datang lebih awal tidak dihitung; istirahat Non Stop yang disetujui tidak dipotong). ' +
        'Overtime = jam pulang - jam selesai shift. Lupa absen pulang: jam pulang dianggap 24:00.',
      font: abu,
    },
    {
      teks: `Dibuat: ${new Date().toLocaleString('id-ID')}`,
      font: { size: 9, italic: true, color: { argb: WARNA.abu } },
    },
  ];

  baris.forEach((item, i) => {
    const nomor = i + 1;
    sheet.mergeCells(`A${nomor}:${akhir}${nomor}`);
    const cell = sheet.getCell(`A${nomor}`);
    cell.value = item.teks;
    cell.font = item.font;
  });
  return baris.length + 2; // satu baris kosong sebelum tabel
}

// Baris judul kolom tabel
function tulisHeader(sheet, nomorBaris, judulKolom) {
  const row = sheet.getRow(nomorBaris);
  judulKolom.forEach((judul, i) => {
    const cell = row.getCell(i + 1);
    cell.value = judul;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA.primary } };
    cell.font = { bold: true, color: { argb: WARNA.putih } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = GARIS_TIPIS;
  });
  row.height = 32;
}

// Baris grup kolom di atas header, contoh "Absen Masuk" di atas Early / On Time / Late
function tulisGrup(sheet, nomorBaris, kolom) {
  let dari = 1;
  kolom.forEach((item, i) => {
    const berikut = kolom[i + 1];
    if (berikut && berikut.grup === item.grup) return; // grup masih berlanjut
    const sampai = i + 1;
    if (dari !== sampai) sheet.mergeCells(nomorBaris, dari, nomorBaris, sampai);
    const cell = sheet.getCell(nomorBaris, dari);
    cell.value = item.grup || '';
    cell.font = { bold: true, color: { argb: WARNA.primary } };
    cell.alignment = { horizontal: 'center' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA.primarySoft } };
    dari = sampai + 1;
  });
}

function unduhFile(buffer, namaFile) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = namaFile;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// ---------- Sheet 1: Rekap per Karyawan ----------
// tipe: angka (dijumlah), persen, jam (menit -> [h]:mm, dijumlah), teks
const KOLOM_REKAP = [
  { grup: 'Karyawan', judul: 'NIK', key: 'nik', width: 10 },
  { grup: 'Karyawan', judul: 'Nama', key: 'name', width: 22 },
  { grup: 'Karyawan', judul: 'Departemen', key: 'department', width: 22 },
  { grup: 'Karyawan', judul: 'Tgl Bergabung', key: 'joinDate', width: 12, tipe: 'tanggal' },
  { grup: 'Karyawan', judul: 'Tgl Keluar', key: 'leaveDate', width: 12, tipe: 'tanggal' },
  { grup: 'Karyawan', judul: 'Masa Kerja', key: 'masaKerja', width: 12 },
  { grup: 'Karyawan', judul: 'Shift', key: 'shift', width: 28 },
  { grup: 'Kehadiran', judul: 'Hari Kerja', key: 'hariKerja', width: 8, tipe: 'angka' },
  { grup: 'Kehadiran', judul: 'Hadir', key: 'hadir', width: 8, tipe: 'angka' },
  { grup: 'Kehadiran', judul: 'Izin', key: 'izin', width: 8, tipe: 'angka', warna: 'izin' },
  { grup: 'Kehadiran', judul: 'Tidak Hadir', key: 'tidakHadir', width: 8, tipe: 'angka', warna: 'absent' },
  { grup: 'Kehadiran', judul: '% Hadir', key: 'persen', width: 8, tipe: 'persen' },
  { grup: 'Absen Masuk', judul: 'Early', key: 'masukEarly', width: 8, tipe: 'angka', warna: 'early' },
  { grup: 'Absen Masuk', judul: 'On Time', key: 'masukOnTime', width: 8, tipe: 'angka', warna: 'on_time' },
  { grup: 'Absen Masuk', judul: 'Late', key: 'masukLate', width: 8, tipe: 'angka', warna: 'late' },
  { grup: 'Absen Pulang', judul: 'Early', key: 'pulangEarly', width: 8, tipe: 'angka', warna: 'early' },
  { grup: 'Absen Pulang', judul: 'On Time', key: 'pulangOnTime', width: 8, tipe: 'angka', warna: 'on_time' },
  { grup: 'Absen Pulang', judul: 'Late', key: 'pulangLate', width: 8, tipe: 'angka', warna: 'late' },
  { grup: 'Absen Pulang', judul: 'Lupa Absen (24:00)', key: 'tidakAbsenPulang', width: 10, tipe: 'angka', warna: 'absent' },
  { grup: 'Jam Kerja', judul: 'Di Kantor', key: 'totalDurasiMenit', width: 10, tipe: 'jam' },
  { grup: 'Jam Kerja', judul: 'Dalam Shift', key: 'totalDalamShiftMenit', width: 10, tipe: 'jam' },
  { grup: 'Jam Kerja', judul: 'Istirahat', key: 'totalIstirahatMenit', width: 10, tipe: 'jam' },
  { grup: 'Jam Kerja', judul: 'Non Stop', key: 'totalNonStopMenit', width: 10, tipe: 'jam', warna: 'izin' },
  { grup: 'Jam Kerja', judul: 'Total Jam Kerja', key: 'totalMenitKerja', width: 11, tipe: 'jam', tebal: true },
  { grup: 'Jam Kerja', judul: 'Overtime', key: 'totalOvertimeMenit', width: 10, tipe: 'jam', warna: 'late' },
  { grup: 'Jam Kerja', judul: 'Hari OT', key: 'hariOvertime', width: 8, tipe: 'angka' },
];

function nilaiRekap(data, kolom) {
  if (kolom.key === 'shift') return `${data.shiftName} (${data.shiftStart}-${data.shiftEnd})`;
  if (kolom.key === 'masaKerja') return masaKerja(data.joinDate, data.leaveDate || getToday());
  if (kolom.tipe === 'tanggal') return keTanggalExcel(data[kolom.key]);
  if (kolom.key === 'persen') {
    // hari kerja yang ada absennya / hari kerja (sampai kemarin)
    return data.hariKerja ? data.hadirHariKerja / data.hariKerja : null;
  }
  if (kolom.tipe === 'jam') return keWaktuExcel(data[kolom.key]);
  return data[kolom.key] ?? '';
}

function buatSheetRekap(workbook, report, rows) {
  const sheet = workbook.addWorksheet('Rekap per Karyawan', CETAK_LANDSCAPE);
  KOLOM_REKAP.forEach((kolom, i) => {
    sheet.getColumn(i + 1).width = kolom.width;
  });

  const barisGrup = tulisKop(sheet, report, 'Report Absensi - Rekap per Karyawan', KOLOM_REKAP.length);
  tulisGrup(sheet, barisGrup, KOLOM_REKAP);
  const barisHeader = barisGrup + 1;
  tulisHeader(sheet, barisHeader, KOLOM_REKAP.map((k) => k.judul));

  // Isi data
  const barisAwal = barisHeader + 1;
  rows.forEach((data, i) => {
    const row = sheet.getRow(barisAwal + i);
    KOLOM_REKAP.forEach((kolom, j) => {
      const cell = row.getCell(j + 1);
      cell.value = nilaiRekap(data, kolom);
      cell.border = GARIS_TIPIS;
      if (kolom.tipe) cell.alignment = { horizontal: 'center' };
      if (kolom.tipe === 'persen') cell.numFmt = '0%';
      if (kolom.tipe === 'tanggal') cell.numFmt = 'dd/mm/yyyy';
      if (kolom.tipe === 'jam') cell.numFmt = FORMAT_JAM;
      if (kolom.tebal) cell.font = { bold: true };
      if (kolom.warna && data[kolom.key] > 0) {
        isiWarna(cell, WARNA.status[kolom.warna].bg, WARNA.status[kolom.warna].fg, true);
      }
    });
  });

  // Baris TOTAL (memakai rumus SUM agar ikut berubah jika data di Excel diedit)
  const barisAkhir = barisAwal + rows.length - 1;
  const barisTotal = barisAwal + rows.length;
  const total = sheet.getRow(barisTotal);
  const jumlahKolomKaryawan = KOLOM_REKAP.filter((kolom) => kolom.grup === 'Karyawan').length;
  sheet.mergeCells(barisTotal, 1, barisTotal, jumlahKolomKaryawan);
  total.getCell(1).value = `TOTAL (${rows.length} karyawan)`;
  KOLOM_REKAP.forEach((kolom, j) => {
    const cell = total.getCell(j + 1);
    const huruf = hurufKolom(j + 1);
    if (rows.length && (kolom.tipe === 'angka' || kolom.tipe === 'jam')) {
      cell.value = { formula: `SUM(${huruf}${barisAwal}:${huruf}${barisAkhir})` };
      if (kolom.tipe === 'jam') cell.numFmt = FORMAT_JAM;
    }
    if (rows.length && kolom.tipe === 'persen') {
      // % hadir total = jumlah hari kerja yang ada absennya / jumlah hari kerja
      const totalHari = rows.reduce((sum, item) => sum + item.hariKerja, 0);
      const totalHadir = rows.reduce((sum, item) => sum + (item.hadirHariKerja || 0), 0);
      cell.value = totalHari ? totalHadir / totalHari : null;
      cell.numFmt = '0%';
    }
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA.abuMuda } };
    cell.border = GARIS_TIPIS;
    cell.alignment = { horizontal: j < jumlahKolomKaryawan ? 'left' : 'center' };
  });

  // Header tetap terlihat saat di-scroll + filter di judul kolom
  sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: barisHeader }];
  sheet.autoFilter = { from: { row: barisHeader, column: 1 }, to: { row: barisHeader, column: KOLOM_REKAP.length } };
}

// ---------- Sheet 2: Detail Absensi ----------

// key dipakai untuk mencari nomor kolom, jadi urutan kolom bebas diubah
// tipe: jam (menit -> [h]:mm, dijumlah di baris TOTAL), tengah (rata tengah)
const KOLOM_DETAIL = [
  { key: 'tanggal', judul: 'Tanggal', width: 12, tipe: 'tengah' },
  { key: 'hari', judul: 'Hari', width: 9, tipe: 'tengah' },
  { key: 'nik', judul: 'NIK', width: 10, tipe: 'tengah' },
  { key: 'nama', judul: 'Nama', width: 22 },
  { key: 'departemen', judul: 'Departemen', width: 22 },
  { key: 'shift', judul: 'Shift', width: 28 },
  { key: 'jamMasuk', judul: 'Jam Masuk', width: 9, tipe: 'tengah' },
  { key: 'statusMasuk', judul: 'Status Masuk', width: 10, tipe: 'tengah' },
  { key: 'jamPulang', judul: 'Jam Pulang', width: 9, tipe: 'tengah' },
  { key: 'statusPulang', judul: 'Status Pulang', width: 10, tipe: 'tengah' },
  { key: 'keterangan', judul: 'Keterangan', width: 34 },
  { key: 'diKantor', judul: 'Di Kantor', width: 9, tipe: 'jam' },
  { key: 'dalamShift', judul: 'Dalam Shift', width: 9, tipe: 'jam' },
  { key: 'istirahat', judul: 'Istirahat', width: 9, tipe: 'jam' },
  { key: 'nonStop', judul: 'Non Stop', width: 9, tipe: 'jam' },
  { key: 'jamKerja', judul: 'Jam Kerja', width: 9, tipe: 'jam' },
  { key: 'overtime', judul: 'Overtime', width: 9, tipe: 'jam' },
  { key: 'lokasi', judul: 'Lokasi', width: 22 },
  { key: 'jarak', judul: 'Jarak (m)', width: 8, tipe: 'tengah' },
  { key: 'fotoMasuk', judul: 'Foto Masuk', width: 11 },
  { key: 'fotoPulang', judul: 'Foto Pulang', width: 11 },
];
// Nomor kolom berdasarkan key, contoh KOL.jamKerja -> 16
const KOL = Object.fromEntries(KOLOM_DETAIL.map((kolom, i) => [kolom.key, i + 1]));

function buatSheetDetail(workbook, report, rows) {
  const sheet = workbook.addWorksheet('Detail Absensi', CETAK_LANDSCAPE);
  KOLOM_DETAIL.forEach((kolom, i) => {
    sheet.getColumn(i + 1).width = kolom.width;
  });

  const barisHeader = tulisKop(sheet, report, 'Report Absensi - Detail Harian', KOLOM_DETAIL.length);
  tulisHeader(sheet, barisHeader, KOLOM_DETAIL.map((k) => k.judul));

  rows.forEach((data, i) => {
    const row = sheet.getRow(barisHeader + 1 + i);
    const cell = (key) => row.getCell(KOL[key]);
    const izin = data.jenis === 'izin'; // baris hari izin (tanpa absen)
    const keterangan = [];
    if (izin) keterangan.push(`${data.keterangan}${data.leaveReason ? `: ${data.leaveReason}` : ''}`);
    else if (data.checkOutOtomatis) keterangan.push('Lupa absen pulang (otomatis 24:00)');
    else if (!data.checkOut) keterangan.push('Belum absen pulang');
    if (data.overtimeMenit > 0) keterangan.push('Overtime');
    if (data.nonStopMenit > 0) keterangan.push('Non Stop');
    // Kolom jam dikosongkan untuk baris izin
    const jam = (menit) => (izin ? null : keWaktuExcel(menit));

    const nilai = {
      tanggal: keTanggalExcel(data.date),
      hari: HARI[parseDate(data.date).getDay()],
      nik: data.nik,
      nama: data.name,
      departemen: data.department,
      shift: data.shiftName ? `${data.shiftName} (${data.scheduleStart}-${data.scheduleEnd})` : '',
      jamMasuk: data.checkIn ? data.checkIn.slice(0, 5) : '',
      statusMasuk: izin ? 'Izin' : statusLabel(data.checkInStatus),
      jamPulang: data.checkOut ? data.checkOut.slice(0, 5) : '',
      statusPulang: data.checkOut ? statusLabel(data.checkOutStatus) : '-',
      keterangan: keterangan.join(', '),
      diKantor: jam(data.durasiMenit),
      dalamShift: jam(data.dalamShiftMenit),
      istirahat: jam(data.istirahatMenit),
      nonStop: jam(data.nonStopMenit),
      jamKerja: jam(data.kerjaMenit),
      overtime: jam(data.overtimeMenit),
      lokasi: data.lokasi,
      jarak: data.checkInDistance ?? '',
      fotoMasuk: data.checkInPhoto ? { text: 'Lihat foto', hyperlink: data.checkInPhoto } : '',
      fotoPulang: data.checkOutPhoto ? { text: 'Lihat foto', hyperlink: data.checkOutPhoto } : '',
    };

    KOLOM_DETAIL.forEach((kolom) => {
      const c = cell(kolom.key);
      c.value = nilai[kolom.key];
      c.border = GARIS_TIPIS;
      if (kolom.tipe) c.alignment = { horizontal: 'center' };
      if (kolom.tipe === 'jam') c.numFmt = FORMAT_JAM;
    });
    cell('tanggal').numFmt = 'dd/mm/yyyy';
    cell('jamKerja').font = { bold: true };

    // Warna status masuk & pulang
    if (WARNA.status[data.checkInStatus]) {
      isiWarna(cell('statusMasuk'), WARNA.status[data.checkInStatus].bg, WARNA.status[data.checkInStatus].fg, true);
    }
    if (WARNA.status[data.checkOutStatus]) {
      isiWarna(cell('statusPulang'), WARNA.status[data.checkOutStatus].bg, WARNA.status[data.checkOutStatus].fg, true);
    }
    // Baris izin ditandai hijau
    if (izin) {
      ['statusMasuk', 'keterangan'].forEach((key) =>
        isiWarna(cell(key), WARNA.status.izin.bg, WARNA.status.izin.fg, true)
      );
    }
    // Jam pulang otomatis 24:00 ditandai merah
    if (data.checkOutOtomatis) {
      isiWarna(cell('jamPulang'), WARNA.status.absent.bg, WARNA.status.absent.fg, true);
      cell('keterangan').font = { color: { argb: WARNA.status.absent.fg } };
    }
    if (data.nonStopMenit > 0) {
      isiWarna(cell('nonStop'), WARNA.status.izin.bg, WARNA.status.izin.fg, true);
    }
    if (data.overtimeMenit > 0) {
      isiWarna(cell('overtime'), WARNA.status.late.bg, WARNA.status.late.fg, true);
    }
    // Link foto berwarna biru
    ['fotoMasuk', 'fotoPulang'].forEach((key) => {
      if (cell(key).value) cell(key).font = { color: { argb: 'FF2563EB' }, underline: true };
    });
  });

  // Baris TOTAL jam
  if (rows.length) {
    const awal = barisHeader + 1;
    const akhir = barisHeader + rows.length;
    const total = sheet.getRow(akhir + 1);
    sheet.mergeCells(akhir + 1, 1, akhir + 1, KOL.keterangan);
    const jumlahIzin = rows.filter((item) => item.jenis === 'izin').length;
    total.getCell(1).value = `TOTAL (${rows.length - jumlahIzin} absen${jumlahIzin ? `, ${jumlahIzin} hari izin` : ''})`;
    KOLOM_DETAIL.forEach((kolom, i) => {
      const c = total.getCell(i + 1);
      if (kolom.tipe === 'jam') {
        const huruf = hurufKolom(i + 1);
        c.value = { formula: `SUM(${huruf}${awal}:${huruf}${akhir})` };
        c.numFmt = FORMAT_JAM;
        c.alignment = { horizontal: 'center' };
      }
      c.font = { bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA.abuMuda } };
      c.border = GARIS_TIPIS;
    });
  }

  sheet.views = [{ state: 'frozen', xSplit: 4, ySplit: barisHeader }];
  sheet.autoFilter = { from: { row: barisHeader, column: 1 }, to: { row: barisHeader, column: KOLOM_DETAIL.length } };
}

// ---------- Export ----------

/**
 * Buat & unduh file Excel report absensi.
 * report     : data dari GET /api/admin/reports
 * recapRows  : baris rekap (sesuai filter / urutan tabel)
 * detailRows : baris detail (sesuai filter / urutan tabel)
 */
export async function exportReportExcel({ report, recapRows, detailRows }) {
  // ExcelJS cukup besar, jadi baru dimuat saat tombol export ditekan
  const { default: ExcelJS } = await import('exceljs');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Aplikasi Absensi';
  workbook.created = new Date();

  buatSheetRekap(workbook, report, recapRows);
  buatSheetDetail(workbook, report, detailRows);

  const buffer = await workbook.xlsx.writeBuffer();
  unduhFile(buffer, `report-absensi_${report.start}_${report.end}.xlsx`);
}
