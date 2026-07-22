import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function IconDashboard() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" />
      <rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" />
    </svg>
  );
}
function IconCustomers() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
function IconProducts() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="M3.3 7 12 12l8.7-5" /><path d="M12 22V12" />
    </svg>
  );
}
function IconChallans() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" /><path d="M9 15h6" /><path d="M9 11h2" />
    </svg>
  );
}
function IconLogout() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const pageTitle: Record<string, string> = {
    '/': 'Dashboard',
    '/customers': 'Customers',
    '/products': 'Products & Inventory',
    '/challans': 'Sales Challans',
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="mark">Manifest 04</span>
          <h2>ERP + CRM Portal</h2>
        </div>
        <span className="role-badge">{user?.role}</span>
        <nav>
          <NavLink to="/" end><IconDashboard /> Dashboard</NavLink>
          <NavLink to="/customers"><IconCustomers /> Customers</NavLink>
          <NavLink to="/products"><IconProducts /> Products &amp; Inventory</NavLink>
          <NavLink to="/challans"><IconChallans /> Sales Challans</NavLink>
        </nav>
        <div className="foot">v1.0 · Internal Use Only</div>
      </aside>
      <div className="main">
        <div className="topbar">
          <h1>Operations Portal</h1>
          <div className="user-chip">
            <span className="user-name">{user?.name}</span>
            <button className="btn secondary" onClick={handleLogout}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <IconLogout /> Log out
              </span>
            </button>
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
