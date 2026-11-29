import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { navigationService } from '@/services/navigationService';
import type { RecordType } from '@/types';

export const navigationKeys = {
  me: ['me'] as const,
  notifications: ['notifications'] as const,
  search: (q: string) => ['search', q] as const,
  record: (type: RecordType, id: string) => ['record', type, id] as const,
};

export function useCurrentUser() {
  return useQuery({ queryKey: navigationKeys.me, queryFn: navigationService.me, staleTime: 5 * 60_000 });
}

export function useNotifications() {
  return useQuery({ queryKey: navigationKeys.notifications, queryFn: navigationService.notifications, refetchInterval: 60_000 });
}

export function useMarkNotificationRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => navigationService.markRead(id),
    onSuccess: (data) => client.setQueryData(navigationKeys.notifications, data),
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: navigationService.markAllRead,
    onSuccess: (data) => client.setQueryData(navigationKeys.notifications, data),
  });
}

export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function useGlobalSearch(query: string) {
  const q = useDebouncedValue(query.trim());
  return useQuery({
    queryKey: navigationKeys.search(q),
    queryFn: ({ signal }) => navigationService.search(q, signal),
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useRecordPreview(type: RecordType, id: string | undefined) {
  return useQuery({
    queryKey: navigationKeys.record(type, id ?? ''),
    queryFn: () => navigationService.record(type, id!),
    enabled: Boolean(id),
  });
}
