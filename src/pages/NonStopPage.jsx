import { useEffect, useMemo, useRef, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Button, ButtonGroup, Card, Col, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { Check, Coffee, Download, X } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import {
  HARI,
  STATUS_PENGAJUAN,
  formatJam,
  formatMenit,
  formatTanggal,
  formatTanggalSingkat,
  formatWaktu,
  parseDate,
} from '../utils/format';

const FILTER_STATUS = [
  { key: 'pending', label: 'Menunggu' },
  { key: 'approved', label: 'Disetujui' },
  { key: 'rejected', label: 'Ditolak' },
  { key: '', label: 'Semua' },
];

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

function StatusBadge({ value }) {
  const s = STATUS_PENGAJUAN[value];
  return s ? <span className={`status ${s.className}`}>{s.label}</span> : null;
}

function Info({ label, children }) {
  return (
    <Col sm={6} className="mb-3">
      <div className="small text-secondary">{label}</div>
      <div className="fw-semibold">{children}</div>
    </Col>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function NonStopPage({ user, page, onLogout }) {
  const gridRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('pending');
  const [range, setRange] = useState({ start: '', end: '' });
  const [notif, setNotif] = useState(null);

  const [review, setReview] = useState(null); // pengajuan yang sedang direview
  const [approvedMinutes, setApprovedMinutes] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const params = range.start && range.end ? range : {};
      const res = await api.get('/admin/non-stop', { params });
      setRows(res.data.data);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [range]);

  function bukaReview(data) {
    setReview(data);
    setApprovedMinutes(data.approvedMinutes || data.requestedMinutes);
    setAdminNote(data.adminNote || '');
    setReviewError('');
  }

  async function simpanReview(keputusan) {
    setSaving(true);
    setReviewError('');
    try {
      const res = await api.put(`/admin/non-stop/${review.id}/review`, {
        status: keputusan,
        approvedMinutes: Number(approvedMinutes),
        adminNote,
      });
      setNotif({ variant: keputusan === 'approved' ? 'success' : 'warning', text: res.data.message });
      setReview(null);
      loadData();
      window.dispatchEvent(new Event('pending-changed')); // perbarui badge di sidebar
    } catch (err) {
      setReviewError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // Jumlah per status (untuk tombol filter)
  const jumlah = useMemo(() => {
    const hasil = { '': rows.length };
    rows.forEach((row) => {
      hasil[row.status] = (hasil[row.status] || 0) + 1;
    });
    return hasil;
  }, [rows]);

  const tampil = useMemo(() => rows.filter((row) => !status || row.status === status), [rows, status]);

  const columnDefs = useMemo(
    () => [
      { field: 'createdAt', headerName: 'Diajukan', valueFormatter: ({ value }) => formatWaktu(value), minWidth: 150 },
      {
        headerName: 'Karyawan',
        colId: 'karyawan',
        minWidth: 190,
        valueGetter: ({ data }) => data.User?.name,
        cellRenderer: ({ data }) => (
          <div style={{ lineHeight: 1.3 }}>
            <div className="fw-semibold">{data.User?.name}</div>
            <div className="small text-secondary">
              {data.User?.nik} · {data.User?.department}
            </div>
          </div>
        ),
      },
      {
        field: 'date',
        headerName: 'Tanggal',
        minWidth: 140,
        valueFormatter: ({ value }) => `${HARI[parseDate(value).getDay()].slice(0, 3)}, ${formatTanggalSingkat(value)}`,
      },
      {
        headerName: 'Absen',
        colId: 'absen',
        minWidth: 170,
        valueGetter: ({ data }) =>
          data.attendance
            ? `${formatJam(data.attendance.checkIn)} - ${formatJam(data.attendance.checkOut)}`
            : 'Data absen tidak ada',
        cellRenderer: ({ data, value }) => (
          <div style={{ lineHeight: 1.3 }}>
            <div>{value}</div>
            {data.attendance?.shiftName && (
              <div className="small text-secondary">
                {data.attendance.shiftName} · istirahat {data.attendance.breakMinutes}m
              </div>
            )}
          </div>
        ),
      },
      {
        field: 'requestedMinutes',
        headerName: 'Diajukan (jam)',
        valueFormatter: ({ value }) => formatMenit(value),
        filter: 'agNumberColumnFilter',
        minWidth: 120,
        flex: 0.7,
      },
      {
        field: 'approvedMinutes',
        headerName: 'Disetujui',
        valueFormatter: ({ value }) => (value ? formatMenit(value) : '-'),
        cellClass: 'fw-semibold',
        filter: 'agNumberColumnFilter',
        minWidth: 110,
        flex: 0.7,
      },
      { field: 'reason', headerName: 'Pekerjaan', minWidth: 220, flex: 1.6, wrapText: true, autoHeight: true },
      {
        field: 'status',
        headerName: 'Status',
        cellRenderer: StatusBadge,
        valueFormatter: ({ value }) => STATUS_PENGAJUAN[value]?.label,
        minWidth: 110,
        flex: 0.7,
      },
      {
        headerName: 'Diproses',
        colId: 'reviewer',
        minWidth: 150,
        valueGetter: ({ data }) => (data.reviewer ? `${data.reviewer.name}, ${formatWaktu(data.reviewedAt)}` : '-'),
        wrapText: true,
        autoHeight: true,
      },
      {
        headerName: 'Aksi',
        colId: 'aksi',
        pinned: 'right', // selalu terlihat di kanan
        sortable: false,
        filter: false,
        minWidth: 100,
        flex: 0.6,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            <Button
              size="sm"
              variant={data.status === 'pending' ? 'primary' : 'outline-secondary'}
              onClick={() => bukaReview(data)}
            >
              {data.status === 'pending' ? 'Review' : 'Ubah'}
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  function exportCsv() {
    const gridApi = gridRef.current?.api;
    const columnKeys = gridApi
      .getColumns()
      .map((c) => c.getColId())
      .filter((id) => id !== 'aksi');
    gridApi.exportDataAsCsv({ fileName: 'non-stop.csv', columnKeys });
  }

  const absen = review?.attendance;

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Non Stop"
      subtitle="Pengajuan jam istirahat yang dipakai bekerja. Menit yang disetujui tidak dipotong dari jam kerja di report."
      actions={
        <Button variant="outline-primary" onClick={exportCsv}>
          <Download size={16} /> Export CSV
        </Button>
      }
    >
      {notif && (
        <Alert variant={notif.variant} dismissible onClose={() => setNotif(null)}>
          {notif.text}
        </Alert>
      )}

      <Card body>
        <div className="card-header-flex">
          <h2 className="card-title-flex">
            <span className="icon-box">
              <Coffee size={18} />
            </span>
            Pengajuan Non Stop
          </h2>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <Form.Control
              type="date"
              size="sm"
              value={range.start}
              onChange={(e) => setRange({ ...range, start: e.target.value })}
              style={{ width: 150 }}
              title="Tanggal dari"
            />
            <span className="text-secondary">-</span>
            <Form.Control
              type="date"
              size="sm"
              value={range.end}
              onChange={(e) => setRange({ ...range, end: e.target.value })}
              style={{ width: 150 }}
              title="Tanggal sampai"
            />
            {(range.start || range.end) && (
              <Button size="sm" variant="link" onClick={() => setRange({ start: '', end: '' })}>
                Reset
              </Button>
            )}
          </div>
        </div>

        <ButtonGroup className="mb-3 flex-wrap">
          {FILTER_STATUS.map((item) => (
            <Button
              key={item.key}
              variant={status === item.key ? 'primary' : 'outline-secondary'}
              onClick={() => setStatus(item.key)}
            >
              {item.label} ({jumlah[item.key] || 0})
            </Button>
          ))}
        </ButtonGroup>

        <AgGridReact ref={gridRef} {...gridProps} rowData={tampil} columnDefs={columnDefs} loading={loading} />
      </Card>

      {/* Modal review */}
      <Modal show={Boolean(review)} onHide={() => setReview(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">Review Non Stop · {review?.User?.name}</Modal.Title>
        </Modal.Header>
        {review && (
          <Modal.Body>
            <Row>
              <Info label="Karyawan">
                {review.User?.name} ({review.User?.nik})
              </Info>
              <Info label="Status saat ini">
                <StatusBadge value={review.status} />
              </Info>
              <Info label="Tanggal">{formatTanggal(review.date)}</Info>
              <Info label="Shift">
                {absen?.shiftName ? `${absen.shiftName} (${absen.scheduleStart} - ${absen.scheduleEnd})` : '-'}
              </Info>
              <Info label="Absen Masuk - Pulang">
                {absen ? `${formatJam(absen.checkIn)} - ${formatJam(absen.checkOut)}` : 'Data absen tidak ada'}
              </Info>
              <Info label="Jam Istirahat Hari Itu">{absen ? formatMenit(absen.breakMinutes) : '-'}</Info>
              <Info label="Jam Non Stop Diajukan">{formatMenit(review.requestedMinutes)}</Info>
            </Row>
            <div className="small text-secondary">Pekerjaan saat jam istirahat</div>
            <div className="p-3 bg-light rounded-3 mb-3">{review.reason}</div>

            <Row className="g-3">
              <Col sm={5}>
                <Form.Label>Menit Disetujui</Form.Label>
                <InputGroup>
                  <Form.Control
                    type="number"
                    min={1}
                    max={review.requestedMinutes}
                    value={approvedMinutes}
                    onChange={(e) => setApprovedMinutes(e.target.value)}
                  />
                  <InputGroup.Text>menit</InputGroup.Text>
                </InputGroup>
                <Form.Text>Maksimal {review.requestedMinutes} menit (sesuai pengajuan).</Form.Text>
              </Col>
              <Col sm={7}>
                <Form.Label>Catatan Admin (wajib jika ditolak)</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Contoh: Disetujui sesuai laporan atasan"
                />
              </Col>
            </Row>
            {reviewError && (
              <Alert variant="danger" className="mt-3 mb-0">
                {reviewError}
              </Alert>
            )}
          </Modal.Body>
        )}
        <Modal.Footer>
          <Button variant="light" onClick={() => setReview(null)}>
            Batal
          </Button>
          <Button variant="outline-danger" onClick={() => simpanReview('rejected')} disabled={saving}>
            <X size={16} /> Tolak
          </Button>
          <Button variant="success" onClick={() => simpanReview('approved')} disabled={saving}>
            <Check size={16} /> Setujui
          </Button>
        </Modal.Footer>
      </Modal>
    </Layout>
  );
}
