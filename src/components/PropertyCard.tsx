import { MapPin, ArrowUpRight, Sparkles } from 'lucide-react';
import type { Property, PropertyStatus } from '../types';
import { formatNaira, formatPurposeLabel } from '../utils/format';
import { PropertyImage } from './PropertyImage';

interface PropertyCardProps {
  property: Property;
  isSelected?: boolean;
  onSelect: (property: Property) => void;
  onFocusOnMap?: (property: Property) => void;
  isOwner?: boolean;
  onDelete?: (propertyId: string) => void;
  onStatusChange?: (propertyId: string, status: PropertyStatus) => void;
  onBoostProperty?: (property: Property) => void;
}

export function PropertyCard({
  property,
  isSelected = false,
  onSelect,
  onFocusOnMap,
  isOwner = false,
  onDelete,
  onStatusChange,
  onBoostProperty,
}: PropertyCardProps) {
  const isActivelyBoosted = Boolean(
    property.isBoosted &&
      (!property.boostExpiresAt ||
        new Date(property.boostExpiresAt).getTime() > Date.now())
  );

  return (
    <article
      className={`group bg-white rounded-xl overflow-hidden border transition-all duration-150 flex flex-col ${
        isSelected
          ? 'border-[#0F5132] ring-1 ring-[#0F5132]'
          : isActivelyBoosted
            ? 'border-amber-400/80 hover:border-amber-500 hover:-translate-y-0.5 hover:shadow-md'
            : 'border-stone-200 hover:border-stone-300 hover:-translate-y-0.5 hover:shadow-md'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(property)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132]"
      >
        <PropertyImage
          src={property.imageUrl}
          alt={property.title}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between text-white">
          <span className="text-base font-semibold tabular-nums tracking-tight">
            {formatNaira(property.priceNgn, property.pricePeriod)}
          </span>
          <span className="text-xs font-medium text-white/90">
            {property.status === 'under_offer'
              ? 'Under Offer'
              : property.status === 'closed'
                ? 'Closed'
                : formatPurposeLabel(property.purpose)}
          </span>
        </div>
      </button>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
            <span className="truncate">
              {property.neighborhood} · {property.city}
            </span>
            <span className="shrink-0 font-medium text-stone-700 flex items-center gap-1.5">
              {isActivelyBoosted && (
                <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                  <Sparkles className="w-3 h-3" />
                  Featured
                </span>
              )}
              {isActivelyBoosted && <span aria-hidden="true">·</span>}
              <span>{property.propertyType}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(property)}
            className="mt-1.5 text-left w-full group/title focus-visible:outline-none"
          >
            <h3 className="text-[15px] font-semibold text-stone-900 leading-snug line-clamp-2 group-hover/title:text-[#0F5132] transition-colors">
              {property.title}
            </h3>
          </button>

          <div className="mt-2.5 flex items-center gap-2 text-xs text-stone-600 tabular-nums">
            {property.bedrooms > 0 && (
              <>
                <span>{property.bedrooms} Beds</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {property.bathrooms > 0 && (
              <>
                <span>{property.bathrooms} Baths</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{property.areaSqm.toLocaleString()} sqm</span>
            <span aria-hidden="true">·</span>
            <span className="truncate text-stone-500">
              {property.titleDocument}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-stone-800 truncate">
              {property.agentName}
            </p>
            <p className="text-[11px] text-stone-500 truncate">
              {property.agentAgency}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onFocusOnMap && (
              <button
                type="button"
                onClick={() => onFocusOnMap(property)}
                title="Locate on map"
                className="p-2 text-stone-500 hover:text-[#0F5132] hover:bg-stone-100 rounded-lg transition-colors"
              >
                <MapPin className="w-4 h-4" />
              </button>
            )}
            {isOwner && onBoostProperty && (
              <button
                type="button"
                onClick={() => onBoostProperty(property)}
                className="px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap"
              >
                {isActivelyBoosted ? 'Boosted' : 'Boost'}
              </button>
            )}
            {isOwner && onStatusChange && (
              <select
                aria-label="Listing availability status"
                value={property.status}
                onChange={(e) =>
                  onStatusChange(property.id, e.target.value as PropertyStatus)
                }
                className="px-2 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
              >
                <option value="available">Available</option>
                <option value="under_offer">Under Offer</option>
                <option value="closed">Closed</option>
              </select>
            )}
            {isOwner && onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(property.id)}
                className="px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Remove
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelect(property)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-[#0F5132]/8 hover:bg-[#0F5132]/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Inspect
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
