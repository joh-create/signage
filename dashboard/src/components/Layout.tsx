import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth';

import type { Role } from '../types';

const NAV: { to: string; label: string; icon: string; end?: boolean; roles?: Role[] }[] = [
  { to: '/', label: 'Overview', icon: '◧', end: true },
  { to: '/leads', label: 'Leads', icon: '✦' },
  { to: '/screens', label: 'Screens', icon: '▭' },
  { to: '/advertisers', label: 'Advertisers', icon: '★' },
  { to: '/team', label: 'Team', icon: '👥', roles: ['admin', 'manager'] },
  { to: '/reports', label: 'Reports', icon: '▤' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  // Close the mobile drawer on navigation.
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className={`layout ${open ? 'nav-open' : ''}`}>
      <header className="topbar">
        <button className="icon-btn hamburger" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">☰</button>
        <span className="brand">Signage Admin</span>
      </header>
      <aside className="sidebar">
        <div className="brand sidebar-brand">Signage Admin</div>
        <nav>
          {NAV.filter((n) => !n.roles || (user && n.roles.includes(user.role))).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden>{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="small">{user?.name}</div>
          <div className="muted small">{user?.email} · {user?.role}</div>
          <button className="btn btn-sm" onClick={logout}>Log out</button>
        </div>
      </aside>
      <div className="backdrop" onClick={() => setOpen(false)} />
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
