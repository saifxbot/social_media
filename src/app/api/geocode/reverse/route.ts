/**
 * GET /api/geocode/reverse?lat=&lng=
 * Turns coordinates from "Use my location" into a short city/area label.
 */
import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { formatGeocodedLocation, GeocodedAddress, GeocodedNameDetails } from '@/lib/reverseGeocode';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get('lat'));
  const lng = Number(searchParams.get('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: 'Invalid coordinates.' }, { status: 400 });
  }

  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('zoom', '14');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('namedetails', '1');
  url.searchParams.set('accept-language', 'en');

  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
        'User-Agent': 'AmanahMarketplace/1.0 (https://amanah.app)',
      },
      next: { revalidate: 86_400 },
    });

    if (!res.ok) {
      return NextResponse.json({ location: 'Current location' });
    }

    const data = (await res.json()) as {
      address?: GeocodedAddress;
      display_name?: string;
      namedetails?: GeocodedNameDetails;
    };
    return NextResponse.json({
      location: formatGeocodedLocation(data.address, data.display_name, data.namedetails),
    });
  } catch (error) {
    console.error('[GET /api/geocode/reverse]', error);
    return NextResponse.json({ location: 'Current location' });
  }
}
