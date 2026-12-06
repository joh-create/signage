import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAsync } from '../hooks';

import type { UserRole } from '../types';

interface NavItem { to: string; label: string; icon: string; end?: boolean; roles?: UserRole[]; badge?: 'approvals' }

const STAFF_NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: '◧', end: true },
  { to: '/approvals', label: 'Approvals', icon: '✓', badge: 'approvals' },
  { to: '/leads', label: 'Leads', icon: '✦' },
  { to: '/screens', label: 'Screens', icon: '▭' },
  { to: '/advertisers', label: 'Advertisers', icon: '★' },
  { to: '/team', label: 'Team', icon: '👥', roles: ['admin', 'manager'] },
  { to: '/reports', label: 'Reports', icon: '▤' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

/** The client portal: an advertiser's own ads and their analytics. */
const CLIENT_NAV: NavItem[] = [
  { to: '/', label: 'My ads', icon: '▣', end: true },
  { to: '/analytics', label: 'Analytics', icon: '▤' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const isClient = user?.role === 'client';

  // Close the mobile drawer on navigation.
  useEffect(() => setOpen(false), [location.pathname]);

  // Ads waiting for review (staff only), refreshed on navigation and every minute.
  const pending = useAsync(
    () =>
      isClient
        ? Promise.resolve(0)
        : Promise.all([api.ads({ review: 'pending' }), api.signups('pending')]).then(([a, s]) => a.items.length + s.items.length),
    [isClient, location.pathname],
    60_000,
  );

  const brand = isClient ? 'Advertiser portal' : 'Signage Admin';
  const nav = (isClient ? CLIENT_NAV : STAFF_NAV).filter((n) => !n.roles || (user && n.roles.includes(user.role)));

  return (
    <div className={`layout ${open ? 'nav-open' : ''}`}>
      <header className="topbar">
        <button className="icon-btn hamburger" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">☰</button>
        <span className="brand">{brand}</span>
      </header>
      <aside className="sidebar">
        <div className="brand sidebar-brand">{brand}</div>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden>{n.icon}</span>
              {n.label}
              {n.badge === 'approvals' && !!pending.data && <span className="nav-badge">{pending.data}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="small">{user?.name}</div>
          <div className="muted small">{user?.email}{isClient ? '' : ` · ${user?.role}`}</div>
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
