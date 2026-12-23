import { useEffect, useMemo, useRef, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, Row, Spinner, Tab, Tabs, Table } from 'react-bootstrap';
import { Download, FileBarChart, FileSpreadsheet, Info, Search } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { exportReportExcel } from '../utils/reportExcel';
import {
  HARI,
  JENIS_IZIN,
  STATUS,
  addDays,
  formatJam,
  formatMenit,
  formatTanggalSingkat,
  masaKerja,
  getToday,
  kurangiMenit,
  lewatTengahMalam,
  parseDate,
  statusLabel,
} from '../utils/format';

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

function StatusBadge({ value }) {
  if (!value) return <span className="text-secondary">-</span>;
  return <span className={`status ${STATUS[value].className}`}>{STATUS[value].label}</span>;
}

function SummaryCard({ label, value, className, color }) {
  return (
    <Card body className="h-100">
      <div className="text-secondary small">{label}</div>
      <div className={`fs-3 fw-bold ${className || ''}`} style={{ color }}>
        {value}
      </div>
    </Card>
  );
}

// Angka berwarna di tabel rekap (0 ditampilkan abu-abu)
function CountCell({ value, colDef }) {
  if (!value) return <span className="text-secondary">0</span>;
  return <span className={`status ${colDef.cellRendererParams?.className || 'status-none'}`}>{value}</span>;
}

