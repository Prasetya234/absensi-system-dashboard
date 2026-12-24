import { useEffect, useMemo, useRef, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, Modal, Row, Tab, Table, Tabs } from 'react-bootstrap';
import { RotateCcw, Search, TimerOff } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import {
  HARI,
  addDays,
  formatJam,
  formatMenit,
  formatTanggalSingkat,
  formatWaktu,
  getToday,
  parseDate,
} from '../utils/format';

// Pilih banyak baris dengan checkbox (header checkbox = pilih semua yang tampil setelah filter)
const PILIH_BANYAK = { mode: 'multiRow', checkboxes: true, headerCheckbox: true, selectAll: 'filtered' };

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

function KaryawanCell({ data }) {
  return (
    <div style={{ lineHeight: 1.3 }}>
      <div className="fw-semibold">{data.name}</div>
      <div className="small text-secondary">
        {data.nik} · {data.department}
      </div>
    </div>
  );
}

function ShiftCell({ data }) {
  if (!data.shiftName) return <span className="text-secondary">-</span>;
  return (
    <span>
      {data.shiftName}{' '}
      <span className="text-secondary small">
        {data.scheduleStart}-{data.scheduleEnd}
      </span>
    </span>
  );
}

function OvertimeCell({ value }) {
  return value ? <span className="status status-late">{formatMenit(value)}</span> : '-';
}

