import { useEffect, useMemo, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { Building2, Clock, Coffee, Moon, Pencil, Plus, Save, Trash2 } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { PILIHAN_HARI, formatMenit, kurangiMenit, lamaShift, lewatTengahMalam } from '../utils/format';

const SHIFT_KOSONG = { name: '', startTime: '08:00', endTime: '16:00' };

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

// Satu baris contoh aturan status
function AturanStatus({ judul, jam, earlyMinutes }) {
  const batas = kurangiMenit(jam, earlyMinutes);
  return (
    <div className="mb-3">
      <div className="fw-semibold mb-2">
        {judul} <span className="text-secondary fw-normal">(jadwal {jam || '-'})</span>
      </div>
      <div className="d-flex flex-column gap-2 small">
        <div>
          <span className="status status-early me-2">Early</span>sebelum {batas}
        </div>
        <div>
          <span className="status status-on_time me-2">On Time</span>
          {batas} - {jam}
        </div>
        <div>
          <span className="status status-late me-2">Late</span>setelah {jam}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function CompanyPage({ user, page, onLogout, refreshUser }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notif, setNotif] = useState(null);

  // Shift kerja
  const [shifts, setShifts] = useState(null);
  const [shiftForm, setShiftForm] = useState(null); // null = modal tertutup
  const [shiftError, setShiftError] = useState('');
  const [savingShift, setSavingShift] = useState(false);
  const [hapusShift, setHapusShift] = useState(null);

  function muatShift() {
    api
      .get('/admin/shifts')
      .then((res) => setShifts(res.data.data))
      .catch((err) => setNotif({ variant: 'danger', text: getErrorMessage(err) }));
  }

  useEffect(() => {
    muatShift();
    api
      .get('/admin/company')
      .then((res) => {
        const c = res.data.data;
        setForm({
          name: c.name,
          address: c.address || '',
          workStart: c.workStart,
          workEnd: c.workEnd,
          earlyMinutes: c.earlyMinutes,
          breakMinutes: c.breakMinutes,
          workDays: c.workDays.split(',').filter(Boolean).map(Number),
        });
      })
      .catch((err) => setNotif({ variant: 'danger', text: getErrorMessage(err) }));
  }, []);

  function ubah(field, value) {
    setForm((lama) => ({ ...lama, [field]: value }));
  }

  function toggleHari(hari) {
    setForm((lama) => ({
      ...lama,
      workDays: lama.workDays.includes(hari) ? lama.workDays.filter((h) => h !== hari) : [...lama.workDays, hari],
    }));
  }

  async function simpan(event) {
    event.preventDefault();
    setSaving(true);
    setNotif(null);
    try {
      const res = await api.put('/admin/company', {
        ...form,
        earlyMinutes: Number(form.earlyMinutes),
        breakMinutes: Number(form.breakMinutes),
      });
      setNotif({ variant: 'success', text: res.data.message });
      refreshUser(); // nama company di sidebar ikut berubah
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function simpanShift(event) {
    event.preventDefault();
    setSavingShift(true);
    setShiftError('');
    try {
      const res = shiftForm.id
        ? await api.put(`/admin/shifts/${shiftForm.id}`, shiftForm)
        : await api.post('/admin/shifts', shiftForm);
      setNotif({ variant: 'success', text: res.data.message });
      setShiftForm(null);
      muatShift();
    } catch (err) {
      setShiftError(getErrorMessage(err));
    } finally {
      setSavingShift(false);
    }
  }

  async function hapus() {
    try {
      const res = await api.delete(`/admin/shifts/${hapusShift.id}`);
      setNotif({ variant: 'success', text: res.data.message });
      muatShift();
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setHapusShift(null);
    }
  }

  const shiftColumns = useMemo(
    () => [
      { headerName: 'Nama Shift', field: 'name', minWidth: 140, cellClass: 'fw-semibold' },
      { headerName: 'Mulai', field: 'startTime', maxWidth: 110 },
      {
        headerName: 'Selesai',
        field: 'endTime',
        minWidth: 170,
        cellRenderer: ({ data }) => (
          <span>
            {data.endTime}
            {lewatTengahMalam(data.startTime, data.endTime) && (
              <Badge bg="dark" className="ms-2 fw-normal">
                <Moon size={11} /> besoknya
              </Badge>
            )}
          </span>
        ),
      },
      { headerName: 'Lama Shift', field: 'lamaMenit', maxWidth: 130, valueFormatter: ({ value }) => formatMenit(value) },
      {
        headerName: 'Jam Kerja Bersih',
        colId: 'bersih',
        minWidth: 150,
        headerTooltip: 'Lama shift dikurangi jam istirahat',
        valueGetter: ({ data }) => Math.max(0, data.lamaMenit - Number(form?.breakMinutes || 0)),
        valueFormatter: ({ value }) => formatMenit(value),
      },
      { headerName: 'Karyawan', field: 'jumlahKaryawan', maxWidth: 120 },
      {
        headerName: 'Aksi',
        colId: 'aksi',
        pinned: 'right',
        sortable: false,
        filter: false,
        width: 190,
        cellRenderer: ({ data }) => (
          <div className="d-flex gap-2 align-items-center h-100">
            <Button
              size="sm"
              variant="outline-primary"
              onClick={() => {
                setShiftError('');
                setShiftForm({ id: data.id, name: data.name, startTime: data.startTime, endTime: data.endTime });
              }}
            >
              <Pencil size={14} /> Edit
            </Button>
            <Button size="sm" variant="outline-danger" onClick={() => setHapusShift(data)}>
              <Trash2 size={14} /> Hapus
            </Button>
          </div>
        ),
      },
    ],
    [form?.breakMinutes]
  );

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Company & Jam Kerja"
      subtitle="Data perusahaan, shift kerja, jam istirahat, dan batas status early."
    >
      {notif && (
        <Alert variant={notif.variant} dismissible onClose={() => setNotif(null)}>
          {notif.text}
        </Alert>
      )}

      {!form ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
        </div>
      ) : (
        <Form onSubmit={simpan}>
          <Row className="g-3">
            <Col lg={8} className="d-flex flex-column gap-3">
              {/* Data perusahaan */}
              <Card body>
                <h2 className="card-title-flex mb-3">
                  <span className="icon-box">
                    <Building2 size={18} />
                  </span>
                  Data Perusahaan
                </h2>
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Label>Nama Company *</Form.Label>
                    <Form.Control value={form.name} onChange={(e) => ubah('name', e.target.value)} required />
                  </Col>
                  <Col md={6}>
                    <Form.Label>Alamat</Form.Label>
                    <Form.Control value={form.address} onChange={(e) => ubah('address', e.target.value)} />
                  </Col>
                </Row>
              </Card>

              {/* Jam kerja */}
              <Card body>
                <h2 className="card-title-flex mb-3">
                  <span className="icon-box">
                    <Clock size={18} />
                  </span>
                  Jam Kerja Default
                </h2>
                <p className="small text-secondary">
                  Dipakai karyawan yang belum dipilihkan shift. Atur shift di bagian <strong>Shift Kerja</strong> di
                  bawah.
                </p>
                <Row className="g-3">
                  <Col sm={4}>
                    <Form.Label>Jam Masuk *</Form.Label>
                    <Form.Control
                      type="time"
                      value={form.workStart}
                      onChange={(e) => ubah('workStart', e.target.value)}
                      required
                    />
                  </Col>
                  <Col sm={4}>
                    <Form.Label>Jam Pulang *</Form.Label>
                    <Form.Control
                      type="time"
                      value={form.workEnd}
                      onChange={(e) => ubah('workEnd', e.target.value)}
                      required
                    />
                  </Col>
                  <Col sm={4}>
                    <Form.Label>Batas Early *</Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        min={0}
                        max={600}
                        value={form.earlyMinutes}
                        onChange={(e) => ubah('earlyMinutes', e.target.value)}
                        required
                      />
                      <InputGroup.Text>menit</InputGroup.Text>
                    </InputGroup>
                    <Form.Text>Default 60 menit (1 jam) sebelum jadwal.</Form.Text>
                  </Col>

                  <Col sm={4}>
                    <Form.Label>
                      <Coffee size={14} className="me-1" />
                      Jam Istirahat *
                    </Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        min={0}
                        max={480}
                        value={form.breakMinutes}
                        onChange={(e) => ubah('breakMinutes', e.target.value)}
                        required
                      />
                      <InputGroup.Text>menit</InputGroup.Text>
                    </InputGroup>
                    <Form.Text>Default 60 menit. Jam kerja di report = jam dalam shift − istirahat.</Form.Text>
                  </Col>

                  <Col xs={12}>
                    <Form.Label>Hari Kerja</Form.Label>
                    <div className="d-flex flex-wrap gap-3">
                      {PILIHAN_HARI.map((hari) => (
                        <Form.Check
                          key={hari.value}
                          type="switch"
                          id={`hari-${hari.value}`}
                          label={hari.label}
                          checked={form.workDays.includes(hari.value)}
                          onChange={() => toggleHari(hari.value)}
                        />
                      ))}
                    </div>
                    <Form.Text>
                      Hari di luar hari kerja tidak dihitung "tidak hadir", tapi karyawan tetap bisa absen. Untuk
                      mengunci absen, tambahkan tanggal di menu <a href="#/libur">Hari Libur</a>.
                    </Form.Text>
                  </Col>
                </Row>
              </Card>

              <div>
                <Button type="submit" size="lg" disabled={saving}>
                  <Save size={18} /> {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
              </div>
            </Col>

            {/* Pratinjau aturan status */}
            <Col lg={4}>
              <Card body className="position-sticky" style={{ top: 16 }}>
                <div className="fw-bold mb-3">Aturan Status Absen</div>
                <div className="small text-secondary mb-3">
                  Contoh untuk jam kerja default. Untuk karyawan dengan shift, jadwal mengikuti jam shift-nya.
                </div>
                <AturanStatus judul="Absen Masuk" jam={form.workStart} earlyMinutes={form.earlyMinutes} />
                <AturanStatus judul="Absen Pulang" jam={form.workEnd} earlyMinutes={form.earlyMinutes} />
                <div className="fw-bold mb-2 mt-4">Jam Kerja & Overtime</div>
                <ul className="small text-secondary ps-3 mb-3">
                  <li>
                    Jam kerja dihitung di dalam jadwal shift (jam mulai − jam selesai), dikurangi istirahat (
                    {form.breakMinutes || 0} menit). Datang lebih awal tidak menambah jam kerja.
                  </li>
                  <li>Overtime = jam pulang − jam selesai shift (jika pulang lewat jam selesai).</li>
                  <li>Lupa absen pulang sampai harinya lewat: jam pulang dianggap 24:00.</li>
                </ul>
                <div className="small text-secondary">
                  Status & jadwal dicatat saat karyawan absen. Mengubah jam kerja / shift tidak mengubah absen yang
                  sudah tercatat.
                </div>
              </Card>
            </Col>
          </Row>
        </Form>
      )}

      {/* Shift kerja (disimpan terpisah dari form company) */}
      <Card className="mt-3">
        <Card.Body>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="card-title-flex mb-0">
              <span className="icon-box">
                <Clock size={18} />
              </span>
              Shift Kerja
            </h2>
            <Button
              onClick={() => {
                setShiftError('');
                setShiftForm({ ...SHIFT_KOSONG });
              }}
            >
              <Plus size={16} /> Tambah Shift
            </Button>
          </div>
          <p className="small text-secondary">
            Pilih shift setiap karyawan di menu <a href="#/karyawan">Karyawan</a>. Shift yang jam selesainya lebih
            kecil dari jam mulai (contoh 23:00 - 07:00) otomatis dianggap pulang besok paginya.
          </p>
          {!shifts ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" />
            </div>
          ) : (
            <AgGridReact
              {...gridProps}
              rowData={shifts}
              columnDefs={shiftColumns}
              pagination={false}
              overlayNoRowsTemplate="Belum ada shift. Semua karyawan memakai jam kerja default."
            />
          )}
        </Card.Body>
      </Card>

      {/* Modal tambah / edit shift */}
      <Modal show={Boolean(shiftForm)} onHide={() => setShiftForm(null)} centered>
        <Form onSubmit={simpanShift}>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5">{shiftForm?.id ? 'Edit Shift' : 'Tambah Shift'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {shiftError && <Alert variant="danger">{shiftError}</Alert>}
            {shiftForm && (
              <Row className="g-3">
                <Col xs={12}>
                  <Form.Label>Nama Shift *</Form.Label>
                  <Form.Control
                    value={shiftForm.name}
                    onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                    placeholder="contoh: Shift 1"
                    required
                  />
                </Col>
                <Col xs={6}>
                  <Form.Label>Jam Mulai *</Form.Label>
                  <Form.Control
                    type="time"
                    value={shiftForm.startTime}
                    onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                    required
                  />
                </Col>
                <Col xs={6}>
                  <Form.Label>Jam Selesai *</Form.Label>
                  <Form.Control
                    type="time"
                    value={shiftForm.endTime}
                    onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                    required
                  />
                </Col>
                <Col xs={12} className="small text-secondary">
                  Lama shift: <strong>{formatMenit(lamaShift(shiftForm.startTime, shiftForm.endTime))}</strong>
                  {lewatTengahMalam(shiftForm.startTime, shiftForm.endTime) && (
                    <> · lewat tengah malam (pulang besok paginya)</>
                  )}
                  {shiftForm.id && <div className="mt-1">Perubahan berlaku untuk absen berikutnya.</div>}
                </Col>
              </Row>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" onClick={() => setShiftForm(null)}>
              Batal
            </Button>
            <Button type="submit" disabled={savingShift}>
              {savingShift ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Konfirmasi hapus shift */}
      <Modal show={Boolean(hapusShift)} onHide={() => setHapusShift(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">Hapus Shift</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Hapus <strong>{hapusShift?.name}</strong> ({hapusShift?.startTime} - {hapusShift?.endTime})? Riwayat absen
          tetap tersimpan.
          {hapusShift?.jumlahKaryawan > 0 && (
            <Alert variant="warning" className="mt-3 mb-0">
              Shift ini masih dipakai {hapusShift.jumlahKaryawan} karyawan. Pindahkan dulu karyawannya ke shift lain.
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={() => setHapusShift(null)}>
            Batal
          </Button>
          <Button variant="danger" onClick={hapus} disabled={hapusShift?.jumlahKaryawan > 0}>
            Hapus
          </Button>
        </Modal.Footer>
      </Modal>
    </Layout>
  );
}
