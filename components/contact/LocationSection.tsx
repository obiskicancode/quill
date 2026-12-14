import { getHotelSettings, getLandmarks } from '@/lib/content/data';

import { MapCard } from '../MapCard';

export async function LocationSection() {
  const [settings, landmarks] = await Promise.all([
    getHotelSettings(),
    getLandmarks(4),
  ]);

  return (
    <MapCard
      heading="Location"
      landmarks={landmarks}
      directionsText={settings.directionsText}
      airportNote={settings.nearestAirportNote}
    />
  );
}
