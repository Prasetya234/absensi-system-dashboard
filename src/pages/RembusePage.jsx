import { useEffect, useMemo, useRef, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Button, ButtonGroup, Card, Col, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { Check, Download, ExternalLink, Receipt, X } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { STATUS_PENGAJUAN, formatRupiah, formatTanggal, formatTanggalSingkat, formatWaktu } from '../utils/format';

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

function SummaryCard({ label, value, color }) {
  return (
    <Card body className="h-100">
      <div className="small text-secondary">{label}</div>
      <div className="fs-4 fw-bold" style={{ color }}>
        {value}
      </div>
    </Card>
  );
}

function BarisData({ label, value }) {
  return (
    <div className="d-flex justify-content-between py-2 border-bottom">
      <span className="text-secondary">{label}</span>
      <span className="fw-semibold text-end ms-3">{value}</span>
    </div>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function RembusePage({ user, page, onLogout }) {
  const gridRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('pending');
  const [range, setRange] = useState({ start: '', end: '' });
  const [notif, setNotif] = useState(null);
  const [foto, setFoto] = useState(null);

  const [review, setReview] = useState(null);
  const [nominal, setNominal] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const params = range.start && range.end ? range : {};
      const res = await api.get('/admin/rembuse', { params });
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
    setNominal(String(data.approvedAmount ?? data.amount ?? ''));
    setAdminNote(data.adminNote || '');
    setReviewError('');
  }

  async function simpanReview(keputusan) {
    setSaving(true);
    setReviewError('');
    try {
      const res = await api.put(`/admin/rembuse/${review.id}/review`, {
        status: keputusan,
        approvedAmount: Number(nominal),
        adminNote,
      });
      setNotif({ variant: keputusan === 'approved' ? 'success' : 'warning', text: res.data.message });
      setReview(null);
      loadData();
      window.dispatchEvent(new Event('pending-changed'));
    } catch (err) {
      setReviewError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const ringkasan = useMemo(() => {
    const hasil = { '': rows.length, pending: 0, approved: 0, rejected: 0, totalDisetujui: 0, totalMenunggu: 0 };
    rows.forEach((row) => {
      hasil[row.status] += 1;
      if (row.status === 'approved') hasil.totalDisetujui += row.approvedAmount || 0;
      if (row.status === 'pending') hasil.totalMenunggu += row.amount || 0;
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
        minWidth: 180,
        valueGetter: ({ data }) => data.User?.name,
        cellRenderer: ({ data }) => (
          <div style={{ lineHeight: 1.3 }}>
            <div className="fw-semibold">{data.User?.name}</div>
            <div className="small text-secondary">{data.User?.nik}</div>
          </div>
        ),
      },
      {
        headerName: 'Struk',
        colId: 'foto',
        sortable: false,
        filter: false,
        minWidth: 75,
        flex: 0.4,
        cellRenderer: ({ data }) => (
          <img src={data.photo} alt="Struk" className="receipt-thumb" onClick={() => setFoto(data.photo)} />
        ),
      },
      { field: 'merchant', headerName: 'Toko', minWidth: 150, valueFormatter: ({ value }) => value || '-' },
      {
        field: 'receiptDate',
        headerName: 'Tgl Struk',
        minWidth: 115,
        flex: 0.7,
        valueFormatter: ({ value }) => (value ? formatTanggalSingkat(value) : '-'),
      },
      {
        field: 'amount',
        headerName: 'Total Struk',
        minWidth: 120,
        flex: 0.8,
        filter: 'agNumberColumnFilter',
        valueFormatter: ({ value }) => formatRupiah(value),
        cellClass: 'fw-semibold',
      },
      {
        field: 'approvedAmount',
        headerName: 'Disetujui',
        minWidth: 120,
        flex: 0.8,
        filter: 'agNumberColumnFilter',
        valueFormatter: ({ value }) => formatRupiah(value),
        cellClass: 'fw-semibold text-success',
      },
      { field: 'note', headerName: 'Catatan', minWidth: 200, flex: 1.4, wrapText: true, autoHeight: true },
      {
        field: 'status',
        headerName: 'Status',
        cellRenderer: StatusBadge,
        valueFormatter: ({ value }) => STATUS_PENGAJUAN[value]?.label,
        minWidth: 110,
        flex: 0.7,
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
    const columnKeys = gridApi
      .getColumns()
      .map((c) => c.getColId())
      .filter((id) => !['aksi', 'foto'].includes(id));
    gridApi.exportDataAsCsv({ fileName: 'reimburse.csv', columnKeys });
  }

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Reimburse"
      subtitle="Data struk dibaca otomatis (OCR). Periksa foto, tentukan nominal, lalu setujui atau tolak."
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

      <Row className="g-3 mb-3">
        <Col xs={6} lg={3}>
          <SummaryCard label="Menunggu Review" value={ringkasan.pending} color="#b45309" />
        </Col>
        <Col xs={6} lg={3}>
          <SummaryCard label="Nominal Menunggu" value={formatRupiah(ringkasan.totalMenunggu)} color="#b45309" />
        </Col>
        <Col xs={6} lg={3}>
          <SummaryCard label="Total Disetujui" value={formatRupiah(ringkasan.totalDisetujui)} color="#16a34a" />
        </Col>
        <Col xs={6} lg={3}>
          <SummaryCard label="Ditolak" value={ringkasan.rejected} color="#dc2626" />
        </Col>
      </Row>

      <Card body>
        <div className="card-header-flex">
          <h2 className="card-title-flex">
            <span className="icon-box">
              <Receipt size={18} />
            </span>
            Pengajuan Reimburse
          </h2>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <span className="small text-secondary">Tanggal pengajuan</span>
            <Form.Control
              type="date"
              size="sm"
              value={range.start}
              onChange={(e) => setRange({ ...range, start: e.target.value })}
              style={{ width: 150 }}
            />
            <span className="text-secondary">-</span>
            <Form.Control
              type="date"
              size="sm"
              value={range.end}
              onChange={(e) => setRange({ ...range, end: e.target.value })}
              style={{ width: 150 }}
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
              {item.label} ({ringkasan[item.key] || 0})
            </Button>
          ))}
        </ButtonGroup>

        <AgGridReact
          ref={gridRef}
          {...gridProps}
          rowData={tampil}
          columnDefs={columnDefs}
          loading={loading}
          rowHeight={60}
        />
      </Card>

      {/* Modal review */}
      <Modal show={Boolean(review)} onHide={() => setReview(null)} centered size="xl">
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">Review Reimburse · {review?.User?.name}</Modal.Title>
        </Modal.Header>
        {review && (
          <Modal.Body>
            <Row className="g-4">
              <Col lg={5}>
                <img src={review.photo} alt="Struk" className="receipt-large" />
                <div className="text-center mt-2">
                  <a href={review.photo} target="_blank" rel="noreferrer" className="small">
                    Buka foto ukuran penuh <ExternalLink size={12} />
                  </a>
                </div>
              </Col>
              <Col lg={7}>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="fw-bold">Data terbaca dari struk</div>
                  <StatusBadge value={review.status} />
                </div>
                <BarisData label="Toko" value={review.merchant || '-'} />
                <BarisData label="Tanggal struk" value={review.receiptDate ? formatTanggal(review.receiptDate) : '-'} />
                <BarisData label="Total struk" value={formatRupiah(review.amount)} />
                <BarisData label="Diajukan" value={formatWaktu(review.createdAt)} />

                <div className="small text-secondary mt-3">Catatan karyawan</div>
                <div className="p-3 bg-light rounded-3">{review.note}</div>

                {review.ocrText && (
                  <details className="mt-2">
                    <summary className="small text-secondary">Lihat teks lengkap hasil OCR</summary>
                    <div className="ocr-text mt-2">{review.ocrText}</div>
                  </details>
                )}

                <Row className="g-3 mt-1">
                  <Col md={6}>
                    <Form.Label>Nominal Disetujui *</Form.Label>
                    <InputGroup>
                      <InputGroup.Text>Rp</InputGroup.Text>
                      <Form.Control
                        type="number"
                        min={1}
                        value={nominal}
                        onChange={(e) => setNominal(e.target.value)}
                      />
                    </InputGroup>
                    <Form.Text>Otomatis terisi dari struk, ubah jika berbeda.</Form.Text>
                  </Col>
                  <Col md={6}>
                    <Form.Label>Catatan Admin (wajib jika ditolak)</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                    />
                  </Col>
                </Row>

                {reviewError && (
                  <Alert variant="danger" className="mt-3 mb-0">
                    {reviewError}
                  </Alert>
                )}
              </Col>
            </Row>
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
            <Check size={16} /> Setujui {nominal ? formatRupiah(Number(nominal)) : ''}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Foto struk besar */}
      <Modal show={Boolean(foto)} onHide={() => setFoto(null)} centered>
        <Modal.Body className="p-2">{foto && <img src={foto} alt="Struk" className="receipt-large" />}</Modal.Body>
      </Modal>
    </Layout>
  );
}
