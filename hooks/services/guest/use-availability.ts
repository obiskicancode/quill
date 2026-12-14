'use client';

import { useQuery } from '@tanstack/react-query';

import { stayService } from '@/app/api/services/stay.service';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { queryKeys } from '@/hooks/services/query-keys';
import type {
  AvailabilityMap,
  RoomType,
  StayParams,
} from '@/types/rooms.types';

type AvailabilityStatus = 'idle' | 'loading' | 'ready' | 'error';

export function useAvailability(
  rooms: readonly Pick<RoomType, 'id'>[],
  stay: StayParams | null,
) {
  const roomIds = rooms.map((room) => room.id);
  const query = useQuery({
    queryKey: stay
      ? queryKeys.guest.availability(stay, roomIds)
      : queryKeys.guest.availability(
          { checkIn: '', checkOut: '', adults: 0, children: 0 },
          [],
        ),
    queryFn: async (): Promise<AvailabilityMap> => {
      if (!stay)
        throw new Error(
          ERROR_MESSAGES.A_STAY_IS_REQUIRED_TO_CHECK_AVAILABILITY,
        );
      const response = await stayService.availability({
        ...stay,
        rooms: roomIds,
      });
      return response.data;
    },
    enabled: Boolean(stay),
    staleTime: 30_000,
  });

  const status: AvailabilityStatus = !stay
    ? 'idle'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';

  return {
    status,
    data: query.data ?? null,
    retry: () => {
      void query.refetch();
    },
  };
}
