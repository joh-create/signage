import type {
  RegisterInput, Signup,
  Ad, AdRun, Advertiser, ClientAd, ClientAdRequest, ClientMe, ClientScreen, ReviewStatus, AppRelease, Command, CommandType, Device, DeviceDetail, Group, PlayerSettings, PlayerSettingsUpdate,
  ReportQuery, ReportResult, Submission, SubmissionDetail, SubmissionStatus, Summary, TeamUser, TeamUserInput,
  UploadTarget, User, Venue,
} from './types';

/** Relative by default so a build served by the backend works on any host (e.g. http://<LAN-IP>:4150). */
export const API_URL: string = ((import.meta.env.VITE_API_URL as string | undefined) || '/api/v1').replace(/\/+$/, '');
const TOKEN_KEY = 'signage.token';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

type QueryValue = string | number | boolean | null | undefined;
export function qs(params?: Record<string, QueryValue>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function raw(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your connection.');
  }
  if (!res.ok) {
    let code = 'internal';
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) {
        code = data.error.code ?? code;
        message = data.error.message ?? message;
      }
    } catch { /* non-JSON error */ }
    if (res.status === 401 && path !== '/auth/login') onUnauthorized();
    throw new ApiError(res.status, code, message);
  }
  return res;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await raw(method, path, body);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const get = <T>(p: string) => request<T>('GET', p);
const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
const patch = <T>(p: string, b: unknown) => request<T>('PATCH', p, b);
const del = (p: string) => request<void>('DELETE', p);

type Items<T> = { items: T[] };

/** Editable ad fields (PATCH /ads/:id, and optional on POST /ads/:id/complete). */
export interface AdSettings { title?: string; advertiserId?: number | null; defaultDurationMs?: number; run?: Partial<AdRun> }

