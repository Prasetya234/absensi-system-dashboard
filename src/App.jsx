import { useEffect, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import api, { setOnUnauthorized } from './api';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ReportPage from './pages/ReportPage';
import EmployeesPage from './pages/EmployeesPage';
import LocationsPage from './pages/LocationsPage';
import HolidaysPage from './pages/HolidaysPage';
import CompanyPage from './pages/CompanyPage';
import LeavesPage from './pages/LeavesPage';
import RembusePage from './pages/RembusePage';
import NonStopPage from './pages/NonStopPage';
import OvertimePage from './pages/OvertimePage';

// Daftar halaman. Alamat memakai hash, contoh: http://localhost:5173/#/report
const PAGES = {
  dashboard: DashboardPage,
  report: ReportPage,
  izin: LeavesPage,
  reimburse: RembusePage,
  'non-stop': NonStopPage,
  overtime: OvertimePage,
  karyawan: EmployeesPage,
  admin: EmployeesPage, // halaman yang sama, khusus akun admin
  lokasi: LocationsPage,
  libur: HolidaysPage,
  company: CompanyPage,
};

function getPageFromHash() {
  const key = window.location.hash.replace('#/', '');
  return PAGES[key] ? key : 'dashboard';
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(getPageFromHash());

  function logout() {
    localStorage.removeItem('admin_token');
    setUser(null);
  }

  async function login(nik, password) {
    const res = await api.post('/auth/login', { nik, password });
    if (res.data.data.role !== 'admin') {
      throw new Error('Akun ini bukan akun admin');
    }
    localStorage.setItem('admin_token', res.data.token);
    setUser(res.data.data);
  }

  // Ambil ulang data admin + company (misal setelah company diubah)
  async function refreshUser() {
    const res = await api.get('/user/profile');
    setUser(res.data.data);
  }

  // Ganti halaman saat hash di URL berubah
  useEffect(() => {
    const onHashChange = () => setPage(getPageFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Saat halaman dibuka: cek token yang tersimpan
  useEffect(() => {
    setOnUnauthorized(logout);
    const token = localStorage.getItem('admin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/user/profile')
      .then((res) => (res.data.data.role === 'admin' ? setUser(res.data.data) : logout()))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center vh-100">
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  if (!user) return <LoginPage onLogin={login} />;

  const Page = PAGES[page];
  return <Page key={page} user={user} page={page} onLogout={logout} refreshUser={refreshUser} />;
}
