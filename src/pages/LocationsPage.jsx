import { useEffect, useMemo, useState } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { Alert, Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { Crosshair, ExternalLink, Link2, MapPin, Minus, Pencil, Plus, Trash2 } from 'lucide-react';

import Layout from '../components/Layout';
import api, { getErrorMessage } from '../api';
import { gridProps } from '../grid';
import { getEmbedUrl, getMapsUrl, meterPerPiksel, parseCoordinates, zoomUntukRadius } from '../utils/maps';

const RADIUS_MAKS = 2000; // meter (sesuai batas backend)

const FORM_KOSONG = { name: '', address: '', latitude: '', longitude: '', radius: 100, isActive: true };

// =====================================================================
// Komponen kecil khusus halaman ini
// =====================================================================

// Peta Google Maps (embed gratis, tanpa API key) + lingkaran radius absen.
// Embed Google Maps tidak bisa diberi gambar, jadi lingkaran digambar DI ATAS peta:
//   jari-jari (piksel) = radius (meter) / meter per piksel pada zoom & latitude tsb.
// Peta dikunci (tidak bisa digeser / di-scroll) agar lingkaran tetap akurat; zoom lewat tombol + / −.
function PetaGoogle({ latitude, longitude, radius, height = 360 }) {
  const [zoomManual, setZoomManual] = useState(null);
  const valid = latitude !== '' && longitude !== '' && !Number.isNaN(Number(latitude)) && !Number.isNaN(Number(longitude));

  // Lokasi berubah -> kembali ke zoom otomatis
  useEffect(() => setZoomManual(null), [latitude, longitude]);

  if (!valid) {
    return (
      <div className="map-frame d-flex align-items-center justify-content-center text-secondary" style={{ height }}>
        Isi koordinat untuk melihat peta
      </div>
    );
  }

  const meter = Number(radius) || 0;
  const zoomOtomatis = zoomUntukRadius(latitude, meter || 50, height * 0.38);
  const zoom = zoomManual ?? zoomOtomatis;
  const jariJari = meter / meterPerPiksel(latitude, zoom); // piksel

  return (
    <div className="map-wrap" style={{ height }}>
      <iframe
        title="Peta lokasi"
        className="map-frame"
        style={{ height }}
        src={getEmbedUrl(latitude, longitude, zoom)}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        tabIndex={-1}
      />
      {/* Penutup agar peta tidak bisa digeser (lingkaran selalu di tengah) */}
      <div className="map-lock" />
      {meter > 0 && (
        <div className="map-radius" style={{ width: jariJari * 2, height: jariJari * 2 }}>
          <span className="map-radius-label">{meter} m</span>
        </div>
      )}
      <div className="map-zoom">
        <Button size="sm" variant="light" onClick={() => setZoomManual(Math.min(20, zoom + 1))} title="Perbesar">
          <Plus size={14} />
        </Button>
        <Button size="sm" variant="light" onClick={() => setZoomManual(Math.max(3, zoom - 1))} title="Perkecil">
          <Minus size={14} />
        </Button>
      </div>
    </div>
  );
}

// Langkah mengambil koordinat dari Google Maps
function PanduanMaps() {
  return (
    <ol className="small text-secondary ps-3 mb-0">
      <li>
        Buka{' '}
        <a href="https://www.google.com/maps" target="_blank" rel="noreferrer">
          Google Maps
        </a>{' '}
        dan cari lokasi kantor.
      </li>
      <li>
        <strong>Cara 1:</strong> klik kanan tepat di titik kantor → klik angka koordinat paling atas (otomatis
        tersalin).
      </li>
      <li>
        <strong>Cara 2:</strong> klik tempatnya → <em>Bagikan</em> → <em>Salin link</em>, atau salin alamat dari
        address bar.
      </li>
      <li>Tempel di kolom di atas lalu klik "Ambil Koordinat".</li>
    </ol>
  );
}

// =====================================================================
// Halaman
// =====================================================================

export default function LocationsPage({ user, page, onLogout }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // lokasi yang dipratinjau di peta
  const [notif, setNotif] = useState(null);

  const [form, setForm] = useState(null); // null = modal tertutup
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [linkMaps, setLinkMaps] = useState('');
  const [mencari, setMencari] = useState(false);
  const [preview, setPreview] = useState({ latitude: '', longitude: '' }); // peta di modal

  const [hapusTarget, setHapusTarget] = useState(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await api.get('/admin/locations');
      setRows(res.data.data);
      setSelected((lama) => res.data.data.find((item) => item.id === lama?.id) || res.data.data[0] || null);
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Peta di modal diperbarui 0,6 detik setelah koordinat berhenti diketik
  useEffect(() => {
    if (!form) return undefined;
    const timer = setTimeout(() => setPreview({ latitude: form.latitude, longitude: form.longitude }), 600);
    return () => clearTimeout(timer);
  }, [form?.latitude, form?.longitude]);

  function bukaForm(data) {
    const isi = data ? { ...FORM_KOSONG, ...data, address: data.address || '' } : { ...FORM_KOSONG };
    setForm(isi);
    setPreview({ latitude: isi.latitude, longitude: isi.longitude });
    setLinkMaps('');
    setFormError('');
  }

  function ubah(field, value) {
    setForm((lama) => ({ ...lama, [field]: value }));
  }

  function pakaiKoordinat({ latitude, longitude }) {
    const lat = Number(latitude.toFixed(7));
    const lng = Number(longitude.toFixed(7));
    setForm((lama) => ({ ...lama, latitude: lat, longitude: lng }));
    setPreview({ latitude: lat, longitude: lng });
  }

  // Ambil koordinat dari link / teks Google Maps
  async function ambilKoordinat() {
    setFormError('');
    const langsung = parseCoordinates(linkMaps);
    if (langsung) {
      pakaiKoordinat(langsung);
      return;
    }
    // Link pendek (maps.app.goo.gl) dibuka oleh backend
    setMencari(true);
    try {
      const res = await api.post('/admin/locations/resolve-link', { url: linkMaps });
      pakaiKoordinat(res.data.data);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setMencari(false);
    }
  }

  // Pakai lokasi perangkat yang membuka dashboard
  function lokasiSaya() {
    if (!navigator.geolocation) {
      setFormError('Browser tidak mendukung lokasi');
      return;
    }
    setMencari(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pakaiKoordinat({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setMencari(false);
      },
      () => {
        setFormError('Tidak bisa mengambil lokasi. Izinkan akses lokasi di browser.');
        setMencari(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function simpan(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const body = { ...form, radius: Number(form.radius) };
      const res = form.id ? await api.put(`/admin/locations/${form.id}`, body) : await api.post('/admin/locations', body);
      setNotif({ variant: 'success', text: res.data.message });
      setForm(null);
      loadData();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      const res = await api.delete(`/admin/locations/${hapusTarget.id}`);
      setNotif({ variant: 'success', text: res.data.message });
      setHapusTarget(null);
      loadData();
    } catch (err) {
      setNotif({ variant: 'danger', text: getErrorMessage(err) });
      setHapusTarget(null);
    }
  }

  const columnDefs = useMemo(
    () => [
      { field: 'name', headerName: 'Nama Lokasi', minWidth: 180, flex: 1.3, cellClass: 'fw-semibold' },
      { field: 'address', headerName: 'Alamat', minWidth: 150 },
      {
        headerName: 'Koordinat',
        colId: 'koordinat',
        minWidth: 190,
        valueGetter: ({ data }) => `${data.latitude}, ${data.longitude}`,
      },
      {
        field: 'radius',
        headerName: 'Radius',
        filter: 'agNumberColumnFilter',
        valueFormatter: ({ value }) => `${value} m`,
        minWidth: 100,
        flex: 0.6,
      },
      {
        field: 'isActive',
        headerName: 'Status',
        minWidth: 110,
        flex: 0.6,
        cellRenderer: ({ value }) => (value ? <Badge bg="success">Aktif</Badge> : <Badge bg="secondary">Nonaktif</Badge>),
        valueFormatter: ({ value }) => (value ? 'Aktif' : 'Nonaktif'),
      },
      {
        headerName: 'Aksi',
        colId: 'aksi',
        pinned: 'right', // selalu terlihat di kanan
        sortable: false,
        filter: false,
        minWidth: 170,
        cellRenderer: ({ data }) => (
          <div className="grid-actions">
            <Button size="sm" variant="outline-primary" onClick={() => bukaForm(data)}>
              <Pencil size={13} /> Edit
            </Button>
            <Button size="sm" variant="outline-danger" onClick={() => setHapusTarget(data)}>
              <Trash2 size={13} />
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <Layout
      user={user}
      page={page}
      onLogout={onLogout}
      title="Lokasi Absen"
      subtitle="Titik lokasi & radius yang diizinkan untuk absen. Karyawan harus berada di dalam radius."
      actions={
        <Button onClick={() => bukaForm(null)}>
          <Plus size={16} /> Tambah Lokasi
        </Button>
      }
    >
      {notif && (
        <Alert variant={notif.variant} dismissible onClose={() => setNotif(null)}>
          {notif.text}
        </Alert>
      )}

      <Row className="g-3">
        <Col xl={7}>
          <Card body>
            <h2 className="card-title-flex mb-3">
              <span className="icon-box">
                <MapPin size={18} />
              </span>
              Daftar Lokasi
            </h2>
            <AgGridReact
              {...gridProps}
              rowData={rows}
              columnDefs={columnDefs}
              loading={loading}
              rowHeight={48}
              rowSelection={{ mode: 'singleRow', checkboxes: false, enableClickSelection: true }}
              onRowClicked={({ data }) => setSelected(data)}
            />
            <div className="small text-secondary mt-2">Klik baris untuk melihat lokasi di peta.</div>
          </Card>
        </Col>

        <Col xl={5}>
          <Card body className="position-sticky" style={{ top: 16 }}>
            {selected ? (
              <>
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <div className="fw-bold">{selected.name}</div>
                    <div className="small text-secondary">
                      {selected.latitude}, {selected.longitude} · radius {selected.radius} m
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline-secondary"
                    href={getMapsUrl(selected.latitude, selected.longitude)}
                    target="_blank"
                  >
                    <ExternalLink size={13} /> Google Maps
                  </Button>
                </div>
                <PetaGoogle
                  latitude={selected.latitude}
                  longitude={selected.longitude}
                  radius={selected.radius}
                  height={420}
                />
              </>
            ) : (
              <div className="text-secondary text-center py-5">Belum ada lokasi</div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Modal tambah / edit lokasi */}
      <Modal show={Boolean(form)} onHide={() => setForm(null)} size="xl" centered>
        <Form onSubmit={simpan}>
          <Modal.Header closeButton>
            <Modal.Title className="fs-5">{form?.id ? 'Edit Lokasi' : 'Tambah Lokasi'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {form && (
              <Row className="g-4">
                <Col lg={5}>
                  <Form.Group className="mb-3">
                    <Form.Label>Nama Lokasi *</Form.Label>
                    <Form.Control value={form.name} onChange={(e) => ubah('name', e.target.value)} required />
                  </Form.Group>
                  <Form.Group className="mb-3">
                    <Form.Label>Alamat</Form.Label>
                    <Form.Control value={form.address} onChange={(e) => ubah('address', e.target.value)} />
                  </Form.Group>

                  <Card className="bg-light border-0 mb-3">
                    <Card.Body>
                      <Form.Label>Ambil dari Google Maps</Form.Label>
                      <InputGroup className="mb-2">
                        <InputGroup.Text className="bg-white">
                          <Link2 size={16} />
                        </InputGroup.Text>
                        <Form.Control
                          placeholder="Tempel link Google Maps / -6.97, 110.30"
                          value={linkMaps}
                          onChange={(e) => setLinkMaps(e.target.value)}
                        />
                        <Button variant="primary" onClick={ambilKoordinat} disabled={!linkMaps || mencari}>
                          {mencari ? <Spinner size="sm" /> : 'Ambil Koordinat'}
                        </Button>
                      </InputGroup>
                      <PanduanMaps />
                    </Card.Body>
                  </Card>

                  <Row className="g-2 mb-3">
                    <Col xs={6}>
                      <Form.Label>Latitude *</Form.Label>
                      <Form.Control
                        type="number"
                        step="any"
                        value={form.latitude}
                        onChange={(e) => ubah('latitude', e.target.value)}
                        required
                      />
                    </Col>
                    <Col xs={6}>
                      <Form.Label>Longitude *</Form.Label>
                      <Form.Control
                        type="number"
                        step="any"
                        value={form.longitude}
                        onChange={(e) => ubah('longitude', e.target.value)}
                        required
                      />
                    </Col>
                    <Col xs={12}>
                      <Button variant="outline-secondary" size="sm" onClick={lokasiSaya} disabled={mencari}>
                        <Crosshair size={14} /> Pakai lokasi saya sekarang
                      </Button>
                    </Col>
                  </Row>

                  <Form.Group className="mb-3">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <Form.Label className="mb-0">Radius</Form.Label>
                      <InputGroup size="sm" style={{ width: 150 }}>
                        <Form.Control
                          type="number"
                          min={10}
                          max={RADIUS_MAKS}
                          step={10}
                          value={form.radius}
                          onChange={(e) => ubah('radius', e.target.value)}
                          required
                        />
                        <InputGroup.Text>meter</InputGroup.Text>
                      </InputGroup>
                    </div>
                    <Form.Range
                      min={10}
                      max={RADIUS_MAKS}
                      step={10}
                      value={form.radius}
                      onChange={(e) => ubah('radius', e.target.value)}
                    />
                    <Form.Text>
                      Karyawan bisa absen jika berada dalam jarak ini dari titik lokasi (10 - {RADIUS_MAKS} meter).
                    </Form.Text>
                  </Form.Group>

                  <Form.Check
                    type="switch"
                    id="lokasi-aktif"
                    label="Lokasi aktif (bisa dipakai untuk absen)"
                    checked={form.isActive}
                    onChange={(e) => ubah('isActive', e.target.checked)}
                  />
                </Col>

                <Col lg={7}>
                  <PetaGoogle
                    latitude={preview.latitude}
                    longitude={preview.longitude}
                    radius={form.radius}
                    height={470}
                  />
                  {preview.latitude !== '' && (
                    <div className="d-flex justify-content-between align-items-center mt-2 small">
                      <span className="text-secondary">
                        Pastikan penanda merah tepat di lokasi kantor. Lingkaran ungu = area absen ({form.radius} m).
                      </span>
                      <a href={getMapsUrl(preview.latitude, preview.longitude)} target="_blank" rel="noreferrer">
                        Buka di Google Maps <ExternalLink size={12} />
                      </a>
                    </div>
                  )}
                </Col>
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
              {saving ? 'Menyimpan...' : 'Simpan Lokasi'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Konfirmasi hapus */}
      <Modal show={Boolean(hapusTarget)} onHide={() => setHapusTarget(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5">Hapus Lokasi</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Hapus lokasi <strong>{hapusTarget?.name}</strong>? Riwayat absen tetap tersimpan. Jika hanya ingin
          menonaktifkan sementara, gunakan Edit → matikan "Lokasi aktif".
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
