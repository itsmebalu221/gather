'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../providers';
import { api, type EventRecord } from '@/lib/api';
import { defaultCampaign, themePresets, type Campaign } from '@/lib/campaigns';
const subscribe = (fn: () => void) => {
  window.addEventListener('storage', fn);
  window.addEventListener('gather:city', fn);
  return () => {
    window.removeEventListener('storage', fn);
    window.removeEventListener('gather:city', fn);
  };
};
function citySnapshot() {
  try {
    return localStorage.getItem('gather:city') || '';
  } catch {
    return '';
  }
}
export function useCity() {
  const city = useSyncExternalStore(subscribe, citySnapshot, () => '');
  return {
    city,
    setCity(value: string) {
      try {
        localStorage.setItem('gather:city', value);
      } catch {}
      window.dispatchEvent(new Event('gather:city'));
    },
  };
}
export function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
export function useCampaign() {
  const query = useQuery<{ campaign: Campaign | null }>({
    queryKey: ['discovery-config'],
    queryFn: () => api('/discovery-config'),
    staleTime: 30000,
    refetchInterval: 60000,
  });
  const active = query.data?.campaign;
  const campaign = active && new Date(active.endsAt) > new Date() ? active : defaultCampaign;
  return { campaign, preset: themePresets[campaign.theme] || themePresets.evergreen };
}
export function useSaved() {
  const session = useSession(),
    client = useQueryClient(),
    key = ['saved-event-ids', session.data?.user?.id];
  const ids = useQuery<string[]>({
    queryKey: key,
    queryFn: () => api('/me/saved-event-ids'),
    enabled: !!session.data?.user,
  });
  const mutation = useMutation({
    mutationFn: ({ event, saved }: { event: EventRecord; saved: boolean }) =>
      api(`/me/saved-events/${event.id}`, {
        method: saved ? 'DELETE' : 'PUT',
        body: saved ? undefined : JSON.stringify({}),
      }),
    onMutate: async ({ event, saved }) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<string[]>(key);
      client.setQueryData<string[]>(key, (old = []) =>
        saved ? old.filter((id) => id !== event.id) : [...old, event.id],
      );
      return { previous };
    },
    onError: (_error, _input, context) => client.setQueryData(key, context?.previous),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ['saved-event-ids'] });
      client.invalidateQueries({ queryKey: ['saved-events'] });
    },
  });
  return {
    ids: ids.data || [],
    user: session.data?.user,
    busy: mutation.isPending,
    toggle: (event: EventRecord) =>
      mutation.mutateAsync({ event, saved: (ids.data || []).includes(event.id) }),
  };
}
