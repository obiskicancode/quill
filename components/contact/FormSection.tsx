import { getHotelSettings } from '@/lib/content/data';
import { getRoomTypeOptions } from '@/lib/db/queries/content-data';

import { ContactForm } from './ContactForm';

interface FormSectionProps {
  topic: string | null;
  room: string | null;
  bookingRef: string | null;
}

export async function FormSection({
  topic,
  room,
  bookingRef,
}: FormSectionProps) {
  const [hotel, rooms] = await Promise.all([
    getHotelSettings(),
    getRoomTypeOptions(),
  ]);
  return (
    <ContactForm
      initialTopic={topic}
      initialRoom={room}
      initialRef={bookingRef}
      rooms={rooms}
      responseHours={hotel.enquiryResponseHours}
      whatsappHref={`https://wa.me/${hotel.whatsappNumber}?text=${encodeURIComponent(hotel.whatsappPrefillMessage)}`}
    />
  );
}
