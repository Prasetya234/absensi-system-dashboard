import { useState } from 'react';
import { Alert, Button, Col, Container, Form, InputGroup, Row } from 'react-bootstrap';
import { BarChart3, Camera, Eye, EyeOff, Fingerprint, MapPin } from 'lucide-react';
import { getErrorMessage } from '../api';

const FITUR = [
  { icon: Camera, text: 'Absen dengan foto selfie' },
  { icon: MapPin, text: 'Validasi lokasi sesuai radius kantor' },
  { icon: BarChart3, text: 'Report status Early / On Time / Late' },
];

export default function LoginPage({ onLogin }) {
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (!nik || !password) {
      setError('NIK dan password wajib diisi');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await onLogin(nik.trim(), password);
    } catch (err) {
      setError(err.response ? getErrorMessage(err) : err.message);
      setLoading(false);
    }
  }

  return (
    <Container fluid className="vh-100">
      <Row className="h-100">
        {/* Panel kiri: branding */}
        <Col lg={6} className="login-brand d-none d-lg-flex">
          <div className="brand-logo" style={{ width: 48, height: 48 }}>
            <Fingerprint size={24} />
          </div>
          <h1 className="fw-bold mt-4" style={{ fontSize: 34, lineHeight: 1.25 }}>
            Dashboard Admin
            <br />
            Aplikasi Absensi
          </h1>
          <p className="mt-3 mb-4" style={{ maxWidth: 420 }}>
            Pantau kehadiran karyawan perusahaan Anda dalam satu halaman.
          </p>
          {FITUR.map((item) => (
            <div key={item.text} className="d-flex align-items-center gap-3 mb-3">
              <span className="login-feature-icon">
                <item.icon size={18} />
              </span>
              {item.text}
            </div>
          ))}
        </Col>

        {/* Panel kanan: form */}
        <Col lg={6} className="d-flex align-items-center justify-content-center bg-white">
          <Form onSubmit={handleSubmit} style={{ width: '100%', maxWidth: 380 }}>
            <h2 className="fw-bold mb-1">Login</h2>
            <p className="text-secondary mb-4">Masuk menggunakan akun admin perusahaan.</p>

            <Form.Group className="mb-3" controlId="nik">
              <Form.Label>NIK / Username</Form.Label>
              <Form.Control
                size="lg"
                placeholder="Contoh: admin"
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                autoFocus
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="password">
              <Form.Label>Password</Form.Label>
              <InputGroup size="lg">
                <Form.Control
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button variant="outline-secondary" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </Button>
              </InputGroup>
            </Form.Group>

            {error && <Alert variant="danger">{error}</Alert>}

            <Button type="submit" size="lg" className="w-100 rounded-pill mt-2" disabled={loading}>
              {loading ? 'Memproses...' : 'Login'}
            </Button>
          </Form>
        </Col>
      </Row>
    </Container>
  );
}
