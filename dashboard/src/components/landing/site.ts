/**
 * Public-site content and placeholders, kept in one place so they are easy to replace.
 * TODO(content): swap the placeholder contact details, social URLs, legal links and stat
 * fallbacks below for real ones before launch.
 */
export interface NavLinkItem {
  href: string;
  label: string;
  accent: string;
  accentDark: string;
  accentBg: string;
  accentBorder: string;
}

export const NAV_LINKS: NavLinkItem[] = [
  {
    href: '#how',
    label: 'How it works',
    accent: '#7C3AED',
    accentDark: '#5B21B6',
    accentBg: 'rgba(124, 58, 237, 0.14)',
    accentBorder: 'rgba(124, 58, 237, 0.35)',
  },
  {
    href: '#pricing',
    label: 'Pricing',
    accent: '#10B981',
    accentDark: '#065F46',
    accentBg: 'rgba(16, 185, 129, 0.14)',
    accentBorder: 'rgba(16, 185, 129, 0.35)',
  },
  {
    href: '#stories',
    label: 'Reviews',
    accent: '#DB2777',
    accentDark: '#9D174D',
    accentBg: 'rgba(219, 39, 119, 0.12)',
    accentBorder: 'rgba(219, 39, 119, 0.32)',
  },
  {
    href: '#faq',
    label: 'FAQ',
    accent: '#F59E0B',
    accentDark: '#92400E',
    accentBg: 'rgba(245, 158, 11, 0.14)',
    accentBorder: 'rgba(245, 158, 11, 0.35)',
  },
];

/** Product mega-menu entries. Two may point at the same section. */
export const PRODUCT_LINKS = [
  { href: '#why', label: 'Why ELB', desc: 'Real screens, real people, proof of every play.', icon: 'sparkles' },
  { href: '#dashboard', label: 'Live dashboard', desc: 'Watch plays land on your screens as they happen.', icon: 'chart' },
  { href: '#how', label: 'Approvals', desc: 'A real person checks every ad within a working day.', icon: 'shield' },
  { href: '#dashboard', label: 'Proof of play reports', desc: 'Download a timestamped log for any date range.', icon: 'file' },
] as const;

/** Sections that light up the "Product" trigger as the active nav item. */
export const PRODUCT_SECTIONS = ['#why', '#dashboard'];
export const PRODUCT_ACCENT: NavLinkItem = {
  href: '#product',
  label: 'Product',
  accent: '#C026D3',
  accentDark: '#86198F',
  accentBg: 'rgba(192, 38, 211, 0.12)',
  accentBorder: 'rgba(192, 38, 211, 0.32)',
};

export const CONTACT = {
  email: 'hello@elb-ads.example',        // placeholder
  phone: '+91 00000 00000',              // placeholder
  phoneHref: 'tel:+910000000000',        // placeholder
  location: 'City, India',               // placeholder
};

export const SOCIAL = {
  instagram: '#',                        // placeholder
  linkedin: '#',                         // placeholder
  facebook: '#',                         // placeholder
};

export const LEGAL = {
  privacy: '#',                          // placeholder: no /privacy page exists yet
  terms: '#',                            // placeholder: no /terms page exists yet
};

/** Shown when /public/stats is unavailable or a value is zero. Placeholder values. */
export const STAT_FALLBACKS = {
  screens: 120,
  plays: 250000,
  locations: 45,
  approved: 1800,
};

/**
 * Typical-campaign chip on the pricing card. PLACEHOLDER: replace with a real figure from the
 * sales team before launch (shown to visitors as an estimate).
 */
export const TYPICAL_CAMPAIGN = { amount: 4999, per: 'week' };
