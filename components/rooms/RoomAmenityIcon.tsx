import { DoorOpen, Utensils } from 'lucide-react';

import { AmenityIcon } from '../AmenityIcon';

export function RoomAmenityIcon({
  name,
  className = 'size-4',
}: {
  name: string;
  className?: string;
}) {
  if (name === 'balcony') return <DoorOpen className={className} aria-hidden />;
  if (name === 'kitchenette')
    return <Utensils className={className} aria-hidden />;
  return <AmenityIcon name={name} className={className} />;
}
