import { useEffect, useState } from 'react';
import { Button, Nav, Offcanvas } from 'react-bootstrap';
import {
  Building2,
  CalendarOff,
  Coffee,
  FileBarChart,
  FileText,
  Fingerprint,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Receipt,
  ShieldCheck,
  TimerOff,
  Users,
} from 'lucide-react';
import api from '../api';
import { getInisial } from '../utils/format';

// Kerangka halaman admin: sidebar + judul halaman.
// Dipakai semua halaman agar menu tidak ditulis berulang.

export const MENU = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Utama' },
  { key: 'report', label: 'Report Absensi', icon: FileBarChart, group: 'Utama' },
  { key: 'overtime', label: 'Set Tidak Overtime', icon: TimerOff, group: 'Utama' },
  { key: 'izin', label: 'Izin Tidak Masuk', icon: FileText, group: 'Pengajuan', countKey: 'leaves' },
  { key: 'reimburse', label: 'Reimburse', icon: Receipt, group: 'Pengajuan', countKey: 'rembuse' },
  { key: 'non-stop', label: 'Non Stop', icon: Coffee, group: 'Pengajuan', countKey: 'nonStop' },
  { key: 'karyawan', label: 'Karyawan', icon: Users, group: 'Master Data' },
  { key: 'admin', label: 'Admin', icon: ShieldCheck, group: 'Master Data' },
  { key: 'lokasi', label: 'Lokasi Absen', icon: MapPin, group: 'Master Data' },
  { key: 'libur', label: 'Hari Libur', icon: CalendarOff, group: 'Master Data' },
  { key: 'company', label: 'Company & Jam Kerja', icon: Building2, group: 'Pengaturan' },
];

export default function Layout({ user, page, title, subtitle, actions, onLogout, children }) {
  const [showMenu, setShowMenu] = useState(false);
  const [counts, setCounts] = useState({}); // jumlah pengajuan yang menunggu
  const groups = [...new Set(MENU.map((item) => item.group))];

  // Ambil jumlah pengajuan menunggu. Halaman lain bisa memicu ulang dengan:
  // window.dispatchEvent(new Event('pending-changed'))
  useEffect(() => {
    const muat = () =>
      api
        .get('/admin/pending-counts')
        .then((res) => setCounts(res.data.data))
        .catch(() => {});
    muat();
    window.addEventListener('pending-changed', muat);
    return () => window.removeEventListener('pending-changed', muat);
  }, []);

  return (
    <div className="layout">
      {/* Sidebar: tampil tetap di layar besar, jadi menu geser di HP/tablet */}
      <Offcanvas show={showMenu} onHide={() => setShowMenu(false)} responsive="lg" className="sidebar">
        <Offcanvas.Header closeButton className="d-lg-none" />
        <Offcanvas.Body className="d-flex flex-column p-3">
          <div className="sidebar-company">
            <div className="brand-logo">
              <Fingerprint size={18} />
            </div>
            <div className="text-truncate">
              <div className="fw-bold text-truncate">{user.Company?.name}</div>
              <div className="small text-secondary text-truncate">{user.Company?.address}</div>
            </div>
          </div>

          {groups.map((group) => (
            <div key={group}>
              <div className="sidebar-section">{group}</div>
              <Nav variant="pills" className="flex-column gap-1">
                {MENU.filter((item) => item.group === group).map((item) => (
                  <Nav.Link
                    key={item.key}
                    href={`#/${item.key}`}
                    active={page === item.key}
                    onClick={() => setShowMenu(false)}
                    className="sidebar-link"
                  >
                    <item.icon size={18} />
                    {item.label}
                    {item.countKey && counts[item.countKey] > 0 && (
                      <span className="menu-count">{counts[item.countKey]}</span>
                    )}
                  </Nav.Link>
                ))}
              </Nav>
            </div>
          ))}

          <Nav variant="pills" className="flex-column mt-2">
            <Nav.Link as="button" onClick={onLogout} className="sidebar-link text-danger">
              <LogOut size={18} />
              Logout
            </Nav.Link>
          </Nav>

          <div className="sidebar-user mt-auto">
            <div className="avatar">{getInisial(user.name)}</div>
            <div className="text-truncate">
              <div className="fw-semibold text-truncate">{user.name}</div>
              <div className="small text-secondary">{user.position || 'Admin'}</div>
            </div>
          </div>
        </Offcanvas.Body>
      </Offcanvas>

      <main className="main">
        <header className="page-header">
          <div className="d-flex gap-2 align-items-start">
            <Button variant="light" className="d-lg-none border" onClick={() => setShowMenu(true)}>
              <Menu size={18} />
            </Button>
            <div>
              <h1 className="page-title">{title}</h1>
              {subtitle && <p className="text-secondary mb-0">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="d-flex flex-wrap gap-2 align-items-center">{actions}</div>}
        </header>

        {children}
      </main>
    </div>
  );
}