// Penjelasan aturan status per shift + jam istirahat & overtime
function RuleInfo({ company, shifts }) {
  const jadwal = [
    ...shifts.map((shift) => ({ name: shift.name, start: shift.startTime, end: shift.endTime })),
    { name: 'Jam Kerja Default', start: company.workStart, end: company.workEnd },
  ];
  const e = company.earlyMinutes;
  return (
    <Alert variant="light" className="border d-flex gap-2 small mb-3">
      <Info size={18} className="flex-shrink-0 text-primary" />
      <div className="flex-grow-1">
        <Table size="sm" responsive className="mb-2 small align-middle">
          <thead>
            <tr>
              <th>Jadwal</th>
              <th>Jam</th>
              <th>
                Masuk <span className="status status-early">Early</span> /{' '}
                <span className="status status-late">Late</span>
              </th>
              <th>
                Pulang <span className="status status-early">Early</span> /{' '}
                <span className="status status-late">Late</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {jadwal.map((item) => (
              <tr key={item.name}>
                <td className="fw-semibold">{item.name}</td>
                <td>
                  {item.start} - {item.end}
                  {lewatTengahMalam(item.start, item.end) && <span className="text-secondary"> (besoknya)</span>}
                </td>
                <td>
                  sebelum {kurangiMenit(item.start, e)} / setelah {item.start}
                </td>
                <td>
                  sebelum {kurangiMenit(item.end, e)} / setelah {item.end}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <div className="text-secondary">
          Batas early {e} menit · Jam kerja dihitung di dalam jadwal shift (jam mulai − jam selesai, datang lebih awal
          tidak dihitung) dikurangi istirahat {company.breakMinutes} menit (istirahat yang disetujui{' '}
          <a href="#/non-stop">Non Stop</a> tidak dipotong) ·
          Overtime = jam pulang − jam selesai shift · Lupa absen pulang = jam pulang dianggap 24:00. Ubah di menu{' '}
          <a href="#/company">Company &amp; Jam Kerja</a>.
        </div>
      </div>
    </Alert>
  );
}

// Jam pulang; tandai "otomatis" jika diisi 24:00 karena lupa absen pulang
function JamPulangCell({ data }) {
  if (!data.checkOut) return <span className="text-secondary">-</span>;
  return (
    <span>
      {formatJam(data.checkOut)}
      {data.checkOutOtomatis && (
        <Badge bg="danger" className="ms-1 fw-normal" title="Lupa absen pulang, jam pulang dianggap 24:00">
          otomatis
        </Badge>
      )}
    </span>
  );
}

// Keterangan baris detail: izin / lupa absen pulang / overtime / non stop
function keteranganDetail(row) {
  if (row.jenis === 'izin') return `Izin (${JENIS_IZIN[row.leaveType] || row.leaveType})`;
  const hasil = [];
  if (row.checkOutOtomatis) hasil.push('Lupa absen pulang');
  else if (!row.checkOut) hasil.push('Belum absen pulang');
  if (row.overtimeMenit > 0) hasil.push('Overtime');
  if (row.nonStopMenit > 0) hasil.push('Non Stop');
  return hasil.join(', ');
}

// Menit lembur (0 ditampilkan "-")
function OvertimeCell({ value }) {
  if (!value) return <span className="text-secondary">-</span>;
  return <span className="status status-late">{formatMenit(value)}</span>;
}

// =====================================================================
// Halaman
// =====================================================================

// Pilihan rentang cepat
function rentangBulanIni() {
  const today = getToday();
  return { start: `${today.slice(0, 7)}-01`, end: today };
}
function rentangBulanLalu() {
  const akhir = addDays(`${getToday().slice(0, 7)}-01`, -1); // hari terakhir bulan lalu
  return { start: `${akhir.slice(0, 7)}-01`, end: akhir };
}
function rentang7Hari() {
  const today = getToday();
  return { start: addDays(today, -6), end: today };
}

export default function ReportPage({ user, page, onLogout }) {
  const recapRef = useRef(null);
  const detailRef = useRef(null);

  const [filter, setFilter] = useState({ ...rentangBulanIni(), userId: '' });
  const [employees, setEmployees] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('rekap');
  const [detailUserId, setDetailUserId] = useState('');
  const [exporting, setExporting] = useState(false);

  // Daftar karyawan untuk pilihan filter
  useEffect(() => {
    api
      .get('/admin/employees')
      .then((res) => setEmployees(res.data.data.filter((item) => item.role === 'employee')))
      .catch(() => {});
  }, []);

  async function tampilkan(params = filter) {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/reports', {
        params: { start: params.start, end: params.end, userId: params.userId || undefined },
      });
      setReport(res.data.data);
      setDetailUserId('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  // Tampilkan report bulan ini saat halaman dibuka
  useEffect(() => {
    tampilkan();
  }, []);

  function pilihRentang(rentang) {
    const baru = { ...filter, ...rentang };
    setFilter(baru);
    tampilkan(baru);
  }

  // Total untuk kartu ringkasan
  const total = useMemo(() => {
    if (!report) return null;
    const jumlah = (field) => report.recap.reduce((sum, item) => sum + item[field], 0);
    return {
      hadir: jumlah('hadir'),
      tidakHadir: jumlah('tidakHadir'),
      izin: jumlah('izin'),
      masukLate: jumlah('masukLate'),
      pulangEarly: jumlah('pulangEarly'),
      overtime: jumlah('totalOvertimeMenit'),
    };
  }, [report]);

  // Baris detail (bisa difilter dari tombol "Detail" di rekap)
  // Baris detail = data absen + hari izin yang disetujui (tanpa absen), terbaru di atas
  const detailRows = useMemo(() => {
    if (!report) return [];
    return [...report.rows, ...(report.leaveRows || [])]
      .filter((row) => !detailUserId || row.userId === Number(detailUserId))
      .map((row) => ({
        ...row,
        nik: row.User?.nik,
        name: row.User?.name,
        department: row.User?.department,
        lokasi: row.checkInLocation?.name || '',
        keterangan: keteranganDetail(row),
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  }, [report, detailUserId]);

  const angka = (field, headerName, className) => ({
    field,
    headerName,
    cellRenderer: CountCell,
    cellRendererParams: { className },
    filter: 'agNumberColumnFilter',
    minWidth: 95,
    flex: 0.8,
  });

  const recapColumns = useMemo(
    () => [
      {
        headerName: 'Karyawan',
        children: [
          { field: 'nik', headerName: 'NIK', minWidth: 90, flex: 0.8 },
          { field: 'name', headerName: 'Nama', minWidth: 170, cellClass: 'fw-semibold' },
          { field: 'department', headerName: 'Departemen', minWidth: 160 },
          {
            field: 'joinDate',
            headerName: 'Tgl Bergabung',
            minWidth: 150,
            filter: 'agDateColumnFilter',
            filterValueGetter: ({ data }) => parseDate(data.joinDate),
            tooltipValueGetter: ({ data }) => (data.leaveDate ? `Keluar ${formatTanggalSingkat(data.leaveDate)}` : null),
            cellRenderer: ({ data }) => (
              <span>
                {formatTanggalSingkat(data.joinDate)}
                {data.leaveDate && (
                  <Badge bg="secondary" className="ms-1 fw-normal">
                    keluar {formatTanggalSingkat(data.leaveDate)}
                  </Badge>
                )}
              </span>
            ),
          },
          {
            colId: 'masaKerja',
            headerName: 'Masa Kerja',
            headerTooltip: 'Dari tanggal bergabung sampai tanggal keluar / hari ini',
            minWidth: 120,
            valueGetter: ({ data }) => masaKerja(data.joinDate, data.leaveDate || getToday()),
            comparator: (a, b, nodeA, nodeB) => (nodeB.data.joinDate || '').localeCompare(nodeA.data.joinDate || ''),
          },
          {
            field: 'shiftName',
            headerName: 'Shift',
            minWidth: 200,
            tooltipValueGetter: ({ data }) => `${data.shiftStart} - ${data.shiftEnd}`,
            cellRenderer: ({ data }) => (
              <span>
                {data.shiftName}{' '}
                <span className="text-secondary small">
                  {data.shiftStart}-{data.shiftEnd}
                </span>
              </span>
            ),
          },
        ],
      },
      {
        headerName: 'Kehadiran',
        children: [
          { field: 'hariKerja', headerName: 'Hari Kerja', filter: 'agNumberColumnFilter', minWidth: 105, flex: 0.8 },
          { field: 'hadir', headerName: 'Hadir', filter: 'agNumberColumnFilter', minWidth: 90, flex: 0.8 },
          angka('izin', 'Izin', 'status-approved'),
          angka('tidakHadir', 'Tidak Hadir', 'status-absent'),
          {
            headerName: '% Hadir',
            colId: 'persen',
            minWidth: 95,
            flex: 0.8,
            headerTooltip: 'Hari kerja yang ada absennya dibagi hari kerja (sampai kemarin)',
            valueGetter: ({ data }) => data.persenHadir,
            valueFormatter: ({ value }) => (value == null ? '-' : `${value}%`),
            filter: 'agNumberColumnFilter',
          },
        ],
      },
      {
        headerName: 'Absen Masuk',
        children: [
          angka('masukEarly', 'Early', 'status-early'),
          angka('masukOnTime', 'On Time', 'status-on_time'),
          angka('masukLate', 'Late', 'status-late'),
        ],
      },
      {
        headerName: 'Absen Pulang',
        children: [
          angka('pulangEarly', 'Early', 'status-early'),
          angka('pulangOnTime', 'On Time', 'status-on_time'),
          angka('pulangLate', 'Late', 'status-late'),
          {
            ...angka('tidakAbsenPulang', 'Lupa Absen', 'status-absent'),
            headerTooltip: 'Tidak absen pulang, jam pulang otomatis 24:00',
          },
        ],
      },
      {
        headerName: 'Jam Kerja',
        children: [
          {
            field: 'totalDurasiMenit',
            headerName: 'Di Kantor',
            headerTooltip: 'Jam pulang - jam masuk (waktu nyata di kantor)',
            valueFormatter: ({ value }) => formatMenit(value),
            cellClass: 'text-secondary',
            filter: 'agNumberColumnFilter',
            minWidth: 115,
          },
          {
            field: 'totalDalamShiftMenit',
            headerName: 'Dalam Shift',
            headerTooltip: 'Bagian waktu absen yang berada di jadwal shift (jam mulai - jam selesai)',
            valueFormatter: ({ value }) => formatMenit(value),
            filter: 'agNumberColumnFilter',
            minWidth: 115,
          },
          {
            field: 'totalIstirahatMenit',
            headerName: 'Istirahat',
            valueFormatter: ({ value }) => (value ? `− ${formatMenit(value)}` : '-'),
            cellClass: 'text-secondary',
            filter: 'agNumberColumnFilter',
            minWidth: 115,
          },
          {
            field: 'totalNonStopMenit',
            headerName: 'Non Stop',
            headerTooltip: 'Jam istirahat yang dipakai bekerja (pengajuan Non Stop yang disetujui), tidak dipotong',
            valueFormatter: ({ value }) => (value ? `+ ${formatMenit(value)}` : '-'),
            cellClass: 'text-success',
            filter: 'agNumberColumnFilter',
            minWidth: 110,
          },
          {
            field: 'totalMenitKerja',
            headerName: 'Total Jam Kerja',
            headerTooltip: 'Jam dalam shift dikurangi istirahat (istirahat Non Stop tidak dipotong)',
            valueFormatter: ({ value }) => formatMenit(value),
            cellClass: 'fw-semibold',
            filter: 'agNumberColumnFilter',
            minWidth: 130,
          },
          {
            field: 'totalOvertimeMenit',
            headerName: 'Overtime',
            headerTooltip: 'Jumlah jam pulang lewat jam selesai shift',
            cellRenderer: OvertimeCell,
            filter: 'agNumberColumnFilter',
            minWidth: 115,
          },
          {
            field: 'hariOvertime',
            headerName: 'Hari OT',
            headerTooltip: 'Jumlah hari dengan overtime',
            filter: 'agNumberColumnFilter',
            minWidth: 90,
            flex: 0.7,
          },
        ],
      },
      {
        headerName: '',
        colId: 'aksi',
        pinned: 'right', // selalu terlihat di kanan
        sortable: false,
        filter: false,
        minWidth: 90,
        flex: 0.7,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            <Button
              size="sm"
              variant="outline-primary"
              onClick={() => {
                setDetailUserId(String(data.userId));
                setTab('detail');
              }}
            >
              Detail
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  const detailColumns = useMemo(
    () => [
      {
        field: 'date',
        headerName: 'Tanggal',
        minWidth: 150,
        valueFormatter: ({ value }) => `${HARI[parseDate(value).getDay()].slice(0, 3)}, ${formatTanggalSingkat(value)}`,
        filter: 'agTextColumnFilter',
      },
      { field: 'nik', headerName: 'NIK', minWidth: 90, flex: 0.7 },
      { field: 'name', headerName: 'Nama', minWidth: 160 },
      { field: 'department', headerName: 'Departemen', minWidth: 150 },
      {
        field: 'shiftName',
        headerName: 'Shift',
        minWidth: 200,
        cellRenderer: ({ data }) =>
          data.shiftName ? (
            <span>
              {data.shiftName}{' '}
              <span className="text-secondary small">
                {data.scheduleStart}-{data.scheduleEnd}
              </span>
            </span>
          ) : (
            <span className="text-secondary">-</span>
          ),
      },
      {
        field: 'keterangan',
        headerName: 'Keterangan',
        minWidth: 170,
        tooltipValueGetter: ({ data }) => data.leaveReason,
        cellRenderer: ({ data, value }) =>
          data.jenis === 'izin' ? (
            <span className="status status-approved">{value}</span>
          ) : (
            <span className={value ? 'small' : 'text-secondary'}>{value || '-'}</span>
          ),
      },
      { field: 'checkIn', headerName: 'Masuk', valueFormatter: ({ value }) => formatJam(value), minWidth: 90, flex: 0.7 },
      {
        field: 'checkInStatus',
        headerName: 'Status Masuk',
        cellRenderer: StatusBadge,
        valueFormatter: ({ value }) => statusLabel(value),
        filterValueGetter: ({ data }) => statusLabel(data.checkInStatus),
        minWidth: 120,
      },
      {
        field: 'checkOut',
        headerName: 'Pulang',
        cellRenderer: JamPulangCell,
        valueFormatter: ({ value, data }) => `${formatJam(value)}${data.checkOutOtomatis ? ' (otomatis)' : ''}`,
        minWidth: 125,
      },
      {
        field: 'checkOutStatus',
        headerName: 'Status Pulang',
        cellRenderer: StatusBadge,
        valueFormatter: ({ value }) => statusLabel(value),
        filterValueGetter: ({ data }) => statusLabel(data.checkOutStatus),
        minWidth: 120,
      },
      {
        field: 'durasiMenit',
        headerName: 'Di Kantor',
        headerTooltip: 'Jam pulang - jam masuk',
        valueFormatter: ({ value }) => formatMenit(value),
        cellClass: 'text-secondary',
        filter: 'agNumberColumnFilter',
        minWidth: 100,
      },
      {
        field: 'dalamShiftMenit',
        headerName: 'Dalam Shift',
        headerTooltip: 'Bagian waktu absen yang berada di jadwal shift',
        valueFormatter: ({ value }) => formatMenit(value),
        filter: 'agNumberColumnFilter',
        minWidth: 105,
      },
      {
        field: 'istirahatMenit',
        headerName: 'Istirahat',
        valueFormatter: ({ value }) => (value ? `− ${formatMenit(value)}` : '-'),
        cellClass: 'text-secondary',
        filter: 'agNumberColumnFilter',
        minWidth: 105,
      },
      {
        field: 'nonStopMenit',
        headerName: 'Non Stop',
        headerTooltip: 'Jam istirahat yang dipakai bekerja (disetujui admin)',
        valueFormatter: ({ value }) => (value ? `+ ${formatMenit(value)}` : '-'),
        cellClass: 'text-success',
        filter: 'agNumberColumnFilter',
        minWidth: 105,
      },
      {
        field: 'kerjaMenit',
        headerName: 'Jam Kerja',
        headerTooltip: 'Jam dalam shift dikurangi istirahat',
        valueFormatter: ({ value }) => formatMenit(value),
        cellClass: 'fw-semibold',
        filter: 'agNumberColumnFilter',
        minWidth: 110,
      },
      {
        field: 'overtimeMenit',
        headerName: 'Overtime',
        cellRenderer: OvertimeCell,
        valueFormatter: ({ value }) => formatMenit(value),
        filter: 'agNumberColumnFilter',
        minWidth: 110,
      },
      { field: 'lokasi', headerName: 'Lokasi', minWidth: 160 },
      {
        field: 'checkInDistance',
        headerName: 'Jarak',
        valueFormatter: ({ value }) => (value == null ? '-' : `${value} m`),
        filter: 'agNumberColumnFilter',
        minWidth: 90,
        flex: 0.7,
      },
      {
        headerName: 'Foto',
        colId: 'foto',
        sortable: false,
        filter: false,
        minWidth: 130,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            {data.checkInPhoto && (
              <a href={data.checkInPhoto} target="_blank" rel="noreferrer">
                Masuk
              </a>
            )}
            {data.checkOutPhoto && (
              <a href={data.checkOutPhoto} target="_blank" rel="noreferrer">
                Pulang
              </a>
            )}
            {!data.checkInPhoto && !data.checkOutPhoto && <span className="text-secondary">-</span>}
          </div>
        ),
      },
    ],
    []
  );

  // Ambil baris tabel sesuai filter & urutan yang sedang dipakai di tabel
  function barisTampil(gridRef, cadangan) {
    const gridApi = gridRef.current?.api;
    if (!gridApi) return cadangan;
    const rows = [];
    gridApi.forEachNodeAfterFilterAndSort((node) => rows.push(node.data));
    return rows;
  }

  // Export Excel: sheet Rekap + sheet Detail dalam satu file
  async function exportExcel() {
    setExporting(true);
    setError('');
    try {
      await exportReportExcel({
        report,
        recapRows: barisTampil(recapRef, report.recap),
        detailRows: barisTampil(detailRef, detailRows),
      });
    } catch (err) {
      setError(`Gagal membuat file Excel: ${err.message}`);
    } finally {
      setExporting(false);
    }
  }

  // Export tabel yang sedang dibuka (kolom tombol & foto tidak ikut)
  function exportCsv() {
    const gridApi = (tab === 'rekap' ? recapRef : detailRef).current?.api;
    if (!gridApi) return;
    const columnKeys = gridApi
      .getColumns()
      .map((column) => column.getColId())
      .filter((colId) => !['aksi', 'foto'].includes(colId));
    gridApi.exportDataAsCsv({
      fileName: `report-absensi-${report.start}_${report.end}-${tab}.csv`,
      columnKeys,
    });
  }

  const namaDetail = employees.find((item) => item.id === Number(detailUserId))?.name;

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Report Absensi"
      subtitle="Rekap status absen, jam kerja & overtime per karyawan."
      actions={
        <>
          <Button variant="success" onClick={exportExcel} disabled={!report || exporting}>
            {exporting ? <Spinner animation="border" size="sm" /> : <FileSpreadsheet size={16} />} Export Excel
          </Button>
          <Button variant="outline-primary" onClick={exportCsv} disabled={!report}>
            <Download size={16} /> Export CSV
          </Button>
        </>
      }
    >
      {/* Filter */}
      <Card body className="mb-3">
        <Row className="g-2 align-items-end">
          <Col sm={6} lg={2}>
            <Form.Label>Dari Tanggal</Form.Label>
            <Form.Control
              type="date"
              value={filter.start}
              max={filter.end}
              onChange={(e) => setFilter({ ...filter, start: e.target.value })}
            />
          </Col>
          <Col sm={6} lg={2}>
            <Form.Label>Sampai Tanggal</Form.Label>
            <Form.Control
              type="date"
              value={filter.end}
              min={filter.start}
              onChange={(e) => setFilter({ ...filter, end: e.target.value })}
            />
          </Col>
          <Col sm={6} lg={3}>
            <Form.Label>Karyawan</Form.Label>
            <Form.Select value={filter.userId} onChange={(e) => setFilter({ ...filter, userId: e.target.value })}>
              <option value="">Semua karyawan</option>
              {employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.nik})
                </option>
              ))}
            </Form.Select>
          </Col>
          <Col sm={6} lg={2}>
            <Button className="w-100" onClick={() => tampilkan()} disabled={loading}>
              <Search size={16} /> Tampilkan
            </Button>
          </Col>
          <Col lg={3} className="text-lg-end">
            <ButtonGroup size="sm">
              <Button variant="outline-secondary" onClick={() => pilihRentang(rentang7Hari())}>
                7 Hari
              </Button>
              <Button variant="outline-secondary" onClick={() => pilihRentang(rentangBulanIni())}>
                Bulan Ini
              </Button>
              <Button variant="outline-secondary" onClick={() => pilihRentang(rentangBulanLalu())}>
                Bulan Lalu
              </Button>
            </ButtonGroup>
          </Col>
        </Row>
      </Card>

      {error && <Alert variant="danger">{error}</Alert>}

      {!report ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
        </div>
      ) : (
        <>
          <RuleInfo company={report.company} shifts={report.shifts} />

          <Row className="g-3 mb-3">
            <Col xs={6} lg>
              <SummaryCard label="Hari Kerja" value={report.hariKerja} />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Total Hadir" value={total.hadir} className="text-primary" />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Masuk Late" value={total.masukLate} color="#b45309" />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Pulang Early" value={total.pulangEarly} color="#6a2be0" />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Total Overtime" value={formatMenit(total.overtime)} color="#b45309" />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Izin" value={total.izin} color="#16a34a" />
            </Col>
            <Col xs={6} lg>
              <SummaryCard label="Tidak Hadir" value={total.tidakHadir} className="text-danger" />
            </Col>
          </Row>

          <Card body>
            <div className="card-header-flex">
              <h2 className="card-title-flex">
                <span className="icon-box">
                  <FileBarChart size={18} />
                </span>
                {formatTanggalSingkat(report.start)} - {formatTanggalSingkat(report.end)}
              </h2>
              {loading && <Spinner animation="border" size="sm" variant="primary" />}
            </div>

            <Tabs activeKey={tab} onSelect={(key) => setTab(key)} className="mb-3">
              <Tab eventKey="rekap" title={`Rekap per Karyawan (${report.recap.length})`}>
                <AgGridReact ref={recapRef} {...gridProps} rowData={report.recap} columnDefs={recapColumns} />
                <div className="small text-secondary mt-2">
                  Tidak hadir dihitung dari hari kerja sampai kemarin (tidak termasuk hari libur, hari di luar hari
                  kerja, dan izin yang sudah disetujui). Izin yang disetujui dihitung sampai akhir periode (termasuk
                  hari ini) dan tampil sebagai baris di tab Detail. Total jam kerja sudah dipotong jam istirahat.
                </div>
              </Tab>

              <Tab eventKey="detail" title={`Detail Absensi (${detailRows.length})`}>
                {detailUserId && (
                  <Alert variant="info" className="py-2 d-flex justify-content-between align-items-center">
                    <span>
                      Menampilkan detail: <strong>{namaDetail}</strong>
                    </span>
                    <Button size="sm" variant="outline-primary" onClick={() => setDetailUserId('')}>
                      Tampilkan semua
                    </Button>
                  </Alert>
                )}
                <AgGridReact ref={detailRef} {...gridProps} rowData={detailRows} columnDefs={detailColumns} />
              </Tab>
            </Tabs>
          </Card>
        </>
      )}
    </Layout>
  );
}
