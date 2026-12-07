import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Info } from 'lucide-react';

type Tone = 'ok' | 'error' | 'info';
interface ToastItem { id: number; message: string; tone: Tone }

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});
const ICON = { ok: Check, error: AlertTriangle, info: Info };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((message: string, tone: Tone = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, message, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 4000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      {/* Polite live region: announced without stealing focus. */}
      <div className="toasts" aria-live="polite" role="status">
        {items.map((t) => {
          const Icon = ICON[t.tone];
          return (
            <div key={t.id} className={`toast toast-${t.tone}`}>
              <span className="toast-icon" aria-hidden><Icon size={13} strokeWidth={3} /></span>
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
