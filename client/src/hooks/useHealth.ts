import { useQuery } from '@tanstack/react-query';
import { healthService } from '@/services/healthService';

export const healthKeys = { all: ['health'] as const };

export function useHealth() {
  return useQuery({
    queryKey: healthKeys.all,
    queryFn: healthService.getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });
}
