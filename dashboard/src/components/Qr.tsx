import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Renders a QR code for `value` as a crisp PNG, generated locally (no external service). */
export function Qr({ value, size = 192, className }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#ffffff' },
    })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [value, size]);

  if (failed) return <div className={`qr-fallback ${className ?? ''}`} style={{ width: size, height: size }}>QR unavailable</div>;
  if (!src) return <div className={`qr-skeleton ${className ?? ''}`} style={{ width: size, height: size }} />;
  return <img className={`qr-img ${className ?? ''}`} src={src} width={size} height={size} alt="QR code" />;
}
