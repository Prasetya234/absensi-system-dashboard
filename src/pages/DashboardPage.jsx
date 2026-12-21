import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'react-apexcharts';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Button, ButtonGroup, Card, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import {
  BarChart3,
  Building2,
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  MapPin,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { colors } from '../theme';
import {
  BULAN_SINGKAT,
  HARI_SINGKAT,
  STATUS,
  JENIS_IZIN,
  addDays,
  formatJam,
  formatMenit,
  formatTanggal,
  formatTanggalSingkat,
  getInisial,
  getLastWorkday,
  getSalam,
  getToday,
  hitungDurasi,
  kurangiMenit,
  parseDate,
  persenPerubahan,
  statusLabel,
} from '../utils/format';

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

// Kartu angka ringkas. inverse = kenaikan dianggap buruk (misal: late)
function StatCard({ icon: Icon, title, value, suffix, footer, change, inverse }) {
  const naik = change > 0;
  const bagus = inverse ? change <= 0 : change >= 0;
  return (
    <Card body className="h-100">
      <div className="d-flex align-items-center gap-2 fw-medium">
        <span className="icon-box">
          <Icon size={18} />
        </span>
        {title}
      </div>
      <div className="stat-value">
        {value}
        {suffix && <span className="stat-suffix">{suffix}</span>}
      </div>
      <div className="stat-foot">
        <span className="text-truncate">{footer}</span>
        {change !== undefined && (
          <span className={`trend ${bagus ? 'up' : 'down'}`}>
            {naik ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
            {naik ? '+' : ''}
            {change}%
          </span>
        )}
      </div>
    </Card>
  );
}

function ScheduleCard({ summary }) {
  const { company, locations } = summary;
  const batasEarly = kurangiMenit(company.workStart, company.earlyMinutes);
  return (
    <Card body>
      <div className="fw-semibold small mb-2">Jadwal Kerja</div>
      <div className="d-flex gap-3 align-items-center mb-3">
        <span className="icon-box soft" style={{ width: 46, height: 46 }}>
          <Building2 size={22} />
        </span>
        <div>
          <div className="fw-bold fs-6">{company.name}</div>
          <div className="text-secondary">
            {formatTanggalSingkat(summary.date)}, {company.workStart} - {company.workEnd}
          </div>
        </div>
      </div>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        {summary.isHoliday ? (
          <span className="status status-late">Libur: {summary.holidayName}</span>
        ) : summary.isWorkday ? (
          <span className="status status-on_time">Hari Kerja</span>
        ) : (
          <span className="status status-none">Bukan Hari Kerja</span>
        )}
        <span className="small text-secondary d-inline-flex align-items-center gap-1">
          <MapPin size={14} /> {locations.length} lokasi absen
        </span>
      </div>
      <div className="small text-secondary mb-3">
        Masuk: <span className="status status-early">Early</span> &lt; {batasEarly} ·{' '}
        <span className="status status-late">Late</span> &gt; {company.workStart}
      </div>
      <Button href="#/report" className="w-100">
        Lihat Report Absensi
      </Button>
    </Card>
  );
}

function LegendItem({ color, label, value }) {
  return (
    <div className="small">
      <span className="legend-bar" style={{ background: color }} />
      <div className="text-secondary">{label}</div>
      <strong className="fs-6">{value}</strong>
    </div>
  );
}

// Ringkasan kehadiran + grafik ApexCharts per bulan
function AttendanceSummary({ summary, chart, year, onChangeYear }) {
  const total = summary.totalKaryawan || 1;
  const { hadir, early, onTime, late, belumHadir, sudahPulang } = summary.today;
  const persen = (angka) => `${Math.round((angka / total) * 100)}%`;
  const tahunIni = new Date().getFullYear();

  const series = [
    { name: 'Early', data: chart?.months.map((m) => m.early) || [] },
    { name: 'On Time', data: chart?.months.map((m) => m.onTime) || [] },
    { name: 'Late', data: chart?.months.map((m) => m.late) || [] },
    { name: 'Tidak Hadir', data: chart?.months.map((m) => m.tidakHadir) || [] },
  ];

  const options = {
    chart: { type: 'line', toolbar: { show: false }, zoom: { enabled: false }, fontFamily: 'inherit' },
    colors: [colors.accent, colors.primary, colors.yellow, colors.danger],
    stroke: { curve: 'smooth', width: 2.5 },
    markers: { size: 0, hover: { size: 5 } },
    dataLabels: { enabled: false },
    legend: { show: false },
    grid: { borderColor: colors.border, strokeDashArray: 4 },
    xaxis: {
      categories: BULAN_SINGKAT,
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { colors: colors.gray } },
    },
    yaxis: { labels: { style: { colors: colors.gray }, formatter: (val) => (val == null ? '' : Math.round(val)) } },
    tooltip: { shared: true, intersect: false, y: { formatter: (val) => (val == null ? '-' : `${val} absen`) } },
  };

  return (
    <Card body>
      <div className="card-header-flex">
        <h2 className="card-title-flex">
          <span className="icon-box">
            <BarChart3 size={18} />
          </span>
          Ringkasan Kehadiran
        </h2>
        <ButtonGroup size="sm">
          <Button variant="outline-secondary" onClick={() => onChangeYear(year - 1)}>
            <ChevronLeft size={16} />
          </Button>
          <Button variant="outline-secondary" disabled className="text-dark fw-bold">
            {year}
          </Button>
          <Button variant="outline-secondary" onClick={() => onChangeYear(year + 1)} disabled={year >= tahunIni}>
            <ChevronRight size={16} />
          </Button>
        </ButtonGroup>
      </div>

      <Row className="g-3 align-items-start">
        <Col sm="auto">
          <div className="summary-big">
            {persen(hadir)}
            <span className="status status-on_time">{hadir} hadir</span>
          </div>
          <div className="text-secondary">Tingkat Kehadiran</div>
        </Col>
        <Col sm="auto">
          <div className="summary-big">
            {hadir}
            <span className="fs-6 text-secondary fw-medium">/{summary.totalKaryawan}</span>
            <span className="status status-none">{sudahPulang} pulang</span>
          </div>
          <div className="text-secondary">Kehadiran {formatTanggalSingkat(summary.date)}</div>
        </Col>
        <Col className="d-flex gap-4 justify-content-lg-end flex-wrap">
          <LegendItem color={colors.accent} label="Early" value={persen(early)} />
          <LegendItem color={colors.primary} label="On Time" value={persen(onTime)} />
          <LegendItem color={colors.yellow} label="Late" value={persen(late)} />
          <LegendItem color={colors.danger} label="Tidak Hadir" value={persen(belumHadir)} />
        </Col>
      </Row>

      <div style={{ minHeight: 290 }} className="mt-2">
        {chart ? (
          <Chart type="line" height={290} series={series} options={options} />
        ) : (
          <div className="d-flex justify-content-center align-items-center" style={{ height: 290 }}>
            <Spinner animation="border" variant="primary" />
          </div>
        )}
      </div>
    </Card>
  );
}

// Kalender mingguan + hari libur mendatang
function WorkCalendar({ date, holidays, onSelectDate }) {
  const terpilih = parseDate(date);
  const senin = addDays(date, -((terpilih.getDay() + 6) % 7));
  const minggu = Array.from({ length: 7 }, (_, i) => addDays(senin, i));
  const today = getToday();
  const liburMendatang = holidays.filter((item) => item.date >= date).slice(0, 3);

  return (
    <Card body>
      <div className="card-header-flex">
        <h2 className="card-title-flex">
          <span className="icon-box">
            <CalendarDays size={18} />
          </span>
          Kalender Kerja
        </h2>
        <ButtonGroup size="sm">
          <Button variant="outline-secondary" onClick={() => onSelectDate(addDays(date, -7))}>
            <ChevronLeft size={16} />
          </Button>
          <Button
            variant="outline-secondary"
            onClick={() => onSelectDate(addDays(date, 7))}
            disabled={addDays(date, 7) > today}
          >
            <ChevronRight size={16} />
          </Button>
        </ButtonGroup>
      </div>

      <div className="week-strip">
        {minggu.map((tanggal) => {
          const d = parseDate(tanggal);
          const libur = holidays.some((item) => item.date === tanggal);
          return (
            <button
              key={tanggal}
              className={`week-day ${tanggal === date ? 'active' : ''} ${libur ? 'off' : ''}`}
              onClick={() => onSelectDate(tanggal)}
              disabled={tanggal > today}
              title={libur ? 'Hari libur' : ''}
            >
              <span className="week-num">{d.getDate()}</span>
              <span className="week-name">{HARI_SINGKAT[d.getDay()]}</span>
            </button>
          );
        })}
      </div>

      <div className="fw-semibold small mt-3">Hari Libur Mendatang</div>
      {liburMendatang.length === 0 ? (
        <div className="small text-secondary mt-2">Tidak ada hari libur dalam waktu dekat</div>
      ) : (
        liburMendatang.map((item) => (
          <a key={item.id} href="#/libur" className="event-item text-decoration-none text-reset">
            <span className="icon-box red">
              <CalendarOff size={18} />
            </span>
            <div className="flex-grow-1">
              <div className="fw-semibold">{item.name}</div>
              <div className="small text-secondary">{formatTanggal(item.date)}</div>
            </div>
            <ChevronRight size={16} color={colors.gray} />
          </a>
        ))
      )}
    </Card>
  );
}

// Badge status di dalam tabel
function StatusCell({ value, data }) {
  if (value) return <span className={`status ${STATUS[value].className}`}>{STATUS[value].label}</span>;
  if (data?.noAttendance) return <span className={`status ${data.absentClass}`}>{data.absentLabel}</span>;
  return <span className="text-secondary">-</span>;
}

// =====================================================================
// Halaman
// =====================================================================

const FILTER_STATUS = [
  { key: 'semua', label: 'Semua' },
  { key: 'early', label: 'Early' },
  { key: 'on_time', label: 'On Time' },
  { key: 'late', label: 'Late' },
  { key: 'absent', label: 'Tidak Hadir' },
];

export default function DashboardPage({ user, page, onLogout }) {
  const today = getToday();
  const gridRef = useRef(null);

  const [date, setDate] = useState(getLastWorkday());
  const [year, setYear] = useState(Number(getLastWorkday().slice(0, 4)));
  const [summary, setSummary] = useState(null);
  const [chart, setChart] = useState(null);
  const [rows, setRows] = useState([]);
  const [loadingTable, setLoadingTable] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [photo, setPhoto] = useState(null);

  // Ringkasan + tabel: dimuat ulang saat tanggal berubah
  useEffect(() => {
    setLoadingTable(true);
    setError('');
    Promise.all([api.get('/admin/dashboard', { params: { date } }), api.get('/admin/attendances', { params: { date } })])
      .then(([resSummary, resList]) => {
        setSummary(resSummary.data.data);
        setRows(resList.data.data);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoadingTable(false));
  }, [date, reloadKey]);

  // Grafik: dimuat ulang saat tahun berubah
  useEffect(() => {
    setChart(null);
    api
      .get('/admin/dashboard/chart', { params: { year } })
      .then((res) => setChart(res.data.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, [year, reloadKey]);

  function gantiTanggal(tanggalBaru) {
    if (!tanggalBaru || tanggalBaru > today) return;
    setDate(tanggalBaru);
    setYear(Number(tanggalBaru.slice(0, 4)));
  }

  const perubahan = useMemo(() => {
    if (!summary) return {};
    return {
      hadir: persenPerubahan(summary.today.hadir, summary.lastWeek.hadir),
      late: persenPerubahan(summary.today.late, summary.lastWeek.late),
    };
  }, [summary]);

  // Data tabel: satu baris per karyawan
  const tableRows = useMemo(() => {
    if (!summary) return [];
    const absentLabel = summary.isHoliday ? 'Libur' : date >= today ? 'Belum Hadir' : 'Tidak Hadir';
    return rows
      .map((row) => {
        const a = row.attendance;
        return {
          ...row,
          ...(a || {}),
          id: row.id,
          noAttendance: !a,
          // Tidak absen karena izin yang disetujui
          absentLabel: row.leave ? `Izin (${JENIS_IZIN[row.leave.type]})` : absentLabel,
          absentClass: row.leave
            ? 'status-approved'
            : summary.isHoliday || date >= today
              ? 'status-none'
              : 'status-absent',
          locationName: a?.checkInLocation?.name || '',
          durasi: a ? hitungDurasi(a.checkIn, a.checkOut) : 0,
        };
      })
      .filter((row) => {
        if (statusFilter === 'semua') return true;
        if (statusFilter === 'absent') return row.noAttendance;
        return row.checkInStatus === statusFilter;
      });
  }, [rows, summary, statusFilter, date, today]);

  const columnDefs = useMemo(
    () => [
      {
        headerName: 'Karyawan',
        field: 'name',
        minWidth: 220,
        flex: 1.6,
        cellRenderer: ({ data }) => (
          <div className="grid-person">
            {data.checkInPhoto ? (
              <img
                src={data.checkInPhoto}
                alt={data.name}
                className="avatar photo"
                onClick={() => setPhoto({ name: data.name, masuk: data.checkInPhoto, pulang: data.checkOutPhoto })}
              />
            ) : (
              <div className="avatar">{getInisial(data.name)}</div>
            )}
            <div>
              <div className="fw-semibold">{data.name}</div>
              <div className="small text-secondary">NIK {data.nik}</div>
            </div>
          </div>
        ),
        getQuickFilterText: ({ data }) => `${data.name} ${data.nik}`,
      },
      { headerName: 'Departemen', field: 'department', minWidth: 160 },
      { headerName: 'Masuk', field: 'checkIn', valueFormatter: ({ value }) => formatJam(value), maxWidth: 110 },
      {
        headerName: 'Status Masuk',
        field: 'checkInStatus',
        cellRenderer: StatusCell,
        valueFormatter: ({ value, data }) => (value ? statusLabel(value) : data.absentLabel),
        filterValueGetter: ({ data }) => (data.checkInStatus ? statusLabel(data.checkInStatus) : data.absentLabel),
      },
      { headerName: 'Pulang', field: 'checkOut', valueFormatter: ({ value }) => formatJam(value), maxWidth: 110 },
      {
        headerName: 'Status Pulang',
        field: 'checkOutStatus',
        cellRenderer: ({ value }) => <StatusCell value={value} />,
        valueFormatter: ({ value }) => statusLabel(value),
        filterValueGetter: ({ data }) => statusLabel(data.checkOutStatus),
      },
      { headerName: 'Durasi', field: 'durasi', valueFormatter: ({ value }) => formatMenit(value), maxWidth: 120 },
      { headerName: 'Lokasi', field: 'locationName', minWidth: 170 },
    ],
    []
  );

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title={`${getSalam()}, ${user.name.split(' ')[0]}`}
      subtitle={`Ringkasan kehadiran karyawan ${user.Company?.name}.`}
      actions={
        <>
          <div className="date-nav">
            <button className="icon-plain" onClick={() => gantiTanggal(addDays(date, -1))}>
              <ChevronLeft size={16} />
            </button>
            <CalendarDays size={16} color={colors.gray} />
            <input type="date" value={date} max={today} onChange={(e) => gantiTanggal(e.target.value)} />
            <button className="icon-plain" onClick={() => gantiTanggal(addDays(date, 1))} disabled={date >= today}>
              <ChevronRight size={16} />
            </button>
          </div>
          <Button variant="light" className="border" title="Muat ulang" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={16} />
          </Button>
        </>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}

      {!summary ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
        </div>
      ) : (
        <>
          <Row className="g-3 mb-3">
            {/* Kolom kiri */}
            <Col xl={8} xxl={9} className="d-flex flex-column gap-3">
              <Row className="g-3">
                <Col md={4}>
                  <StatCard
                    icon={Users}
                    title="Total Karyawan"
                    value={summary.totalKaryawan}
                    footer={`Aktif di ${summary.company.name}`}
                  />
                </Col>
                <Col md={4}>
                  <StatCard
                    icon={UserCheck}
                    title="Hadir"
                    value={summary.today.hadir}
                    suffix={`/${summary.totalKaryawan}`}
                    footer="vs minggu lalu"
                    change={perubahan.hadir}
                  />
                </Col>
                <Col md={4}>
                  <StatCard
                    icon={Clock}
                    title="Masuk Late"
                    value={summary.today.late}
                    footer="vs minggu lalu"
                    change={perubahan.late}
                    inverse
                  />
                </Col>
              </Row>
              <AttendanceSummary summary={summary} chart={chart} year={year} onChangeYear={setYear} />
            </Col>

            {/* Kolom kanan */}
            <Col xl={4} xxl={3} className="d-flex flex-column gap-3">
              <ScheduleCard summary={summary} />
              <WorkCalendar date={date} holidays={summary.holidays} onSelectDate={gantiTanggal} />
            </Col>
          </Row>

          {/* Tabel absensi harian */}
          <Card body>
            <div className="card-header-flex">
              <h2 className="card-title-flex">
                <span className="icon-box">
                  <ClipboardList size={18} />
                </span>
                Data Absensi · {formatTanggal(summary.date)}
              </h2>
              <span className="small text-secondary">{tableRows.length} karyawan</span>
            </div>

            <div className="d-flex flex-wrap gap-2 mb-3">
              <Form.Control
                placeholder="Cari nama / NIK..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ maxWidth: 260 }}
              />
              <ButtonGroup>
                {FILTER_STATUS.map((item) => (
                  <Button
                    key={item.key}
                    variant={statusFilter === item.key ? 'primary' : 'outline-secondary'}
                    onClick={() => setStatusFilter(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </ButtonGroup>
              <Button
                variant="outline-primary"
                className="ms-auto"
                onClick={() => gridRef.current?.api.exportDataAsCsv({ fileName: `absensi-${summary.date}.csv` })}
              >
                <Download size={16} /> Export CSV
              </Button>
            </div>

            <AgGridReact
              ref={gridRef}
              {...gridProps}
              rowData={tableRows}
              columnDefs={columnDefs}
              quickFilterText={search}
              loading={loadingTable}
              rowHeight={56}
            />
          </Card>
        </>
      )}

      {/* Popup foto selfie */}
      <Modal show={Boolean(photo)} onHide={() => setPhoto(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="fs-6">Foto Absen · {photo?.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row className="g-3">
            {[
              ['Masuk', photo?.masuk],
              ['Pulang', photo?.pulang],
            ].map(([label, src]) =>
              src ? (
                <Col key={label} xs={6} className="text-center">
                  <img src={src} alt={label} className="w-100 rounded-3" style={{ aspectRatio: '3/4', objectFit: 'cover' }} />
                  <div className="text-secondary mt-1">{label}</div>
                </Col>
              ) : null
            )}
          </Row>
        </Modal.Body>
      </Modal>
    </Layout>
  );
}
