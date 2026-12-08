// Row (snake_case, from SQL) -> API object (camelCase, per docs/architecture.md).
import { toIso } from './lib/http.js';
import { presignGet } from './storage.js';
import { maskToDays, timeFromDb } from './services/runRules.js';
import { config } from './config.js';
import { requestBaseUrl } from './lib/requestContext.js';

const n = (v) => (v == null ? null : Number(v));

/** Public URL of a screen's QR submission page, or null when submissions are off / not set up yet. */
const submissionUrl = (r) => {
  if (!r.submission_token || r.submission_enabled === 0) return null;
  const base = config.storage.publicBaseUrl ?? requestBaseUrl() ?? `http://localhost:${config.port}`;
  return `${base}/submit/${r.submission_token}`;
};

export const mapUser = (r) => ({ id: r.id, email: r.email, name: r.name, role: r.role, advertiserId: r.advertiser_id ?? null });

export const mapVenue = (r) => ({
  id: r.id,
  name: r.name,
  address: r.address,
  city: r.city,
  timezone: r.timezone,
  deviceCount: Number(r.device_count ?? 0),
});

export const mapGroup = (r) => ({
  id: r.id,
  name: r.name,
  deviceCount: Number(r.device_count ?? 0),
});

export const DEVICE_SELECT = `SELECT d.*, v.name AS venue_name, g.name AS group_name, ca.title AS current_ad_title
FROM devices d
  LEFT JOIN venues v ON v.id = d.venue_id
  LEFT JOIN device_groups g ON g.id = d.group_id
  LEFT JOIN ads ca ON ca.id = d.current_ad_id`;

