import { useEffect, useMemo, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, Modal, Row } from 'react-bootstrap';
import { CalendarOff, ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { HARI, formatTanggal, getToday, parseDate } from '../utils/format';

// Label jenis libur
const JENIS = {
  nasional: { label: 'Nasional', bg: 'secondary' },
  nasional_diubah: { label: 'Nasional (diubah)', bg: 'info' },
  company: { label: 'Company ini', bg: 'primary' },
};

// =====================================================================
// Halaman
// =====================================================================

export default function HolidaysPage({ user, page, onLogout }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState([]);
  const [hidden, setHidden] = useState([]); // libur nasional yang dihapus untuk company ini
  const [loading, setLoading] = useState(true);
  const [notif, setNotif] = useState(null);
  const [form, setForm] = useState({ date: '', name: '' });
  const [saving, setSaving] = useState(false);

  const [editTarget, setEditTarget] = useState(null); // { id, date, name, jenis }
  const [editError, setEditError] = useState('');
  const [hapusTarget, setHapusTarget] = useState(null);

  async function loadData(tahun = year) {
    setLoading(true);
    try {
      const res = await api.get('/admin/holidays', { params: { year: tahun } });
      setRows(res.data.data);
      setHidden(res.data.hidden || []);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData(year);
  }, [year]);

  // Setelah tambah / edit, pindah ke tahun tanggal tersebut agar langsung terlihat
  function tampilkanTahun(tanggal) {
    const tahunBaru = Number(tanggal.slice(0, 4));
    if (tahunBaru !== year) setYear(tahunBaru);
    else loadData();
  }

  async function tambah(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/admin/holidays', form);
      setNotif({ variant: 'success', text: res.data.message });
      setForm({ date: '', name: '' });
      tampilkanTahun(form.date);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function simpanEdit(event) {
    event.preventDefault();
    setSaving(true);
    setEditError('');
    try {
      const res = await api.put(`/admin/holidays/${editTarget.id}`, {
        date: editTarget.date,
        name: editTarget.name,
      });
      setNotif({ variant: 'success', text: res.data.message });
      setEditTarget(null);
      tampilkanTahun(editTarget.date);
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      const res = await api.delete(`/admin/holidays/${hapusTarget.id}`);
      setNotif({ variant: 'success', text: res.data.message });
      loadData();
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setHapusTarget(null);
    }
  }

  // Kembalikan libur nasional seperti aslinya
  async function pulihkan(id) {
    try {
      const res = await api.put(`/admin/holidays/${id}/restore`);
      setNotif({ variant: 'success', text: res.data.message });
      loadData();
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    }
  }

  const columnDefs = useMemo(
    () => [
      { field: 'date', headerName: 'Tanggal', minWidth: 210, valueFormatter: ({ value }) => formatTanggal(value) },
      {
        headerName: 'Hari',
        colId: 'hari',
        minWidth: 90,
        flex: 0.5,
        valueGetter: ({ data }) => HARI[parseDate(data.date).getDay()],
      },
      { field: 'name', headerName: 'Keterangan', minWidth: 220, flex: 1.5, cellClass: 'fw-semibold' },
      {
        field: 'jenis',
        headerName: 'Berlaku',
        minWidth: 150,
        cellRenderer: ({ value }) => <Badge bg={JENIS[value].bg}>{JENIS[value].label}</Badge>,
        valueFormatter: ({ value }) => JENIS[value]?.label,
      },
      {
        headerName: 'Status',
        colId: 'status',
        minWidth: 120,
        flex: 0.7,
        valueGetter: ({ data }) => (data.date < getToday() ? 'Sudah lewat' : 'Akan datang'),
        cellRenderer: ({ value }) => (
          <span className={`status ${value === 'Sudah lewat' ? 'status-none' : 'status-on_time'}`}>{value}</span>
        ),
      },
      {
        headerName: 'Aksi',
        colId: 'aksi',
        pinned: 'right', // selalu terlihat di kanan
        sortable: false,
        filter: false,
        minWidth: 260,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            <Button
              size="sm"
              variant="outline-primary"
              onClick={() => {
                setEditTarget({ id: data.id, date: data.date, name: data.name, jenis: data.jenis });
                setEditError('');
              }}
            >
              <Pencil size={13} /> Edit
            </Button>
            <Button size="sm" variant="outline-danger" onClick={() => setHapusTarget(data)}>
              <Trash2 size={13} /> Hapus
            </Button>
            {data.jenis === 'nasional_diubah' && (
              <Button size="sm" variant="outline-secondary" onClick={() => pulihkan(data.id)} title="Kembalikan seperti libur nasional aslinya">
                <RotateCcw size={13} /> Asli
              </Button>
            )}
          </div>
        ),
      },
    ],
    []
  );

  const nasional = editTarget?.jenis === 'nasional' || hapusTarget?.jenis === 'nasional';

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Hari Libur"
      subtitle="Pada tanggal libur, tombol absen di aplikasi dikunci."
      actions={
        <ButtonGroup>
          <Button variant="outline-secondary" onClick={() => setYear(year - 1)}>
            <ChevronLeft size={16} />
          </Button>
          <Button variant="outline-secondary" disabled className="text-dark fw-bold">
            {year}
          </Button>
          <Button variant="outline-secondary" onClick={() => setYear(year + 1)}>
            <ChevronRight size={16} />
          </Button>
        </ButtonGroup>
      }
    >
      {notif && (
        <Alert variant={notif.variant} dismissible onClose={() => setNotif(null)}>
          {notif.text}
        </Alert>
      )}

      {/* Form tambah libur */}
      <Card body className="mb-3">
        <Form onSubmit={tambah}>
          <Row className="g-2 align-items-end">
            <Col md={3}>
              <Form.Label>Tanggal *</Form.Label>
              <Form.Control type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </Col>
            <Col md={6}>
              <Form.Label>Keterangan *</Form.Label>
              <Form.Control
                placeholder="Contoh: Cuti Bersama Idul Fitri"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </Col>
            <Col md={3}>
              <Button type="submit" className="w-100" disabled={saving}>
                <Plus size={16} /> Tambah Hari Libur
              </Button>
            </Col>
          </Row>
        </Form>
      </Card>

      <Card body className="mb-3">
        <h2 className="card-title-flex mb-3">
          <span className="icon-box red">
            <CalendarOff size={18} />
          </span>
          Daftar Hari Libur {year}
        </h2>
        <AgGridReact {...gridProps} rowData={rows} columnDefs={columnDefs} loading={loading} rowHeight={48} />
        <div className="small text-secondary mt-2">
          Edit atau hapus libur <strong>Nasional</strong> hanya berlaku untuk {user.Company?.name}; company lain
          tetap memakai libur aslinya. Hari di luar hari kerja (atur di{' '}
          <a href="#/company">Company &amp; Jam Kerja</a>) tetap bisa dipakai absen.
        </div>
      </Card>

      {/* Libur nasional yang dihapus untuk company ini */}
      {hidden.length > 0 && (
        <Card body>
          <div className="fw-semibold mb-2">Libur nasional yang dihapus untuk company ini</div>
          {hidden.map((item) => (
            <div key={item.id} className="d-flex justify-content-between align-items-center py-2 border-top">
              <div>
                <div className="fw-semibold">{item.original?.name || item.name}</div>
                <div className="small text-secondary">{formatTanggal(item.original?.date || item.date)}</div>
              </div>
              <Button size="sm" variant="outline-primary" onClick={() => pulihkan(item.id)}>
                <RotateCcw size={13} /> Pulihkan
              </Button>
            </div>
          ))}
        </Card>
      )}

      {/* Modal edit */}
      <Modal show={Boolean(editTarget)} onHide={() => setEditTarget(null)} centered>
        <Form onSubmit={simpanEdit}>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5">Edit Hari Libur</Modal.Title>
          </Modal.Header>
          {editTarget && (
            <Modal.Body>
              {nasional && (
                <Alert variant="info" className="small py-2">
                  Ini libur nasional. Perubahan hanya berlaku untuk {user.Company?.name}.
                </Alert>
              )}
              <Form.Group className="mb-3">
                <Form.Label>Tanggal *</Form.Label>
                <Form.Control
                  type="date"
                  value={editTarget.date}
                  onChange={(e) => setEditTarget({ ...editTarget, date: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>Keterangan *</Form.Label>
                <Form.Control
                  value={editTarget.name}
                  onChange={(e) => setEditTarget({ ...editTarget, name: e.target.value })}
                  required
                />
              </Form.Group>
              {editError && (
                <Alert variant="danger" className="mt-3 mb-0">
                  {editError}
                </Alert>
              )}
            </Modal.Body>
          )}
          <Modal.Footer>
            <Button variant="light" onClick={() => setEditTarget(null)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Konfirmasi hapus */}
      <Modal show={Boolean(hapusTarget)} onHide={() => setHapusTarget(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">Hapus Hari Libur</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Hapus <strong>{hapusTarget?.name}</strong> ({hapusTarget && formatTanggal(hapusTarget.date)})? Karyawan akan
          bisa absen di tanggal tersebut.
          {nasional && (
            <div className="small text-secondary mt-2">
              Ini libur nasional: hanya dihapus untuk {user.Company?.name} dan bisa dipulihkan kembali.
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={() => setHapusTarget(null)}>
            Batal
          </Button>
          <Button variant="danger" onClick={hapus}>
            Hapus
          </Button>
        </Modal.Footer>
      </Modal>
    </Layout>
  );
}
