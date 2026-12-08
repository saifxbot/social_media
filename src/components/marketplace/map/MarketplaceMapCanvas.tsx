'use client';

/**
 * The Leaflet half of the map view. Kept in its own module so `MarketplaceMap` can pull
 * it in with `ssr: false` — Leaflet touches `window` at import time and would throw
 * during the server render otherwise.
 *
 * Markers are `divIcon` price bubbles rather than Leaflet's default pin. Two reasons:
 * the default icon resolves its PNGs by relative URL and breaks under the bundler, and a
 * price is what a buyer actually scans a marketplace map for.
 */
import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { ImageOff } from 'lucide-react';
import { formatPrice } from '@/lib/formatPrice';
import { GetMarketplaceListing } from '@/types/definitions';
import 'leaflet/dist/leaflet.css';

/** Centre of Pakistan — the fallback when there is nothing else to centre on. */
const FALLBACK_CENTER: [number, number] = [30.3753, 69.3451];
const FALLBACK_ZOOM = 5;
const FOCUSED_ZOOM = 12;

export interface MappableListing extends GetMarketplaceListing {
  latitude: number;
  longitude: number;
}

function priceIcon(listing: MappableListing) {
  // Escaped because the label is interpolated into marker HTML.
  const label = formatPrice(listing.price, listing.currency).replace(/[&<>"]/g, (char) => {
    const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
    return escapes[char];
  });

  return L.divIcon({
    className: 'marketplace-price-pin',
    html: `<span>${label}</span>`,
    // Sized loosely; the span carries the real width and the anchor centres it.
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/**
 * Frames the pins whenever the set changes. Runs as a child of MapContainer because
 * `useMap` is the only way to reach the instance react-leaflet created.
 */
function FitToListings({ listings }: { listings: MappableListing[] }) {
  const map = useMap();

  useEffect(() => {
    if (listings.length === 0) return;

    if (listings.length === 1) {
      map.setView([listings[0].latitude, listings[0].longitude], FOCUSED_ZOOM);
      return;
    }

    const bounds = L.latLngBounds(listings.map((listing) => [listing.latitude, listing.longitude]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: FOCUSED_ZOOM });
  }, [listings, map]);

  return null;
}

export function MarketplaceMapCanvas({ listings }: { listings: MappableListing[] }) {
  const center = useMemo<[number, number]>(() => {
    if (listings.length === 0) return FALLBACK_CENTER;
    return [listings[0].latitude, listings[0].longitude];
  }, [listings]);

  return (
    <MapContainer
      center={center}
      zoom={listings.length > 0 ? FOCUSED_ZOOM : FALLBACK_ZOOM}
      scrollWheelZoom
      className="h-full w-full rounded-2xl">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <FitToListings listings={listings} />

      {listings.map((listing) => (
        <Marker key={listing.id} position={[listing.latitude, listing.longitude]} icon={priceIcon(listing)}>
          <Popup>
            <Link href={`/marketplace/${listing.id}`} className="flex w-[210px] gap-2.5 no-underline">
              <span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                {listing.images[0] ? (
                  <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <ImageOff className="h-4 w-4" />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-foreground">
                  {formatPrice(listing.price, listing.currency)}
                </span>
                <span className="block truncate text-xs font-medium text-foreground">{listing.title}</span>
                {listing.location && (
                  <span className="block truncate text-[11px] text-muted-foreground">{listing.location}</span>
                )}
              </span>
            </Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
