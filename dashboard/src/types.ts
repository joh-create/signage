// Mirrors docs/architecture.md + docs/rotation-v2.md — keep in sync.

export type Role = 'admin' | 'manager' | 'agent' | 'viewer';
/** Staff roles plus 'client' (an advertiser's own login to the client portal). */
export type UserRole = Role | 'client';
export interface User { id: number; email: string; name: string; role: UserRole; advertiserId: number | null }

/** A team login (admin / manager / agent / viewer), with the venues (locations) they cover. */
export interface TeamUser {
  id: number; email: string; name: string; role: UserRole; isActive: boolean; advertiserId: number | null;
  venueIds: number[]; lastLoginAt: string | null; createdAt: string;
}
export interface TeamUserInput {
  email?: string; password?: string; name?: string; role?: UserRole; isActive?: boolean; venueIds?: number[]; advertiserId?: number;
}

export type SubmissionStatus = 'new' | 'assigned' | 'approved' | 'rejected' | 'played' | 'expired';
export type SubmissionCreative = 'image' | 'video';

/** A self-serve trial lead: a business owner scanned a screen's QR and uploaded an ad. */
export interface Submission {
  id: number;
  deviceId: number | null; deviceName: string | null;
  venueId: number | null; venueName: string | null;
  contactName: string; phone: string; email: string | null;
  companyName: string | null; businessType: string | null;
  creativeType: SubmissionCreative | null; mimeType: string | null;
  sizeBytes: number | null; durationMs: number | null;
  status: SubmissionStatus;
  assignedTo: number | null; assignedName: string | null;
  adId: number | null; note: string | null;
  creativeUrl: string | null;
  createdAt: string; updatedAt: string | null; approvedAt: string | null; playedAt: string | null;
}
export interface SubmissionEvent {
  id: number; type: string; detail: string | null; userId: number | null; userName: string | null; createdAt: string;
}
export interface SubmissionDetail extends Submission { events: SubmissionEvent[] }

export interface Venue {
  id: number; name: string; address: string | null; city: string | null; timezone: string; deviceCount: number;
}

export interface Group { id: number; name: string; deviceCount: number }

export type DeviceStatus = 'pending' | 'active' | 'disabled';

export interface Device {
  id: number; name: string; status: DeviceStatus; online: boolean;
  /** Player app is Android device owner (can reboot itself); null = not reported yet. */
  deviceOwner: boolean | null;
  soundEnabled: boolean;
  /** 0–100 % of the TV's media volume; null = the TV's own volume is left alone. */
  volume: number | null;
  /** Per-screen QR lead capture: whether the "scan to advertise" code is live, and its public form URL. */
  submissionEnabled: boolean;
  submissionUrl: string | null;
  venueId: number | null; venueName: string | null;
  groupId: number | null; groupName: string | null;
  model: string | null; osVersion: string | null; appVersion: string | null;
  lastSeenAt: string | null;
  currentAdId: number | null; currentAdTitle: string | null;
  uptimeSec: number | null; freeStorageMb: number | null; totalStorageMb: number | null;
  wifiSsid: string | null; wifiRssi: number | null; lastError: string | null;
  /** The TV's own IP and the Wi-Fi networks it can currently see (strongest first). */
  standby: boolean | null;
  ipAddress: string | null;
  wifiNetworks: { ssid: string; rssi: number }[];
  screenshotUrl: string | null; screenshotAt: string | null; createdAt: string;
}

export interface Heartbeat {
  id: number; receivedAt: string; appVersion: string | null; uptimeSec: number | null;
  freeStorageMb: number | null; totalStorageMb: number | null; currentAdId: number | null;
  wifiSsid: string | null; wifiRssi: number | null; lastError: string | null;
}

export type CommandType =
  | 'refresh_playlist' | 'restart_app' | 'reboot' | 'clear_cache' | 'screenshot' | 'update_app' | 'set_server_url' | 'set_wifi' | 'scan_wifi' | 'screen_on' | 'screen_off';

/** Global player settings (Settings → Player). */
export interface PlayerSettings {
  autoUpdate: boolean;
  heartbeatSec: number;
  commandPollSec: number;
  manifestPollSec: number;
  latestRelease: { id: number; versionCode: number; versionName: string } | null;
}
export interface PlayerSettingsUpdate {
  autoUpdate?: boolean;
  heartbeatSec?: number;
  commandPollSec?: number;
  manifestPollSec?: number;
}
export type CommandStatus = 'pending' | 'sent' | 'done' | 'failed' | 'expired';

export interface Command {
  id: number; deviceId: number; type: CommandType; payload: Record<string, unknown> | null;
  status: CommandStatus; result: Record<string, unknown> | null;
  createdAt: string; sentAt: string | null; completedAt: string | null;
}