const wifiNetworks = (v) => {
  try {
    const a = v ? JSON.parse(v) : [];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};

export const mapDevice = async (r) => ({
  id: r.id,
  name: r.name,
  soundEnabled: r.sound_enabled == null ? true : !!r.sound_enabled,
  volume: r.volume == null ? null : Number(r.volume),
  submissionEnabled: r.submission_enabled == null ? true : !!r.submission_enabled,
  submissionUrl: submissionUrl(r),
  status: r.status,
  online: r.status === 'active' && !!r.online,
  venueId: r.venue_id,
  venueName: r.venue_name ?? null,
  groupId: r.group_id,
  groupName: r.group_name ?? null,
  model: r.model,
  osVersion: r.os_version,
  appVersion: r.app_version,
  lastSeenAt: toIso(r.last_seen_at),
  currentAdId: r.current_ad_id,
  currentAdTitle: r.current_ad_title ?? null,
  uptimeSec: n(r.uptime_sec),
  freeStorageMb: n(r.free_storage_mb),
  totalStorageMb: n(r.total_storage_mb),
  wifiSsid: r.wifi_ssid,
  wifiRssi: n(r.wifi_rssi),
  standby: r.standby == null ? null : !!r.standby,
  ipAddress: r.ip_address ?? null,
  wifiNetworks: wifiNetworks(r.wifi_scan),
  lastError: r.last_error,
  /** true/false as last known; null = not reported yet (older player app). */
  deviceOwner: r.device_owner == null ? null : !!r.device_owner,
  screenshotUrl: r.screenshot_key ? await presignGet(r.screenshot_key, 3600) : null,
  screenshotAt: toIso(r.screenshot_at),
  createdAt: toIso(r.created_at),
});

export const mapHeartbeat = (r) => ({
  id: Number(r.id),
  receivedAt: toIso(r.received_at),
  appVersion: r.app_version,
  uptimeSec: n(r.uptime_sec),
  freeStorageMb: n(r.free_storage_mb),
  totalStorageMb: n(r.total_storage_mb),
  currentAdId: r.current_ad_id,
  wifiSsid: r.wifi_ssid,
  wifiRssi: n(r.wifi_rssi),
  lastError: r.last_error,
});

/** Wi-Fi passwords never go back to the dashboard. */
const maskSecrets = (p) => {
  if (!p || typeof p !== 'object' || !('password' in p)) return p;
  const { password, ...rest } = p;
  return { ...rest, passwordSet: !!password };
};

const json = (v) => (v == null ? null : typeof v === 'string' ? JSON.parse(v) : v);

export const mapCommand = (r) => ({
  id: r.id,
  deviceId: r.device_id,
  type: r.type,
  payload: maskSecrets(json(r.payload)),
  status: r.status,
  result: json(r.result),
  createdAt: toIso(r.created_at),
  sentAt: toIso(r.sent_at),
  completedAt: toIso(r.completed_at),
});

export const mapDeviceCommand = (r) => ({ id: r.id, type: r.type, payload: json(r.payload) });

export const AD_SELECT = `SELECT a.*, adv.name AS advertiser_name, c.name AS campaign_name,
  (SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',')
     FROM ad_tags x JOIN tags t ON t.id = x.tag_id WHERE x.ad_id = a.id) AS tag_list,
  (SELECT GROUP_CONCAT(x.group_id ORDER BY x.group_id) FROM ad_targets x WHERE x.ad_id = a.id AND x.group_id IS NOT NULL) AS target_groups,
  (SELECT GROUP_CONCAT(x.venue_id ORDER BY x.venue_id) FROM ad_targets x WHERE x.ad_id = a.id AND x.venue_id IS NOT NULL) AS target_venues,
  (SELECT GROUP_CONCAT(x.device_id ORDER BY x.device_id) FROM ad_targets x WHERE x.ad_id = a.id AND x.device_id IS NOT NULL) AS target_devices
FROM ads a
  LEFT JOIN advertisers adv ON adv.id = a.advertiser_id
  LEFT JOIN campaigns c ON c.id = a.campaign_id`;

export const mapAd = async (r) => ({
  id: r.id,
  refCode: r.ref_code ?? null,
  title: r.title,
  type: r.type,
  mimeType: r.mime_type,
  sizeBytes: Number(r.size_bytes),
  sha256: r.sha256,
  durationMs: n(r.duration_ms),
  width: n(r.width),
  height: n(r.height),
  defaultDurationMs: Number(r.default_duration_ms),
  tags: r.tag_list ? r.tag_list.split(',') : [],
  advertiserId: r.advertiser_id,
  advertiserName: r.advertiser_name ?? null,
  campaignId: r.campaign_id,
  campaignName: r.campaign_name ?? null,
  status: r.status,
  /** pending (client upload awaiting review) | approved | rejected. Only approved ads play. */
  reviewStatus: r.review_status ?? 'approved',
  reviewNote: r.review_note ?? null,
  clientNote: r.client_note ?? null,
  reviewedAt: toIso(r.reviewed_at),
  run: mapRun(r),
  url: r.status === 'ready' ? await presignGet(r.s3_key, 3600) : null,
  createdAt: toIso(r.created_at),
});

const idList = (v) => (v ? String(v).split(',').map(Number) : []);

export const mapRun = (r) => ({
  active: !!r.active,
  priority: r.priority,
  playsPerLoop: r.plays_per_loop,
  startDate: r.run_start_date ?? null,
  endDate: r.run_end_date ?? null,
  days: maskToDays(r.days_mask),
  startTime: timeFromDb(r.start_time),
  endTime: timeFromDb(r.end_time),
  targetAll: !!r.target_all,
  groupIds: idList(r.target_groups),
  venueIds: idList(r.target_venues),
  deviceIds: idList(r.target_devices),
  /** Targets specific places but none of them exist any more (deleted): plays nowhere. */
  noScreens: !r.target_all && !r.target_groups && !r.target_venues && !r.target_devices,
});

export const mapAdvertiser = (r) => ({
  id: r.id,
  name: r.name,
  code: r.code ?? null,
  /** The code can't change once any ad has been numbered with it. */
  codeLocked: Number(r.ad_seq ?? 0) > 0,
  contactName: r.contact_name,
  email: r.email,
  phone: r.phone,
  notes: r.notes,
  adCount: Number(r.ad_count ?? 0),
});

export const mapCampaign = (r) => ({
  id: r.id,
  advertiserId: r.advertiser_id,
  advertiserName: r.advertiser_name ?? null,
  name: r.name,
  startDate: r.start_date,
  endDate: r.end_date,
  status: r.status,
  notes: r.notes,
  adCount: Number(r.ad_count ?? 0),
});

export const mapRelease = (r) => ({
  id: r.id,
  versionCode: r.version_code,
  versionName: r.version_name,
  sizeBytes: Number(r.size_bytes),
  sha256: r.sha256,
  notes: r.notes,
  status: r.status,
  createdAt: toIso(r.created_at),
});
