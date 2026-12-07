/**
 * Public-site content and placeholders, kept in one place so they are easy to replace.
 * TODO(content): swap the placeholder contact details, social URLs, legal links and stat
 * fallbacks below for real ones before launch.
 */
export const NAV_LINKS = [
  { href: '#how', label: 'How it works' },
  { href: '#why', label: 'Why ELB' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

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
