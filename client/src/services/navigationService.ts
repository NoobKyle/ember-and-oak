import type { CurrentUser, NotificationList, RecordPreview, RecordType, SearchResults } from '@/types';
import { apiClient } from './apiClient';

export const navigationService = {
  search: (q: string, signal?: AbortSignal) => apiClient.get<SearchResults>('/search', { query: { q }, signal }),
  record: (type: RecordType, id: string) => apiClient.get<RecordPreview>(`/records/${type}/${encodeURIComponent(id)}`),
  me: () => apiClient.get<CurrentUser>('/me'),
  notifications: () => apiClient.get<NotificationList>('/notifications'),
  markRead: (id: string) => apiClient.patch<NotificationList>(`/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => apiClient.post<NotificationList>('/notifications/read-all'),
};
