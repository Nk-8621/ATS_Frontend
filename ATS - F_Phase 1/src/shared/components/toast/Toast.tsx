import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../icon/Icon';

type ToastKind = 'ok' | 'error';
interface ToastState {
  text: string;
  kind: ToastKind;
}

const ToastContext = createContext<(text: string, kind?: ToastKind) => void>(() => undefined);

/** One short confirmation at the bottom of the screen after an action ("Requisition created"). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number>();

  const show = useCallback((text: string, kind: ToastKind = 'ok') => {
    window.clearTimeout(timer.current);
    setToast({ text, kind });
    timer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={`toast${toast ? ' show' : ''}${toast?.kind === 'error' ? ' toast-err' : ''}`} role="status" aria-live="polite">
        {toast && (
          <>
            <Icon name={toast.kind === 'ok' ? 'circle-check' : 'alert'} />
            {toast.text}
          </>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
