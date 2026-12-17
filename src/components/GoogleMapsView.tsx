import { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiIsLoaded,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';
import type { Property } from '../types';
import { formatCompactNaira, formatNaira } from '../utils/format';
import { PropertyImage } from './PropertyImage';

interface GoogleMapsViewProps {
  properties: Property[];
  selectedPropertyId: string | null;
  onSelectProperty: (property: Property) => void;
  onInspectProperty: (property: Property) => void;
  focusCoords?: { lat: number; lng: number } | null;
  pickerMode?: boolean;
  pickerCoords?: { lat: number; lng: number };
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
}

function MapCameraSync({
  focusCoords,
  properties,
}: {
  focusCoords?: { lat: number; lng: number } | null;
  properties: Property[];
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (focusCoords) {
      map.panTo(focusCoords);
      map.setZoom(13);
      return;
    }
    if (properties.length === 1) {
      map.panTo({ lat: properties[0].lat, lng: properties[0].lng });
      map.setZoom(13);
    } else if (properties.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      properties.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
      map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
    }
  }, [map, focusCoords, properties]);

  return null;
}

function PropertyMarkerItem({
  property,
  isSelected,
  zIndex,
  isActiveInfo,
  onMarkerActivate,
}: {
  property: Property;
  isSelected: boolean;
  zIndex: number;
  isActiveInfo: boolean;
  onMarkerActivate: (
    property: Property,
    marker: google.maps.marker.AdvancedMarkerElement
  ) => void;
}) {
  const [markerEl, setMarkerEl] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const refCallback = useCallback(
    (m: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerEl(m);
    },
    []
  );

  const isBoosted = Boolean(
    property.isBoosted &&
      (!property.boostExpiresAt ||
        new Date(property.boostExpiresAt).getTime() > Date.now())
  );

  return (
    <AdvancedMarker
      ref={refCallback}
      position={{ lat: property.lat, lng: property.lng }}
      zIndex={isSelected || isActiveInfo ? 1000 : isBoosted ? 500 + zIndex : zIndex}
      title={property.title}
      onClick={() => {
        if (markerEl) {
          onMarkerActivate(property, markerEl);
        }
      }}
    >
      <div
        className={`px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums shadow-md border transition-transform duration-150 cursor-pointer whitespace-nowrap ${
          isSelected || isActiveInfo
            ? 'bg-[#0F5132] text-white border-[#0A3622] scale-110'
            : isBoosted
              ? 'bg-amber-50 text-amber-950 border-amber-500 ring-1 ring-amber-400/60 hover:bg-amber-500 hover:text-white'
              : 'bg-white text-stone-900 border-stone-300 hover:bg-stone-900 hover:text-white'
        }`}
      >
        {isBoosted ? '★ ' : ''}
        {formatCompactNaira(property.priceNgn, property.pricePeriod)}
      </div>
    </AdvancedMarker>
  );
}

export function GoogleMapsView({
  properties,
  selectedPropertyId,
  onSelectProperty,
  onInspectProperty,
  focusCoords,
  pickerMode = false,
  pickerCoords,
  onPickCoords,
  heightClass = 'h-[520px]',
}: GoogleMapsViewProps) {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();

  const [activeInfo, setActiveInfo] = useState<{
    property: Property;
    marker: google.maps.marker.AdvancedMarkerElement;
  } | null>(null);

  const handleMarkerActivate = useCallback(
    (
      property: Property,
      marker: google.maps.marker.AdvancedMarkerElement
    ) => {
      setActiveInfo({ property, marker });
      onSelectProperty(property);
    },
    [onSelectProperty]
  );

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div
        className={`${heightClass} w-full rounded-xl border border-stone-200 bg-stone-100 flex flex-col items-center justify-center p-6 text-center`}
      >
        <MapPin className="w-8 h-8 text-stone-400 mb-2" />
        <p className="text-sm font-medium text-stone-800">
          Interactive map unavailable right now
        </p>
        <p className="text-xs text-stone-500 mt-1 max-w-sm">
          Property locations and coordinates remain accessible in the listings
          grid.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${heightClass} w-full rounded-xl overflow-hidden border border-stone-200 bg-stone-100 relative`}
    >
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-stone-500 z-10 bg-stone-100/80">
          Loading Nigeria property map...
        </div>
      )}

      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={pickerCoords || { lat: 6.5244, lng: 3.3792 }}
        defaultZoom={pickerMode ? 12 : 6}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        className="w-full h-full"
        onClick={(ev) => {
          if (pickerMode && onPickCoords && ev.detail.latLng) {
            onPickCoords({
              lat: Number(ev.detail.latLng.lat.toFixed(6)),
              lng: Number(ev.detail.latLng.lng.toFixed(6)),
            });
          } else {
            setActiveInfo(null);
          }
        }}
      >
        {!pickerMode && (
          <MapCameraSync focusCoords={focusCoords} properties={properties} />
        )}

        {pickerMode && pickerCoords && (
          <AdvancedMarker position={pickerCoords} title="Selected Property Location">
            <div className="w-8 h-8 rounded-full bg-[#0F5132] border-2 border-white shadow-lg flex items-center justify-center text-white">
              <MapPin className="w-4 h-4" />
            </div>
          </AdvancedMarker>
        )}

        {!pickerMode &&
          properties.map((property, index) => (
            <PropertyMarkerItem
              key={property.id}
              property={property}
              isSelected={selectedPropertyId === property.id}
              zIndex={index + 1}
              isActiveInfo={activeInfo?.property.id === property.id}
              onMarkerActivate={handleMarkerActivate}
            />
          ))}

        {!pickerMode && activeInfo && (
          <InfoWindow
            anchor={activeInfo.marker}
            maxWidth={270}
            onCloseClick={() => setActiveInfo(null)}
          >
            <div className="p-0.5 max-w-[248px]">
              <PropertyImage
                src={activeInfo.property.imageUrl}
                alt={activeInfo.property.title}
                className="w-full h-28 object-cover rounded-md mb-2"
              />
              <p className="text-xs text-stone-500">
                {activeInfo.property.neighborhood} · {activeInfo.property.city}
              </p>
              <h4 className="text-sm font-semibold text-stone-900 leading-snug mt-0.5 line-clamp-2">
                {activeInfo.property.title}
              </h4>
              <p className="text-sm font-semibold text-[#0F5132] tabular-nums mt-1">
                {formatNaira(
                  activeInfo.property.priceNgn,
                  activeInfo.property.pricePeriod
                )}
              </p>
              <button
                type="button"
                onClick={() => onInspectProperty(activeInfo.property)}
                className="mt-2.5 w-full py-1.5 px-3 bg-[#0F5132] text-white text-xs font-medium rounded-md hover:bg-[#0A3622] transition-colors"
              >
                View & Book Inspection
              </button>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}
