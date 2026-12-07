import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bell, ClipboardCheck, FileBarChart, Images, LayoutDashboard, LogOut, Menu, Monitor,
  Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Sparkles, Store, Sun, Users, type LucideIcon,
} from 'lucide-react';
import { MotionConfig, motion } from 'framer-motion';
import { api } from '../api';
import { useAuth } from '../auth';
import { useAsync } from '../hooks';
import { BrandMark } from './common';
import { Button } from './Button';
import { usePrefersReducedMotion } from './landing/motion';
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
const THEME_KEY = 'elb.theme';

const initials = (name?: string | null) =>
  (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [dark, setDark] = useState(() => localStorage.getItem(THEME_KEY) === 'dark');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const firstRender = useRef(true);
  const reduced = usePrefersReducedMotion();
  const isClient = user?.role === 'client';

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [dark]);

  // Close drawers/menus on navigation and move focus to the new page for screen readers.
  useEffect(() => {
    setOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
    setSearchOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Global Cmd+K / Ctrl+K shortcut for quick navigation search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((s) => !s);
        setSearchQuery('');
      } else if (e.key === 'Escape') {
        setOpen(false);
        setSearchOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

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
  const allItems = [
    ...groups.flatMap((g) => g.items),
    ...(!isClient ? [{ to: '/settings', label: 'Settings', icon: Settings }] : []),
  ];
  const current =
    allItems.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to) && n.to !== '/')) ?? allItems[0];
  const area = isClient ? 'Advertiser portal' : 'Network admin';
  const filteredQuick = allItems.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );
  const pendingCount = pending.data ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className={`layout ${open ? 'nav-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} data-theme={dark ? 'dark' : 'light'}>
        <a href="#main" className="skip-link">Skip to content</a>
        <aside className="sidebar" id="sidebar" aria-label="Main navigation">
          <div className="sidebar-head">
            <BrandMark sub={isClient ? 'Advertiser portal' : 'Network admin'} />
            <button
              type="button"
              className="icon-btn sidebar-collapse"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              aria-expanded={!collapsed}
              aria-controls="sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose size={18} />
            </button>
          </div>

          <nav className="sidebar-nav">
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
                    <span className="nav-icon" aria-hidden><n.icon size={19} strokeWidth={1.85} /></span>
                    <span className="nav-label">{n.label}</span>
                    {n.badge === 'approvals' && !!pendingCount && (
                      <span className="nav-badge" aria-label={`${pendingCount} waiting for review`}>{pendingCount}</span>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          {/* Pinned bottom: Settings (staff) + User card */}
          <div className="sidebar-pinned">
            {!isClient && (
              <NavLink
                to="/settings"
                title={collapsed ? 'Settings' : undefined}
                className={({ isActive }) => `nav-link nav-link-pinned ${isActive ? 'active' : ''}`}
              >
                <span className="nav-icon" aria-hidden><Settings size={19} strokeWidth={1.85} /></span>
                <span className="nav-label">Settings</span>
              </NavLink>
            )}
            <div className="sidebar-footer">
              <span className="avatar" aria-hidden title={user?.name}>{initials(user?.name)}</span>
              <div className="user-meta">
                <span className="user-name">{user?.name}</span>
                <span className="user-mail">{user?.email}</span>
              </div>
              <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </aside>
        <div className="backdrop" onClick={() => setOpen(false)} aria-hidden />

        <div className="main">
          <header className="topbar">
            <button type="button" className="icon-btn hamburger" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open} aria-controls="sidebar">
              <Menu size={20} />
            </button>
            {collapsed && (
              <button type="button" className="icon-btn sidebar-expand" onClick={toggleCollapsed} aria-label="Expand sidebar" title="Expand sidebar">
                <PanelLeftOpen size={18} />
              </button>
            )}
            <nav aria-label="Breadcrumb" className="min0">
              <ol className="breadcrumb">
                <li className="mono">{area}</li>
                <li className="sep" aria-hidden>/</li>
                <li aria-current="page">{current?.label}</li>
              </ol>
            </nav>

            <div className="topbar-actions">
              <button
                type="button"
                className="topbar-search"
                onClick={() => { setSearchOpen(true); setSearchQuery(''); }}
                aria-label="Quick search (Ctrl+K)"
              >
                <Search size={14} aria-hidden />
                <span className="topbar-search-ph">Search…</span>
                <kbd className="topbar-kbd">⌘K</kbd>
              </button>

              <div className="topbar-pop-wrap">
                <button
                  type="button"
                  className="icon-btn topbar-bell"
                  onClick={() => { setNotifOpen((o) => !o); setUserMenuOpen(false); }}
                  aria-label={pendingCount ? `${pendingCount} pending notifications` : 'Notifications'}
                  aria-expanded={notifOpen}
                >
                  <Bell size={18} />
                  {pendingCount > 0 && <span className="topbar-bell-dot" aria-hidden />}
                </button>
                {notifOpen && (
                  <div className="topbar-popover" role="dialog" aria-label="Notifications">
                    <div className="topbar-pop-head mono">Notifications</div>
                    {isClient ? (
                      <p className="muted small">Ads update within ~30 seconds of approval.</p>
                    ) : pendingCount > 0 ? (
                      <button
                        type="button"
                        className="topbar-pop-item"
                        onClick={() => navigate('/approvals')}
                      >
                        <strong>{pendingCount} waiting for review</strong>
                        <span className="muted small">Open Approvals queue →</span>
                      </button>
                    ) : (
                      <p className="muted small">All caught up — no pending reviews.</p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="icon-btn"
                onClick={() => setDark((d) => !d)}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={dark ? 'Light mode' : 'Dark mode'}
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              {!isClient && (
                <span className="live-pill" title="Screens poll every 30 seconds">
                  <span className="live-dot" aria-hidden /> <span>Network live</span>
                </span>
              )}

              <div className="topbar-pop-wrap">
                <button
                  type="button"
                  className="topbar-avatar-btn"
                  onClick={() => { setUserMenuOpen((o) => !o); setNotifOpen(false); }}
                  aria-label="Account menu"
                  aria-expanded={userMenuOpen}
                >
                  <span className="avatar avatar-sm" aria-hidden>{initials(user?.name)}</span>
                  {user && <span className="role-chip">{isClient ? 'Advertiser' : user.role}</span>}
                </button>
                {userMenuOpen && (
                  <div className="topbar-popover" role="dialog" aria-label="Account menu">
                    <div className="topbar-pop-user">
                      <strong>{user?.name}</strong>
                      <small className="muted">{user?.email}</small>
                    </div>
                    {!isClient && (
                      <button type="button" className="topbar-pop-item" onClick={() => navigate('/settings')}>
                        Settings
                      </button>
                    )}
                    <button type="button" className="topbar-pop-item text-bad" onClick={logout}>
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="content" id="main" ref={mainRef} tabIndex={-1}>
            <motion.div
              key={location.pathname}
              className="page-stage"
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <Outlet />
            </motion.div>
          </main>
        </div>

        {searchOpen && (
          <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
            <div className="modal cmd-palette" role="dialog" aria-modal="true" aria-label="Quick navigation" onClick={(e) => e.stopPropagation()}>
              <div className="cmd-input-row">
                <Search size={17} aria-hidden />
                <input
                  ref={searchInputRef}
                  className="cmd-input"
                  placeholder="Jump to page…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <Button size="sm" variant="ghost" onClick={() => setSearchOpen(false)}>Esc</Button>
              </div>
              <div className="cmd-list">
                {filteredQuick.length ? (
                  filteredQuick.map((item) => (
                    <button
                      key={item.to}
                      type="button"
                      className="cmd-item"
                      onClick={() => { navigate(item.to); setSearchOpen(false); }}
                    >
                      <item.icon size={16} aria-hidden />
                      <span>{item.label}</span>
                      <span className="mono muted">{item.to}</span>
                    </button>
                  ))
                ) : (
                  <div className="muted small" style={{ padding: '0.75rem 1rem' }}>No matching pages</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
