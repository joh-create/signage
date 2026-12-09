/**
 * The six campaigns the hero TV rotates through. Photos are CC0 (Unsplash via Wikimedia Commons),
 * cropped to 16:9 at 1280x720 in /public/hero-photos as cmp-<id>.webp + .jpg. See public/hero-photos/CREDITS.md.
 */
export type CampaignId = 'cafe' | 'salon' | 'gym' | 'mall' | 'restaurant' | 'retail';

export interface Campaign {
  id: CampaignId;
  /** Category pill label, e.g. "Cafés". */
  category: string;
  /** Short venue label. */
  venue: string;
  /** Location label on the screen. */
  place: string;
  title: string;
  /** Indexes of the headline words that turn from white to the accent colour after the reveal. */
  accentWords: number[];
  /** Accent colour for those words. */
  accent: string;
  sub: string;
  cta: string;
  photo: string;
  /** "r g b" used for the legibility scrim. */
  tint: string;
  alt: string;
}

const MINT = '#34d399';

export const CAMPAIGNS: Campaign[] = [
  { id: 'cafe', category: 'Cafés', venue: 'Café', place: 'Café · Main Street', title: 'Sip. Relax. Repeat.', accentWords: [2], accent: MINT, sub: 'Specialty coffee, roasted fresh every day', cta: 'Order now', photo: '/hero-photos/cmp-cafe', tint: '52 28 12', alt: 'A barista pouring steamed milk into a takeaway coffee cup' },
  { id: 'salon', category: 'Salons', venue: 'Salon', place: 'Salon · Old Town', title: 'Glow, on schedule.', accentWords: [0], accent: '#f9a8d4', sub: 'Premium beauty. Book your look', cta: 'Book now', photo: '/hero-photos/cmp-salon', tint: '58 22 70', alt: 'A make-up artist applying lipstick to a model' },
  { id: 'gym', category: 'Gyms', venue: 'Gym', place: 'Gym · Ring Road', title: 'Train like you mean it.', accentWords: [3, 4], accent: MINT, sub: 'Memberships open. First week free', cta: 'Join today', photo: '/hero-photos/cmp-gym', tint: '8 14 36', alt: 'A strong athlete in profile against a dark gym background' },
  { id: 'mall', category: 'Malls', venue: 'Mall', place: 'Mall · City Mall', title: 'New season, new you.', accentWords: [2, 3], accent: '#fcd34d', sub: 'The autumn drop. Up to 30% off', cta: 'Shop now', photo: '/hero-photos/cmp-mall', tint: '70 42 10', alt: 'Racks of autumn clothing in a fashion store' },
  { id: 'restaurant', category: 'Restaurants', venue: 'Restaurant', place: 'Restaurant · Park Lane', title: 'Fire-baked. Fresh tonight.', accentWords: [1, 2], accent: '#fdba74', sub: 'Wood-fired pizza, made to order till 11 pm', cta: 'Reserve a table', photo: '/hero-photos/cmp-restaurant', tint: '40 14 6', alt: 'A wood-fired pizza on a restaurant table' },
  { id: 'retail', category: 'Retail', venue: 'Store', place: 'Store · Market Road', title: 'Fresh picks, every morning.', accentWords: [0, 1], accent: MINT, sub: 'Groceries and essentials, open 7 am to 10 pm', cta: 'Visit the store', photo: '/hero-photos/cmp-retail', tint: '10 30 18', alt: 'Fresh radishes and greens on a produce display' },
];
