import { useState, type FormEvent } from 'react';
import { MapPin, X } from 'lucide-react';
import type { Property, PropertyPurpose, PropertyType } from '../types';
import { apiRequest } from '../utils/api';
import { GALLERY_PRESETS, NIGERIAN_CITY_COORDS } from '../utils/format';
import { GoogleMapsView } from './GoogleMapsView';
import { PlacesSearchInput } from './PlacesSearchInput';

interface PostPropertyModalProps {
  onClose: () => void;
  onPropertyCreated: (property: Property) => void;
}

const PROPERTY_TYPES: PropertyType[] = [
  'Detached Duplex',
  'Terrace',
  'Penthouse',
  'Apartment',
  'Commercial',
  'Land',
];

const TITLE_DOCUMENTS = [
  "Governor's Consent",
  'Certificate of Occupancy (C of O)',
  'Registered Deed of Assignment',
  'Registered Survey Plan',
  'FCDA Allocation',
];

export function PostPropertyModal({
  onClose,
  onPropertyCreated,
}: PostPropertyModalProps) {
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState<PropertyPurpose>('sale');
  const [propertyType, setPropertyType] =
    useState<PropertyType>('Detached Duplex');
  const [priceNgn, setPriceNgn] = useState('250000000');
  const [city, setCity] = useState('Lagos');
  const [neighborhood, setNeighborhood] = useState('Lekki Phase 1');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 6.4478,
    lng: 3.4723,
  });
  const [bedrooms, setBedrooms] = useState('4');
  const [bathrooms, setBathrooms] = useState('5');
  const [areaSqm, setAreaSqm] = useState('450');
  const [titleDocument, setTitleDocument] = useState(TITLE_DOCUMENTS[0]);
  const [featuresText, setFeaturesText] = useState(
    '24/7 Power Backup, Fitted Kitchen, Paved Compound, Security Gatehouse'
  );
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState(GALLERY_PRESETS[1].url);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCityChange(nextCity: string) {
    setCity(nextCity);
    const preset = NIGERIAN_CITY_COORDS[nextCity];
    if (preset) {
      setNeighborhood(preset.defaultNeighborhood);
      setCoords({ lat: preset.lat, lng: preset.lng });
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ property: Property }>('/api/properties', {
        method: 'POST',
        body: JSON.stringify({
          title,
          purpose,
          propertyType,
          priceNgn: Number(priceNgn),
          city,
          state: NIGERIAN_CITY_COORDS[city]?.state || `${city} State`,
          neighborhood,
          address: address || `${neighborhood}, ${city}`,
          lat: coords.lat,
          lng: coords.lng,
          bedrooms: Number(bedrooms),
          bathrooms: Number(bathrooms),
          areaSqm: Number(areaSqm),
          titleDocument,
          features: featuresText
            .split(',')
            .map((f) => f.trim())
            .filter(Boolean),
          description,
          imageUrl,
        }),
      });
      onPropertyCreated(res.property);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to publish property.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-property-title"
    >
      <div className="bg-[#FAF9F6] rounded-2xl border border-stone-200 shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-20 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-stone-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2
              id="post-property-title"
              className="text-2xl font-semibold text-stone-900"
            >
              Publish a Nigerian Property Listing
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Pin the exact location on Google Maps so clients can discover and
              book inspections.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close publish modal"
            className="p-2 text-stone-500 hover:text-stone-900 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Listing Headline
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 4-Bedroom Semi-Detached Duplex, Chevron Drive"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Listing Purpose
                  </label>
                  <select
                    value={purpose}
                    onChange={(e) =>
                      setPurpose(e.target.value as PropertyPurpose)
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  >
                    <option value="sale">For Sale</option>
                    <option value="rent">For Rent (Annual)</option>
                    <option value="shortlet">Short Let (Nightly)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Property Type
                  </label>
                  <select
                    value={propertyType}
                    onChange={(e) =>
                      setPropertyType(e.target.value as PropertyType)
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  >
                    {PROPERTY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Price in Naira (₦)
                  </label>
                  <input
                    type="number"
                    required
                    min={10000}
                    value={priceNgn}
                    onChange={(e) => setPriceNgn(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Title Document
                  </label>
                  <select
                    value={titleDocument}
                    onChange={(e) => setTitleDocument(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  >
                    {TITLE_DOCUMENTS.map((doc) => (
                      <option key={doc} value={doc}>
                        {doc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Bedrooms
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Bathrooms
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Area (sqm)
                  </label>
                  <input
                    type="number"
                    min={20}
                    value={areaSqm}
                    onChange={(e) => setAreaSqm(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Architectural Photography Preset
                </label>
                <select
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                >
                  {GALLERY_PRESETS.map((preset) => (
                    <option key={preset.url} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Features (comma-separated)
                </label>
                <input
                  type="text"
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Property Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the architecture, power infrastructure, drainage, proximity to landmarks..."
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                />
              </div>
            </div>

            {/* Right Column: Location & Interactive Google Maps Pin */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    City
                  </label>
                  <select
                    value={city}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  >
                    {Object.keys(NIGERIAN_CITY_COORDS).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Neighborhood
                  </label>
                  <input
                    type="text"
                    required
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="e.g. Ikoyi, Gwarinpa, Wuse II"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Search Nigerian Street Address (Google Places)
                </label>
                <PlacesSearchInput
                  value={address}
                  onChange={setAddress}
                  placeholder="Type street name or estate in Nigeria..."
                  onPlaceSelect={(place) => {
                    setAddress(place.address);
                    setCoords({ lat: place.lat, lng: place.lng });
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-stone-700">
                    Click Map to Adjust Exact Pin
                  </span>
                  <span className="font-mono text-stone-500 tabular-nums flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#0F5132]" />
                    {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                  </span>
                </div>
                <GoogleMapsView
                  properties={[]}
                  selectedPropertyId={null}
                  onSelectProperty={() => {}}
                  onInspectProperty={() => {}}
                  pickerMode
                  pickerCoords={coords}
                  onPickCoords={setCoords}
                  heightClass="h-[320px]"
                />
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/70 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