// Toolbar di atas tabel: jumlah terpilih + tombol aksi
function Toolbar({ jumlah, total, label, icon: Icon, variant, onClick }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
      <div className="small text-secondary">
        {jumlah ? (
          <>
            <strong className="text-body">{jumlah}</strong> dipilih · total overtime{' '}
            <strong className="text-body">{formatMenit(total)}</strong>
          </>
        ) : (
          'Centang baris yang akan diproses (centang di judul kolom = pilih semua)'
        )}
      </div>
      <Button variant={variant} disabled={!jumlah} onClick={onClick}>
        <Icon size={16} /> {label} {jumlah ? `(${jumlah})` : ''}
      </Button>
    </div>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function OvertimePage({ user, page, onLogout }) {
  const overtimeGrid = useRef(null);
  const dibatalkanGrid = useRef(null);
  const awalBulan = `${getToday().slice(0, 8)}01`;

  const [filter, setFilter] = useState({ start: awalBulan, end: getToday() });
  const [data, setData] = useState({ overtime: [], dibatalkan: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overtime');
  const [notif, setNotif] = useState(null);

  const [pilihOvertime, setPilihOvertime] = useState([]);
  const [pilihDibatalkan, setPilihDibatalkan] = useState([]);
  const [konfirmasi, setKonfirmasi] = useState(null); // 'cancel' | 'restore'
  const [saving, setSaving] = useState(false);

  async function loadData(rentang = filter) {
    setLoading(true);
    try {
      const res = await api.get('/admin/overtime', { params: rentang });
      setData(res.data.data);
      setPilihOvertime([]);
      setPilihDibatalkan([]);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function pilihRentang(start, end) {
    const rentang = { start, end };
    setFilter(rentang);
    loadData(rentang);
  }

  async function simpan() {
    const restore = konfirmasi === 'restore';
    const ids = (restore ? pilihDibatalkan : pilihOvertime).map((row) => row.id);
    setSaving(true);
    try {
      const res = await api.post(`/admin/overtime/${restore ? 'restore' : 'cancel'}`, { ids });
      setNotif({ variant: 'success', text: res.data.message });
      setKonfirmasi(null);
      await loadData();
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
      setKonfirmasi(null);
    } finally {
      setSaving(false);
    }
  }

  const kolomTanggal = {
    field: 'date',
    headerName: 'Tanggal',
    minWidth: 140,
    sort: 'desc',
    valueFormatter: ({ value }) => `${HARI[parseDate(value).getDay()].slice(0, 3)}, ${formatTanggalSingkat(value)}`,
  };
  const kolomKaryawan = {
    headerName: 'Karyawan',
    colId: 'karyawan',
    minWidth: 200,
    valueGetter: ({ data: row }) => `${row.name} ${row.nik}`,
    cellRenderer: KaryawanCell,
  };
  const kolomShift = { field: 'shiftName', headerName: 'Shift', minWidth: 170, cellRenderer: ShiftCell };

  const overtimeColumns = useMemo(
    () => [
      kolomTanggal,
      kolomKaryawan,
      kolomShift,
      { field: 'checkIn', headerName: 'Masuk', valueFormatter: ({ value }) => formatJam(value), minWidth: 90, flex: 0.6 },
      {
        field: 'checkOut',
        headerName: 'Pulang',
        minWidth: 140,
        cellRenderer: ({ data: row }) => (
          <span>
            {formatJam(row.checkOut)}
            {row.checkOutOtomatis && (
              <Badge bg="danger" className="ms-1 fw-normal" title="Lupa absen pulang, otomatis 24:00">
                otomatis
              </Badge>
            )}
          </span>
        ),
      },
      {
        field: 'overtimeMenit',
        headerName: 'Overtime',
        cellRenderer: OvertimeCell,
        filter: 'agNumberColumnFilter',
        minWidth: 110,
      },
      {
        field: 'kerjaMenit',
        headerName: 'Jam Kerja',
        valueFormatter: ({ value }) => formatMenit(value),
        minWidth: 110,
      },
    ],
    []
  );

  const dibatalkanColumns = useMemo(
    () => [
      kolomTanggal,
      kolomKaryawan,
      kolomShift,
      { field: 'checkIn', headerName: 'Masuk', valueFormatter: ({ value }) => formatJam(value), minWidth: 90, flex: 0.6 },
      {
        field: 'checkOut',
        headerName: 'Jam Pulang (Rekap)',
        headerTooltip: 'Jam pulang yang dipakai di rekap absen (jam selesai shift)',
        valueFormatter: ({ value }) => formatJam(value),
        cellClass: 'fw-semibold',
        minWidth: 130,
      },
      {
        field: 'originalCheckOut',
        headerName: 'Original Jam Pulang',
        headerTooltip: 'Jam pulang asli sebelum diset tidak overtime (tidak tampil di rekap absen)',
        minWidth: 160,
        cellRenderer: ({ data: row }) => (
          <span>
            {formatJam(row.originalCheckOut)}
            {row.asalnyaLupaAbsen && (
              <Badge bg="danger" className="ms-1 fw-normal">
                lupa absen
              </Badge>
            )}
          </span>
        ),
      },
      {
        field: 'overtimeAsalMenit',
        headerName: 'Overtime Asal',
        cellRenderer: OvertimeCell,
        filter: 'agNumberColumnFilter',
        minWidth: 120,
      },
      {
        headerName: 'Diset Oleh',
        colId: 'oleh',
        minWidth: 170,
        valueGetter: ({ data: row }) => (row.canceledBy ? `${row.canceledBy}, ${formatWaktu(row.canceledAt)}` : '-'),
        wrapText: true,
        autoHeight: true,
      },
    ],
    []
  );

  const totalOvertime = (rows, field) => rows.reduce((total, row) => total + (row[field] || 0), 0);
  const dipilih = konfirmasi === 'restore' ? pilihDibatalkan : pilihOvertime;

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Set Tidak Overtime"
      subtitle="Pilih absen yang tidak dihitung overtime. Jam pulang di rekap diganti jam selesai shift."
    >
      {notif && (
        <Alert variant={notif.variant} dismissible onClose={() => setNotif(null)}>
          {notif.text}
        </Alert>
      )}

      <Card body className="mb-3">
        <Row className="g-2 align-items-end">
          <Col sm={4} md={3}>
            <Form.Label className="small">Dari Tanggal</Form.Label>
            <Form.Control
              type="date"
              value={filter.start}
              onChange={(e) => setFilter({ ...filter, start: e.target.value })}
            />
          </Col>
          <Col sm={4} md={3}>
            <Form.Label className="small">Sampai Tanggal</Form.Label>
            <Form.Control type="date" value={filter.end} onChange={(e) => setFilter({ ...filter, end: e.target.value })} />
          </Col>
          <Col sm={4} md="auto">
            <Button className="w-100" onClick={() => loadData()} disabled={loading}>
              <Search size={16} /> Tampilkan
            </Button>
          </Col>
          <Col md className="text-md-end">
            <ButtonGroup size="sm">
              <Button variant="outline-secondary" onClick={() => pilihRentang(addDays(getToday(), -6), getToday())}>
                7 Hari
              </Button>
              <Button variant="outline-secondary" onClick={() => pilihRentang(awalBulan, getToday())}>
                Bulan Ini
              </Button>
            </ButtonGroup>
          </Col>
        </Row>
      </Card>

      <Card body>
        <Tabs activeKey={tab} onSelect={(key) => setTab(key)} className="mb-3">
          <Tab eventKey="overtime" title={`Overtime (${data.overtime.length})`}>
            <Toolbar
              jumlah={pilihOvertime.length}
              total={totalOvertime(pilihOvertime, 'overtimeMenit')}
              label="Set Tidak Overtime"
              icon={TimerOff}
              variant="primary"
              onClick={() => setKonfirmasi('cancel')}
            />
            <AgGridReact
              ref={overtimeGrid}
              {...gridProps}
              rowData={data.overtime}
              columnDefs={overtimeColumns}
              loading={loading}
              rowSelection={PILIH_BANYAK}
              getRowId={({ data: row }) => String(row.id)}
              onSelectionChanged={(e) => setPilihOvertime(e.api.getSelectedRows())}
              overlayNoRowsTemplate="Tidak ada absen overtime di periode ini"
            />
          </Tab>
          <Tab eventKey="dibatalkan" title={`Sudah Diset Tidak Overtime (${data.dibatalkan.length})`}>
            <Toolbar
              jumlah={pilihDibatalkan.length}
              total={totalOvertime(pilihDibatalkan, 'overtimeAsalMenit')}
              label="Kembalikan Overtime"
              icon={RotateCcw}
              variant="outline-danger"
              onClick={() => setKonfirmasi('restore')}
            />
            <AgGridReact
              ref={dibatalkanGrid}
              {...gridProps}
              rowData={data.dibatalkan}
              columnDefs={dibatalkanColumns}
              loading={loading}
              rowSelection={PILIH_BANYAK}
              getRowId={({ data: row }) => String(row.id)}
              onSelectionChanged={(e) => setPilihDibatalkan(e.api.getSelectedRows())}
              overlayNoRowsTemplate="Belum ada absen yang diset tidak overtime di periode ini"
            />
          </Tab>
        </Tabs>
      </Card>

      {/* Konfirmasi */}
      <Modal show={Boolean(konfirmasi)} onHide={() => setKonfirmasi(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">
            {konfirmasi === 'restore' ? 'Kembalikan Overtime' : 'Konfirmasi Set Tidak Overtime'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {konfirmasi === 'restore' ? (
            <p>
              <strong>{dipilih.length}</strong> absen akan dikembalikan ke jam pulang asli. Overtime{' '}
              <strong>{formatMenit(totalOvertime(dipilih, 'overtimeAsalMenit'))}</strong> akan dihitung lagi di rekap.
            </p>
          ) : (
            <p>
              <strong>{dipilih.length}</strong> absen akan diset <strong>tidak overtime</strong> (total{' '}
              <strong>{formatMenit(totalOvertime(dipilih, 'overtimeMenit'))}</strong>). Jam pulang di rekap diganti jam
              selesai shift dan status pulang menjadi On Time. Jam pulang asli tetap tersimpan dan bisa dikembalikan.
            </p>
          )}
          <Table size="sm" bordered className="small mb-0">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Karyawan</th>
                <th>Pulang</th>
                <th>{konfirmasi === 'restore' ? 'Kembali ke' : 'Menjadi'}</th>
              </tr>
            </thead>
            <tbody>
              {dipilih.slice(0, 8).map((row) => (
                <tr key={row.id}>
                  <td>{formatTanggalSingkat(row.date)}</td>
                  <td>{row.name}</td>
                  <td>{formatJam(row.checkOut)}</td>
                  <td className="fw-semibold">
                    {konfirmasi === 'restore' ? formatJam(row.originalCheckOut) : row.scheduleEnd || '-'}
                  </td>
                </tr>
              ))}
              {dipilih.length > 8 && (
                <tr>
                  <td colSpan={4} className="text-secondary text-center">
                    ... dan {dipilih.length - 8} absen lainnya
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={() => setKonfirmasi(null)}>
            Batal
          </Button>
          <Button variant={konfirmasi === 'restore' ? 'danger' : 'primary'} onClick={simpan} disabled={saving}>
            {saving ? 'Menyimpan...' : konfirmasi === 'restore' ? 'Ya, Kembalikan' : 'Ya, Set Tidak Overtime'}
          </Button>
        </Modal.Footer>
      </Modal>
    </Layout>
  );
}