export const api = {
  // Auth
  login: (email: string, password: string) => post<{ token: string; user: User }>('/auth/login', { email, password }),
  me: () => get<{ user: User }>('/auth/me'),
  register: (b: RegisterInput) => post<{ ok: true }>('/public/register', b),
  summary: () => get<Summary>('/dashboard/summary'),

  // Venues & groups
  venues: () => get<Items<Venue>>('/venues'),
  createVenue: (b: Partial<Venue>) => post<Venue>('/venues', b),
  updateVenue: (id: number, b: Partial<Venue>) => patch<Venue>(`/venues/${id}`, b),
  deleteVenue: (id: number) => del(`/venues/${id}`),
  groups: () => get<Items<Group>>('/groups'),
  createGroup: (b: { name: string }) => post<Group>('/groups', b),
  updateGroup: (id: number, b: { name?: string }) => patch<Group>(`/groups/${id}`, b),
  deleteGroup: (id: number) => del(`/groups/${id}`),

  // Devices
  devices: (q?: { venueId?: number | ''; groupId?: number | ''; status?: string; q?: string }) =>
    get<Items<Device>>(`/devices${qs(q)}`),
  device: (id: number) => get<DeviceDetail>(`/devices/${id}`),
  claimDevice: (b: { pairingCode: string; name: string; venueId?: number | null; groupId?: number | null }) =>
    post<Device>('/devices/claim', b),
  updateDevice: (id: number, b: { name?: string; venueId?: number | null; groupId?: number | null; status?: 'active' | 'disabled'; soundEnabled?: boolean; volume?: number | null; submissionEnabled?: boolean }) =>
    patch<Device>(`/devices/${id}`, b),
  deleteDevice: (id: number) => del(`/devices/${id}`),
  rotateExitCode: (id: number) => post<{ exitCode: string }>(`/devices/${id}/exit-code`),
  rotateSubmissionToken: (id: number) => post<Device>(`/devices/${id}/submission-token`),
  sendCommand: (id: number, type: CommandType, payload?: Record<string, unknown>) =>
    post<Command>(`/devices/${id}/commands`, { type, payload }),
  bulkCommand: (deviceIds: number[], type: CommandType, payload?: Record<string, unknown>) =>
    post<Items<Command>>('/commands/bulk', { deviceIds, type, payload }),
  deviceCommands: (id: number) => get<Items<Command>>(`/devices/${id}/commands`),

  // Ads
  adUploadUrl: (b: { filename: string; mimeType: string; sizeBytes: number; title?: string; advertiserId?: number | null }) =>
    post<UploadTarget & { adId: number }>('/ads/upload-url', b),
  completeAd: (id: number, b: { durationMs?: number; width?: number; height?: number } & AdSettings) => post<Ad>(`/ads/${id}/complete`, b),
  ads: (q?: { advertiserId?: number | ''; status?: string; active?: boolean | ''; deviceId?: number; review?: ReviewStatus }) =>
    get<Items<Ad>>(`/ads${qs(q)}`),
  ad: (id: number) => get<Ad>(`/ads/${id}`),
  updateAd: (id: number, b: AdSettings) =>
    patch<Ad>(`/ads/${id}`, b),
  deleteAd: (id: number) => del(`/ads/${id}`),
  approveAd: (id: number) => post<Ad>(`/ads/${id}/approve`),
  rejectAd: (id: number, reason: string) => post<Ad>(`/ads/${id}/reject`, { reason }),

  // Advertisers
  advertisers: () => get<Items<Advertiser>>('/advertisers'),
  advertiser: (id: number) => get<Advertiser>(`/advertisers/${id}`),
  createAdvertiser: (b: Partial<Advertiser>) => post<Advertiser>('/advertisers', b),
  updateAdvertiser: (id: number, b: Partial<Advertiser>) => patch<Advertiser>(`/advertisers/${id}`, b),
  deleteAdvertiser: (id: number) => del(`/advertisers/${id}`),

  // Reports
  report: (q: ReportQuery) => get<ReportResult>(`/reports/plays${qs({ ...q })}`),
  reportCsv: async (q: ReportQuery): Promise<Blob> => (await raw('GET', `/reports/plays.csv${qs({ ...q })}`)).blob(),

  // App releases
  releases: () => get<Items<AppRelease>>('/app-releases'),
  releaseUploadUrl: (b: { versionCode: number; versionName: string; sizeBytes: number; notes?: string }) =>
    post<UploadTarget & { releaseId: number }>('/app-releases/upload-url', b),
  completeRelease: (id: number) => post<AppRelease>(`/app-releases/${id}/complete`),
  deleteRelease: (id: number) => del(`/app-releases/${id}`),

  // Global player settings
  playerSettings: () => get<PlayerSettings>('/settings'),
  savePlayerSettings: (b: PlayerSettingsUpdate) => request<PlayerSettings>('PUT', '/settings', b),

  // Leads (self-serve trial submissions / ticketing)
  submissions: (q?: { status?: SubmissionStatus | 'open'; deviceId?: number; assignedTo?: number; q?: string }) =>
    get<Items<Submission>>(`/submissions${qs(q)}`),
  submission: (id: number) => get<SubmissionDetail>(`/submissions/${id}`),
  updateSubmission: (id: number, b: { assignedTo?: number | null; note?: string }) =>
    patch<Submission>(`/submissions/${id}`, b),
  approveSubmission: (id: number) => post<Submission & { adId: number }>(`/submissions/${id}/approve`),
  rejectSubmission: (id: number, reason?: string) => post<Submission>(`/submissions/${id}/reject`, { reason }),

  // Team (users, roles, locations)
  users: (q?: { advertiserId?: number }) => get<Items<TeamUser>>(`/users${qs(q)}`),
  createUser: (b: TeamUserInput) => post<TeamUser>('/users', b),
  updateUser: (id: number, b: TeamUserInput) => patch<TeamUser>(`/users/${id}`, b),
  deactivateUser: (id: number) => del(`/users/${id}`),

  // Advertiser self-registrations (staff review)
  signups: (status: ReviewStatus = 'pending') => get<Items<Signup>>(`/signups${qs({ status })}`),
  approveSignup: (id: number, advertiserId?: number | null) => post<Signup>(`/signups/${id}/approve`, advertiserId ? { advertiserId } : {}),
  rejectSignup: (id: number, reason?: string) => post<Signup>(`/signups/${id}/reject`, { reason }),

  // Client portal (role 'client': everything is scoped to their own advertiser)
  client: {
    me: () => get<ClientMe>('/client/me'),
    screens: () => get<Items<ClientScreen>>('/client/screens'),
    ads: () => get<Items<ClientAd>>('/client/ads'),
    uploadUrl: (b: { filename: string; mimeType: string; sizeBytes: number; title?: string }) =>
      post<UploadTarget & { adId: number }>('/client/ads/upload-url', b),
    complete: (id: number, b: ClientAdRequest) => post<ClientAd>(`/client/ads/${id}/complete`, b),
    withdraw: (id: number) => del(`/client/ads/${id}`),
    report: (q: ReportQuery) => get<ReportResult>(`/client/reports/plays${qs({ ...q })}`),
    reportCsv: async (q: ReportQuery): Promise<Blob> => (await raw('GET', `/client/reports/plays.csv${qs({ ...q })}`)).blob(),
  },
};

/** PUT a file to a presigned URL with progress reporting (fetch has no upload progress). */
export function uploadToUrl(
  target: UploadTarget,
  file: Blob,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', target.uploadUrl);
    for (const [k, v] of Object.entries(target.headers ?? {})) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed (network error)'));
    xhr.send(file);
  });
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return 'Something went wrong';
}
