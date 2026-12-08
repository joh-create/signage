import { query, one } from '../db.js';
import { randomToken } from '../lib/crypto.js';
import { config } from '../config.js';
import { requestBaseUrl } from '../lib/requestContext.js';
import { getAppSettings, latestRelease } from './appSettings.js';
import { ensureExitCode } from './exitCode.js';
import { exitCodeSalt, hashExitCode } from '../services/exitCode.js';
import { buildManifest } from '../services/manifest.js';
import { dateInTz } from '../services/campaigns.js';
import { timeFromDb } from '../services/runRules.js';

/**
 * SQL condition: ad `a` targets the device (all screens, its venue, its group, or directly).
 * Params: [deviceId, groupId ?? -1, venueId ?? -1].
 */
export const TARGETS_DEVICE_SQL = `(a.target_all = 1 OR EXISTS (
  SELECT 1 FROM ad_targets t WHERE t.ad_id = a.id AND (t.device_id = ? OR t.group_id = ? OR t.venue_id = ?)))`;

/** Load everything a device needs and build its manifest (without URLs). */
export async function loadManifest(deviceId, now = new Date()) {
  const d = await one(
    `SELECT d.id, d.group_id, d.venue_id, d.sound_enabled, d.volume, d.submission_token, d.submission_enabled, v.timezone
     FROM devices d LEFT JOIN venues v ON v.id = d.venue_id WHERE d.id = ?`,
    [deviceId],
  );
  if (!d) return null;

  // Older screens claimed before this feature have no QR token yet: create one on first sync.
  if (!d.submission_token) {
    d.submission_token = randomToken(18);
    await query('UPDATE devices SET submission_token = ? WHERE id = ?', [d.submission_token, d.id]);
  }

  const timezone = d.timezone || 'UTC';
  const today = dateInTz(now, timezone);

  const rows = await query(
    `SELECT a.*, c.status AS campaign_status, c.start_date AS campaign_start, c.end_date AS campaign_end
     FROM ads a LEFT JOIN campaigns c ON c.id = a.campaign_id
     WHERE a.status = 'ready' AND a.active = 1 AND a.review_status = 'approved' AND ${TARGETS_DEVICE_SQL}`,
    [d.id, d.group_id ?? -1, d.venue_id ?? -1],
  );

  const ads = rows.map((r) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    mimeType: r.mime_type,
    sha256: r.sha256,
    sizeBytes: Number(r.size_bytes),
    s3Key: r.s3_key,
    durationMs: r.duration_ms,
    defaultDurationMs: r.default_duration_ms,
    status: r.status,
    active: !!r.active,
    priority: r.priority,
    playsPerLoop: r.plays_per_loop,
    daysMask: r.days_mask,
    startTime: timeFromDb(r.start_time),
    endTime: timeFromDb(r.end_time),
    runStartDate: r.run_start_date,
    runEndDate: r.run_end_date,
    campaignId: r.campaign_id,
    campaignStatus: r.campaign_status,
    campaignStartDate: r.campaign_start,
    campaignEndDate: r.campaign_end,
  }));

  const app = await getAppSettings();
  const release = app.autoUpdate ? await latestRelease() : null;
  const settings = {
    heartbeatSec: app.heartbeatSec,
    commandPollSec: app.commandPollSec,
    manifestPollSec: app.manifestPollSec,
    sound: d.sound_enabled !== 0,
    volume: d.volume ?? null, // 0-100, null = leave the TV volume alone
    // One-time admin code (checked offline on the TV): sha256(exitCodeSalt + code). Rotates after each use.
    exitCodeSalt: exitCodeSalt(d.id),
    exitCodeHash: hashExitCode(d.id, await ensureExitCode(d.id)),
    autoUpdate: release ? { releaseId: release.id, versionCode: release.version_code } : null,
    // Per-screen QR target: the player shows this as a "scan to advertise" code. null = disabled.
    submissionUrl:
      d.submission_enabled === 0
        ? null
        : `${config.storage.publicBaseUrl ?? requestBaseUrl() ?? `http://localhost:${config.port}`}/submit/${d.submission_token}`,
  };
  return buildManifest({ timezone, ads, settings, today });
}
