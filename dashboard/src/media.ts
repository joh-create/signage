export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
export const ACCEPTED_TYPES = ['video/mp4', 'image/jpeg', 'image/png', 'image/webp'];

export interface MediaInfo { durationMs?: number; width?: number; height?: number }

/** Reads duration (video) and dimensions locally before upload. Never rejects. */
export function probeMedia(file: File): Promise<MediaInfo> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const done = (info: MediaInfo) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(info);
    };
    const timer = setTimeout(() => done({}), 15000);

    if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.onloadedmetadata = () =>
        done({
          durationMs: Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : undefined,
          width: v.videoWidth || undefined,
          height: v.videoHeight || undefined,
        });
      v.onerror = () => done({});
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => done({});
      img.src = url;
    }
  });
}

export function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return `Unsupported type ${file.type || 'unknown'} (use MP4, JPG, PNG or WebP)`;
  if (file.size > MAX_UPLOAD_BYTES) return 'File is larger than 500 MB';
  return null;
}

export function titleFromFilename(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || name;
}
