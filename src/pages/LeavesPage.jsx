import { useEffect, useMemo, useRef, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Button, ButtonGroup, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { Check, Download, FileText, X } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import {
  JENIS_IZIN,
  STATUS_PENGAJUAN,
  formatTanggal,
  formatTanggalSingkat,
  formatWaktu,
  hitungHari,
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

export default function LeavesPage({ user, page, onLogout }) {
  const gridRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('pending');
  const [range, setRange] = useState({ start: '', end: '' });
  const [notif, setNotif] = useState(null);

  const [review, setReview] = useState(null); // pengajuan yang sedang direview
  const [adminNote, setAdminNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const params = range.start && range.end ? range : {};
      const res = await api.get('/admin/leaves', { params });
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
    setAdminNote(data.adminNote || '');
    setReviewError('');
  }

  async function simpanReview(keputusan) {
    setSaving(true);
    setReviewError('');
    try {
      const res = await api.put(`/admin/leaves/${review.id}/review`, { status: keputusan, adminNote });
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
        field: 'type',
        headerName: 'Jenis',
        valueFormatter: ({ value }) => JENIS_IZIN[value],
        minWidth: 90,
        flex: 0.6,
      },
      {
        headerName: 'Tanggal Izin',
        colId: 'tanggal',
        minWidth: 200,
        valueGetter: ({ data }) => data.startDate,
        valueFormatter: ({ data }) =>
          data.startDate === data.endDate
            ? formatTanggalSingkat(data.startDate)
            : `${formatTanggalSingkat(data.startDate)} - ${formatTanggalSingkat(data.endDate)}`,
      },
      {
        headerName: 'Lama',
        colId: 'lama',
        valueGetter: ({ data }) => hitungHari(data.startDate, data.endDate),
        valueFormatter: ({ value }) => `${value} hari`,
        filter: 'agNumberColumnFilter',
        minWidth: 85,
        flex: 0.5,
      },
      { field: 'reason', headerName: 'Alasan', minWidth: 220, flex: 1.6, wrapText: true, autoHeight: true },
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
            <Button size="sm" variant={data.status === 'pending' ? 'primary' : 'outline-secondary'} onClick={() => bukaReview(data)}>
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
    const columnKeys = gridApi.getColumns().map((c) => c.getColId()).filter((id) => id !== 'aksi');
    gridApi.exportDataAsCsv({ fileName: `izin-tidak-masuk.csv`, columnKeys });
  }

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Izin Tidak Masuk"
      subtitle="Setujui atau tolak pengajuan izin karyawan. Hari izin yang disetujui tidak dihitung tidak hadir."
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
              <FileText size={18} />
            </span>
            Pengajuan Izin
          </h2>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <Form.Control
              type="date"
              size="sm"
              value={range.start}
              onChange={(e) => setRange({ ...range, start: e.target.value })}
              style={{ width: 150 }}
              title="Tanggal izin dari"
            />
            <span className="text-secondary">-</span>
            <Form.Control
              type="date"
              size="sm"
              value={range.end}
              onChange={(e) => setRange({ ...range, end: e.target.value })}
              style={{ width: 150 }}
              title="Tanggal izin sampai"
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
          <Modal.Title className="fs-5">Review Izin · {review?.User?.name}</Modal.Title>
        </Modal.Header>
        {review && (
          <Modal.Body>
            <Row>
              <Info label="Karyawan">
                {review.User?.name} ({review.User?.nik})
              </Info>
              <Info label="Departemen">{review.User?.department || '-'}</Info>
              <Info label="Jenis">{JENIS_IZIN[review.type]}</Info>
              <Info label="Status saat ini">
                <StatusBadge value={review.status} />
              </Info>
              <Info label="Tanggal">
                {formatTanggal(review.startDate)}
                {review.startDate !== review.endDate && ` s/d ${formatTanggal(review.endDate)}`}
              </Info>
              <Info label="Lama">{hitungHari(review.startDate, review.endDate)} hari</Info>
            </Row>
            <div className="small text-secondary">Alasan</div>
            <div className="p-3 bg-light rounded-3 mb-3">{review.reason}</div>

            <Form.Label>Catatan Admin (wajib jika ditolak)</Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Contoh: Semoga cepat sembuh / Mohon lampirkan surat dokter"
            />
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
