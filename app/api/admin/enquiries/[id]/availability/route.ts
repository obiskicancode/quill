import { NextRequest } from 'next/server';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { guardAdminApi } from '@/lib/auth/guards';
import { getRoomTypesWithDetails } from '@/lib/db/queries/content-data';
import { getAdminEnquiryAvailabilityData } from '@/lib/enquiries/enquiries-admin.repo';
import { formatNaira } from '@/lib/format';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { fetchAvailability } from '@/lib/rooms/availability';
import type {
  EnquiryAvailabilityDateSuggestion,
  EnquiryAvailabilityDTO,
  EnquiryAvailabilityRoomAlternative,
} from '@/types/enquiries-admin.types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminApi(request, { permission: 'enquiries.view' });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const enquiry = await getAdminEnquiryAvailabilityData(id);

  if (!enquiry) {
    return apiFail(404, ERROR_MESSAGES.ENQUIRY_NOT_FOUND, undefined, {
      noCache: true,
    });
  }

  if (!enquiry.checkIn || !enquiry.checkOut) {
    return apiOk<EnquiryAvailabilityDTO>(
      {
        isAvailable: false,
        unitsFree: 0,
        totalNaira: null,
        preferredRoomTypeName: null,
        checkedAt: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        alternatives: [],
        dateSuggestions: [],
        errorMessage:
          ERROR_MESSAGES.ENQUIRY_DOES_NOT_SPECIFY_CHECK_IN_AND_CHECK_OUT_DATES,
      },
      { noCache: true },
    );
  }

  try {
    const allRooms = (await getRoomTypesWithDetails()).map((r) => r.room);
    const stay = {
      checkIn: enquiry.checkIn,
      checkOut: enquiry.checkOut,
      adults: enquiry.guests ? Math.max(1, enquiry.guests) : 1,
      children: 0,
    };

    const availMap = await fetchAvailability(stay, allRooms);

    let preferredRoom = null;
    if (enquiry.roomTypeInterest) {
      const match = allRooms.find(
        (r) =>
          r.id === enquiry.roomTypeInterest ||
          r.name
            .toLowerCase()
            .includes(enquiry.roomTypeInterest!.toLowerCase()) ||
          enquiry
            .roomTypeInterest!.toLowerCase()
            .includes(r.name.toLowerCase()),
      );
      if (match) preferredRoom = match;
    }
    if (!preferredRoom && allRooms.length > 0) {
      preferredRoom = allRooms[0];
    }

    const preferredAvail = preferredRoom ? availMap[preferredRoom.id] : null;
    const isPreferredAvailable = preferredAvail?.status === 'available';
    const unitsFree =
      preferredAvail?.status === 'available' ? preferredAvail.remaining : 0;
    const totalNgn =
      preferredAvail?.status === 'available' ? preferredAvail.totalNgn : null;

    const alternatives: EnquiryAvailabilityRoomAlternative[] = [];
    for (const room of allRooms) {
      if (preferredRoom && room.id === preferredRoom.id) continue;
      const rAvail = availMap[room.id];
      if (rAvail?.status === 'available') {
        alternatives.push({
          id: room.id,
          name: room.name,
          isAvailable: true,
          unitsFree: rAvail.remaining,
          totalNaira: formatNaira(rAvail.totalNgn),
        });
      }
    }

    const dateSuggestions: EnquiryAvailabilityDateSuggestion[] = [];
    if (preferredAvail?.status === 'sold-out' && preferredAvail.suggestions) {
      for (const s of preferredAvail.suggestions) {
        dateSuggestions.push({
          checkIn: s.checkIn,
          checkOut: s.checkOut,
          isAvailable: true,
          unitsFree: 1,
          totalNaira: s.totalNgn !== null ? formatNaira(s.totalNgn) : 'N/A',
        });
      }
    }

    const result: EnquiryAvailabilityDTO = {
      isAvailable: isPreferredAvailable,
      unitsFree,
      totalNaira: totalNgn !== null ? formatNaira(totalNgn) : null,
      preferredRoomTypeName: preferredRoom?.name ?? 'Standard Room',
      checkedAt: new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      alternatives,
      dateSuggestions,
      errorMessage: null,
    };

    return apiOk(result, { noCache: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : ERROR_MESSAGES.AVAILABILITY_SERVICE_UNAVAILABLE;
    return apiOk<EnquiryAvailabilityDTO>(
      {
        isAvailable: false,
        unitsFree: 0,
        totalNaira: null,
        preferredRoomTypeName: null,
        checkedAt: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        alternatives: [],
        dateSuggestions: [],
        errorMessage: message,
      },
      { noCache: true },
    );
  }
}
