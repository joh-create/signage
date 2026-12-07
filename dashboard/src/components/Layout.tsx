import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3, ClipboardCheck, FileBarChart, Images, LayoutDashboard, LogOut, Menu, Monitor, PanelLeftClose,
  PanelLeftOpen, Settings, Sparkles, Store, Users, type LucideIcon,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAsync } from '../hooks';
import { BrandMark } from './common';
import type { UserRole } from '../types';

interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean; roles?: UserRole[]; badge?: 'approvals' }
interface NavGroup { label: string; items: NavItem[] }

const STAFF_NAV: NavGroup[] = [
  {
    label: 'Network',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/screens', label: 'Screens', icon: Monitor },
      { to: '/reports', label: 'Proof of Play', icon: FileBarChart },
    ],
  },
  {
    label: 'Advertising',
    items: [
      { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, badge: 'approvals' },
      { to: '/advertisers', label: 'Advertisers', icon: Store },
      { to: '/leads', label: 'Leads', icon: Sparkles },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/team', label: 'Team', icon: Users, roles: ['admin', 'manager'] },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

/** The client portal: an advertiser's own ads and their analytics. */
const CLIENT_NAV: NavGroup[] = [
  {
    label: 'Advertising',
    items: [
      { to: '/', label: 'My ads', icon: Images, end: true },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
];

const COLLAPSE_KEY = 'elb.sidebar.collapsed';

const initials = (name?: string | null) =>
  (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  const isClient = user?.role === 'client';

  // Close the mobile drawer on navigation and move focus to the new page for screen readers.
  useEffect(() => {
    setOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });

  // Ads + signups waiting for review (staff only), refreshed on navigation and every minute.
  const pending = useAsync(
    () =>
      isClient
        ? Promise.resolve(0)
        : Promise.all([api.ads({ review: 'pending' }), api.signups('pending')]).then(([a, s]) => a.items.length + s.items.length),
    [isClient, location.pathname],
    60_000,
  );

  const groups = (isClient ? CLIENT_NAV : STAFF_NAV)
    .map((g) => ({ ...g, items: g.items.filter((n) => !n.roles || (user && n.roles.includes(user.role))) }))
    .filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  const current =
    all.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to) && n.to !== '/')) ?? all[0];
  const area = isClient ? 'Advertiser portal' : 'Network admin';

  return (
    <div className={`layout ${open ? 'nav-open' : ''} ${collapsed ? 'is-collapsed' : ''}`}>
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="sidebar" id="sidebar" aria-label="Main navigation">
        <div className="sidebar-head">
          <BrandMark sub="Digital Advertising" />
          <button
            className="icon-btn sidebar-collapse"
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            aria-expanded={!collapsed}
            aria-controls="sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose size={20} />
          </button>
        </div>
        <nav>
          {groups.map((g) => (
            <div key={g.label} role="group" aria-label={g.label}>
              <div className="nav-section">{g.label}</div>
              {g.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  title={collapsed ? n.label : undefined}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <span className="nav-icon" aria-hidden><n.icon size={22} strokeWidth={1.8} /></span>
                  <span className="nav-label">{n.label}</span>
                  {n.badge === 'approvals' && !!pending.data && (
                    <span className="nav-badge" aria-label={`${pending.data} waiting for review`}>{pending.data}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="avatar" aria-hidden title={user?.name}>{initials(user?.name)}</span>
          <div className="user-meta">
            <span className="user-name">{user?.name}</span>
            <span className="user-mail">{user?.email}</span>
          </div>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
            <LogOut size={20} />
          </button>
        </div>
      </aside>
      <div className="backdrop" onClick={() => setOpen(false)} aria-hidden />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn hamburger" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open} aria-controls="sidebar">
            <Menu size={20} />
          </button>
          {collapsed && (
            <button className="icon-btn sidebar-expand" onClick={toggleCollapsed} aria-label="Expand sidebar" title="Expand sidebar">
              <PanelLeftOpen size={20} />
            </button>
          )}
          <nav aria-label="Breadcrumb" className="min0">
            <ol className="breadcrumb">
              <li>{area}</li>
              <li className="sep" aria-hidden>/</li>
              <li aria-current="page">{current?.label}</li>
            </ol>
          </nav>
          <div className="topbar-actions">
            {!isClient && (
              <span className="live-pill" title="Screens poll every 30 seconds">
                <span className="live-dot" aria-hidden /> <span>Network live</span>
              </span>
            )}
            {user && <span className="role-chip">{isClient ? 'Advertiser' : user.role}</span>}
          </div>
        </header>
        <main className="content" id="main" ref={mainRef} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