export interface DeviceDetail extends Device {
  heartbeats: Heartbeat[]; commands: Command[];
  /** Ads targeting this screen (active and ready). */
  ads: Ad[];
  health: TvHealth | null;
  /** One-time code for the person at the TV (admins only; null for other roles). */
  exitCode: string | null;
}

export interface TvHealth {
  score: number;
  level: 'good' | 'fair' | 'poor';
  factors: { key: string; label: string; points: number; max: number; note: string }[];
  /** Hours the TV was in contact with the server / hours ads were on screen. */
  onlineHours: { h24: number; d7: number; d30: number };
  playingHours: { h24: number; d7: number; d30: number };
  onlinePct24h: number | null;
}

export type AdType = 'video' | 'image';
export type AdStatus = 'uploading' | 'ready' | 'archived';

export interface Ad {
  /** Company reference, e.g. ELB-ACME-007: set once the ad is ready and has an advertiser, never changes. */
  refCode: string | null;
  id: number; title: string; type: AdType; mimeType: string; sizeBytes: number; sha256: string | null;
  durationMs: number | null; width: number | null; height: number | null; defaultDurationMs: number;
  tags: string[]; advertiserId: number | null; advertiserName: string | null;
  campaignId: number | null; campaignName: string | null;
  status: AdStatus; url: string | null; createdAt: string;
  run: AdRun;
  /** Client uploads wait for review; only approved ads play. */
  reviewStatus: ReviewStatus; reviewNote: string | null; clientNote: string | null; reviewedAt: string | null;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

/** A self-registration from the public site, waiting for staff approval. */
export interface Signup {
  id: number; companyName: string; contactName: string; email: string; phone: string;
  city: string | null; businessType: string | null; message: string | null;
  status: ReviewStatus; reviewNote: string | null; advertiserId: number | null; advertiserName: string | null;
  reviewedAt: string | null; createdAt: string;
}
export interface RegisterInput {
  companyName: string; contactName: string; email: string; phone: string; password: string;
  city?: string; businessType?: string; message?: string; website?: string;
}

/** An ad as the client portal shows it. */
export interface ClientAd {
  id: number; refCode: string | null; title: string; type: AdType; url: string | null;
  durationMs: number | null; defaultDurationMs: number;
  reviewStatus: ReviewStatus; reviewNote: string | null; clientNote: string | null; reviewedAt: string | null;
  active: boolean; startDate: string | null; endDate: string | null; targetAll: boolean;
  /** Screen names it runs on (empty with targetAll). */
  screens: string[];
  plays30d: number; createdAt: string;
}
export interface ClientScreen { id: number; name: string; venueName: string | null; city: string | null }
export interface ClientMe { user: { id: number; name: string; email: string }; advertiser: { id: number; name: string; code: string | null } }
export interface ClientAdRequest {
  durationMs?: number; width?: number; height?: number; title?: string;
  targetAll: boolean; deviceIds: number[]; startDate: string | null; endDate: string | null; note?: string;
}

/** Per-ad run rules (docs/rotation-v2.md). */
export interface AdRun {
  active: boolean;
  /** 1..10, higher plays earlier in each round of the loop. */
  priority: number;
  /** 1..10, times the ad appears in one loop. */
  playsPerLoop: number;
  startDate: string | null;
  endDate: string | null;
  /** ISO weekdays, 1 = Mon … 7 = Sun. */
  days: number[];
  startTime: string | null;
  endTime: string | null;
  targetAll: boolean;
  groupIds: number[];
  venueIds: number[];
  deviceIds: number[];
  /** Server-computed: targets specific places but all of them were deleted, so it plays nowhere. */
  noScreens?: boolean;
}

export interface Advertiser {
  /** Short code used in ad references (ELB-<code>-007); locked once any ad is numbered with it. */
  code: string | null; codeLocked: boolean;
  id: number; name: string; contactName: string | null; email: string | null; phone: string | null;
  notes: string | null; adCount: number;
}


export interface AppRelease {
  id: number; versionCode: number; versionName: string; sizeBytes: number; sha256: string | null;
  notes: string | null; status: 'uploading' | 'ready'; createdAt: string;
}

export type ReportGroupBy = 'ad' | 'device' | 'day' | 'venue';
export interface ReportRow { key: string | number; label: string; plays: number; durationMs: number }
export interface ReportResult { rows: ReportRow[]; totals: { plays: number; durationMs: number } }
export interface ReportQuery {
  from: string; to: string; groupBy?: ReportGroupBy;
  adId?: number; deviceId?: number; venueId?: number; advertiserId?: number;
}

export interface Summary {
  devices: { total: number; online: number; offline: number; pending: number };
  playsToday: number; adsReady: number;
}

export interface UploadTarget { uploadUrl: string; headers: Record<string, string> }
