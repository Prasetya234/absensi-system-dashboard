import { useEffect, useMemo, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import { KeyRound, Pencil, Plus, Search, ShieldCheck, Users } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { formatTanggalSingkat, getInisial, getToday } from '../utils/format';

// Halaman ini dipakai untuk 2 menu: Karyawan (#/karyawan) dan Admin (#/admin)
const HALAMAN = {
  karyawan: {
    role: 'employee',
    judul: 'Karyawan',
    subtitle: 'Karyawan yang absen lewat aplikasi mobile.',
    icon: Users,
  },
  admin: {
    role: 'admin',
    judul: 'Admin',
    subtitle: 'Akun admin yang bisa login ke dashboard web.',
    icon: ShieldCheck,
  },
};

const FORM_KOSONG = {
  nik: '',
  name: '',
  email: '',
  phone: '',
  position: '',
  department: '',
  role: 'employee',
  password: '',
  joinDate: '',
  leaveDate: '',
  shiftId: '', // kosong = jam kerja default company
};

// Status masa kerja berdasarkan tanggal bergabung & keluar
function statusKerja(data) {
  const today = getToday();
  if (data.leaveDate && data.leaveDate < today) return 'keluar';
  if (data.joinDate && data.joinDate > today) return 'belum';
  return 'aktif';
}

const STATUS_KERJA = {
  aktif: { label: 'Aktif', className: 'status-approved' },
  keluar: { label: 'Sudah Keluar', className: 'status-rejected' },
  belum: { label: 'Belum Mulai', className: 'status-pending' },
};

const FILTER_KERJA = [
  { key: 'aktif', label: 'Aktif' },
  { key: 'keluar', label: 'Sudah Keluar' },
  { key: '', label: 'Semua' },
];

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

function Field({ label, children, md = 6 }) {
  return (
    <Col md={md}>
      <Form.Group>
        <Form.Label>{label}</Form.Label>
        {children}
      </Form.Group>
    </Col>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function EmployeesPage({ user, page, onLogout }) {
  const cfg = HALAMAN[page] || HALAMAN.karyawan;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterKerja, setFilterKerja] = useState('aktif');
  const [notif, setNotif] = useState(null); // { variant, text }
  const [shifts, setShifts] = useState([]);
  const pakaiShift = cfg.role === 'employee'; // shift hanya untuk karyawan
  const company = user.Company || {};
  const labelDefault = `Jam kerja default (${company.workStart || '-'} - ${company.workEnd || '-'})`;

  // Modal tambah / edit
  const [form, setForm] = useState(null); // null = modal tertutup
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal reset password
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const res = await api.get('/admin/employees', { params: { role: cfg.role } });
      setRows(res.data.data);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    if (pakaiShift) {
      api
        .get('/admin/shifts')
        .then((res) => setShifts(res.data.data))
        .catch(() => setShifts([]));
    }
  }, []);

  function bukaTambah() {
    setForm({ ...FORM_KOSONG, role: cfg.role, joinDate: getToday() });
    setFormError('');
  }

  function bukaEdit(data) {
    setForm({
      ...FORM_KOSONG,
      ...data,
      phone: data.phone || '',
      position: data.position || '',
      department: data.department || '',
      joinDate: data.joinDate || '',
      leaveDate: data.leaveDate || '',
      shiftId: data.shiftId || '',
      password: '',
    });
    setFormError('');
  }

  function ubah(field, value) {
    setForm((lama) => ({ ...lama, [field]: value }));
  }

  async function simpan(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = form.id
        ? await api.put(`/admin/employees/${form.id}`, form)
        : await api.post('/admin/employees', form);
      const pindah = form.id && form.role !== cfg.role; // role diubah -> pindah ke halaman lain
      setForm(null);
      setNotif({
        variant: 'success',
        text: pindah
          ? `${res.data.message}. Akun dipindahkan ke menu ${form.role === 'admin' ? 'Admin' : 'Karyawan'}.`
          : res.data.message,
      });
      loadData();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    try {
      const res = await api.put(`/admin/employees/${resetTarget.id}/password`, { password: newPassword });
      setNotif({ variant: 'success', text: res.data.message });
      setResetTarget(null);
    } catch (err) {
      setFormError(getErrorMessage(err));
    }
  }

  const departments = useMemo(
    () => [...new Set(rows.map((row) => row.department).filter(Boolean))].sort(),
    [rows]
  );

  const columnDefs = useMemo(
    () => [
      { field: 'nik', headerName: 'NIK', minWidth: 100, flex: 0.7 },
      {
        field: 'name',
        headerName: 'Nama',
        minWidth: 200,
        flex: 1.4,
        cellRenderer: ({ data }) => (
          <div className="grid-person">
            <div className="avatar">{getInisial(data.name)}</div>
            <span className="fw-semibold">{data.name}</span>
            {data.id === user.id && <Badge bg="primary">Anda</Badge>}
          </div>
        ),
      },
      ...(pakaiShift
        ? [
            {
              headerName: 'Shift',
              colId: 'shift',
              minWidth: 160,
              valueGetter: ({ data }) => (data.Shift ? data.Shift.name : 'Default'),
              cellRenderer: ({ data }) =>
                data.Shift ? (
                  <span>
                    <span className="fw-semibold">{data.Shift.name}</span>{' '}
                    <span className="text-secondary small">
                      {data.Shift.startTime}-{data.Shift.endTime}
                    </span>
                  </span>
                ) : (
                  <span className="text-secondary">Default</span>
                ),
            },
          ]
        : []),
      {
        field: 'joinDate',
        headerName: 'Tgl Bergabung',
        minWidth: 125,
        valueFormatter: ({ value }) => (value ? formatTanggalSingkat(value) : '-'),
      },
      {
        field: 'leaveDate',
        headerName: 'Tgl Keluar',
        minWidth: 115,
        valueFormatter: ({ value }) => (value ? formatTanggalSingkat(value) : '-'),
      },
      {
        headerName: 'Status',
        colId: 'statusKerja',
        minWidth: 120,
        valueGetter: ({ data }) => STATUS_KERJA[statusKerja(data)].label,
        cellRenderer: ({ data }) => {
          const s = STATUS_KERJA[statusKerja(data)];
          return <span className={`status ${s.className}`}>{s.label}</span>;
        },
      },
      { field: 'email', headerName: 'Email', minWidth: 180 },
      { field: 'phone', headerName: 'Telepon', minWidth: 130 },
      { field: 'position', headerName: 'Jabatan', minWidth: 130 },
      { field: 'department', headerName: 'Departemen', minWidth: 160 },
      {
        headerName: 'Aksi',
        colId: 'aksi',
        pinned: 'right', // selalu terlihat di kanan
        sortable: false,
        filter: false,
        minWidth: 200,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            <Button size="sm" variant="outline-primary" onClick={() => bukaEdit(data)}>
              <Pencil size={13} /> Edit
            </Button>
            <Button
              size="sm"
              variant="outline-secondary"
              onClick={() => {
                setResetTarget(data);
                setNewPassword('');
                setFormError('');
              }}
            >
              <KeyRound size={13} /> Password
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  const editDiriSendiri = form?.id === user.id;

  // Baris sesuai filter status kerja ("Belum Mulai" ikut tampil di filter Aktif)
  const tampil = rows.filter((row) => {
    if (!filterKerja) return true;
    const status = statusKerja(row);
    return filterKerja === 'aktif' ? status !== 'keluar' : status === filterKerja;
  });

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title={cfg.judul}
      subtitle={`${cfg.subtitle} ${user.Company?.name}.`}
      actions={
        <Button onClick={bukaTambah}>
          <Plus size={16} /> Tambah {cfg.judul}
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
              <cfg.icon size={18} />
            </span>
            Daftar {cfg.judul}
          </h2>
          <InputGroup style={{ maxWidth: 280 }}>
            <InputGroup.Text className="bg-white">
              <Search size={16} />
            </InputGroup.Text>
            <Form.Control placeholder="Cari..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </InputGroup>
        </div>

        <ButtonGroup className="mb-3">
          {FILTER_KERJA.map((item) => (
            <Button
              key={item.key}
              variant={filterKerja === item.key ? 'primary' : 'outline-secondary'}
              onClick={() => setFilterKerja(item.key)}
            >
              {item.label} ({item.key ? rows.filter((row) => statusKerja(row) === item.key).length : rows.length})
            </Button>
          ))}
        </ButtonGroup>

        <AgGridReact
          {...gridProps}
          rowData={tampil}
          columnDefs={columnDefs}
          quickFilterText={search}
          loading={loading}
          rowHeight={52}
        />
      </Card>

      {/* Modal tambah / edit karyawan */}
      <Modal show={Boolean(form)} onHide={() => setForm(null)} size="lg" centered>
        <Form onSubmit={simpan}>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5">
              {form?.id ? 'Edit' : 'Tambah'} {cfg.judul}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {form && (
              <Row className="g-3">
                <Field label="NIK *">
                  <Form.Control value={form.nik} onChange={(e) => ubah('nik', e.target.value)} required />
                </Field>
                <Field label="Nama Lengkap *">
                  <Form.Control value={form.name} onChange={(e) => ubah('name', e.target.value)} required />
                </Field>
                <Field label="Email *">
                  <Form.Control type="email" value={form.email} onChange={(e) => ubah('email', e.target.value)} required />
                </Field>
                <Field label="No. Telepon">
                  <Form.Control value={form.phone} onChange={(e) => ubah('phone', e.target.value)} />
                </Field>
                <Field label="Jabatan">
                  <Form.Control value={form.position} onChange={(e) => ubah('position', e.target.value)} />
                </Field>
                <Field label="Departemen">
                  <Form.Control
                    value={form.department}
                    onChange={(e) => ubah('department', e.target.value)}
                    list="daftar-departemen"
                  />
                  <datalist id="daftar-departemen">
                    {departments.map((dept) => (
                      <option key={dept} value={dept} />
                    ))}
                  </datalist>
                </Field>
                {pakaiShift && form.role === 'employee' && (
                  <Field label="Shift">
                    <Form.Select value={form.shiftId} onChange={(e) => ubah('shiftId', e.target.value)}>
                      <option value="">{labelDefault}</option>
                      {shifts.map((shift) => (
                        <option key={shift.id} value={shift.id}>
                          {shift.name} ({shift.startTime} - {shift.endTime})
                        </option>
                      ))}
                    </Form.Select>
                    <Form.Text>
                      Kelola daftar shift di menu <a href="#/company">Company & Jam Kerja</a>.
                    </Form.Text>
                  </Field>
                )}
                {/* Role hanya bisa diubah saat edit (memindahkan akun ke menu Karyawan / Admin) */}
                {form.id && (
                  <Field label="Role">
                    <Form.Select value={form.role} onChange={(e) => ubah('role', e.target.value)} disabled={editDiriSendiri}>
                      <option value="employee">Karyawan (aplikasi mobile)</option>
                      <option value="admin">Admin (dashboard web)</option>
                    </Form.Select>
                    <Form.Text>
                      {editDiriSendiri
                        ? 'Role akun Anda sendiri tidak bisa diubah.'
                        : 'Mengubah role akan memindahkan akun ke menu Karyawan / Admin.'}
                    </Form.Text>
                  </Field>
                )}
                <Field label="Tanggal Bergabung *">
                  <Form.Control
                    type="date"
                    value={form.joinDate}
                    onChange={(e) => ubah('joinDate', e.target.value)}
                    required
                  />
                </Field>
                <Field label="Tanggal Keluar">
                  <Form.Control
                    type="date"
                    value={form.leaveDate}
                    min={form.joinDate || undefined}
                    onChange={(e) => ubah('leaveDate', e.target.value)}
                  />
                  <Form.Text>
                    Kosongkan jika masih bekerja. Setelah tanggal ini akun tidak bisa login{cfg.role === 'employee' ? ' & absen' : ''}.
                  </Form.Text>
                </Field>
                {!form.id && (
                  <Field label="Password *">
                    <Form.Control
                      type="password"
                      value={form.password}
                      onChange={(e) => ubah('password', e.target.value)}
                      minLength={6}
                      required
                    />
                    <Form.Text>Minimal 6 karakter.</Form.Text>
                  </Field>
                )}
              </Row>
            )}
            {formError && (
              <Alert variant="danger" className="mt-3 mb-0">
                {formError}
              </Alert>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" onClick={() => setForm(null)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Modal reset password */}
      <Modal show={Boolean(resetTarget)} onHide={() => setResetTarget(null)} centered>
        <Form onSubmit={resetPassword}>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5">Reset Password</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <p>
              Password baru untuk <strong>{resetTarget?.name}</strong> ({resetTarget?.nik}):
            </p>
            <Form.Control
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              minLength={6}
              required
              autoFocus
            />
            {formError && (
              <Alert variant="danger" className="mt-3 mb-0">
                {formError}
              </Alert>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="light" onClick={() => setResetTarget(null)}>
              Batal
            </Button>
            <Button type="submit">Simpan Password</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Layout>
  );
}
