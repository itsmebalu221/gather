'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { api, setCsrf, type Session } from '@/lib/api';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';
const ToastContext = createContext<(message: string, error?: boolean) => void>(() => {});
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15000, retry: 1, refetchOnWindowFocus: false } },
      }),
  );
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  function notify(message: string, error = false) {
    setToast({ message, error });
  }
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <QueryClientProvider client={client}>
      <ToastContext.Provider value={notify}>
        {children}
        {toast && (
          <div
            className={`toast ${toast.error ? 'toast-error' : ''}`}
            role={toast.error ? 'alert' : 'status'}
          >
            {toast.error ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
            <span>{toast.message}</span>
            <button aria-label="Dismiss notification" onClick={() => setToast(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
export const useToast = () => useContext(ToastContext);
export function useSession() {
  return useQuery<Session>({
    queryKey: ['session'],
    queryFn: async () => {
      const data = await api<Session>('/auth/session');
      setCsrf(data.csrfToken);
      return data;
    },
  });
}
