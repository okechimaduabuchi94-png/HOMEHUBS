import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search, X } from 'lucide-react';

export interface SelectedPlaceLocation {
  address: string;
  name: string;
  lat: number;
  lng: number;
}

interface PlacesSearchInputProps {
  value: string;
  onChange: (val: string) => void;
  onPlaceSelect?: (place: SelectedPlaceLocation) => void;
  placeholder?: string;
  className?: string;
}

function checkQuotaError(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export function PlacesSearchInput({
  value,
  onChange,
  onPlaceSelect,
  placeholder = 'Search Lagos, Abuja, Lekki, Maitama...',
  className = '',
}: PlacesSearchInputProps) {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = value.trim();

  useEffect(() => {
    if (!placesLib || trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['ng'],
        language: 'en',
        region: 'NG',
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsLoading(false);
          setIsOpen((res.suggestions || []).length > 0);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          checkQuotaError(err);
          setError('Location lookup unavailable right now.');
          console.error('Autocomplete request failed:', err);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!suggestion.placePrediction) return;
      const pred = suggestion.placePrediction;
      const label = pred.text.text;
      onChange(label);
      setIsOpen(false);
      setSuggestions([]);

      if (!onPlaceSelect) {
        sessionTokenRef.current = null;
        return;
      }

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          onPlaceSelect({
            address: place.formattedAddress || label,
            name: place.displayName || label,
            lat: loc.lat(),
            lng: loc.lng(),
          });
        }
      } catch (err: unknown) {
        checkQuotaError(err);
        console.error('Place detail fetch halted:', err);
      } finally {
        sessionTokenRef.current = null;
        lastFetchedKeyRef.current = null;
      }
    },
    [onChange, onPlaceSelect]
  );

  return (
    <div className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setSuggestions([]);
              setIsOpen(false);
            }}
            aria-label="Clear search"
            className="absolute right-2.5 p-1 text-stone-400 hover:text-stone-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && (suggestions.length > 0 || isLoading || error) && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-stone-200 rounded-lg shadow-lg z-40 overflow-hidden">
          {isLoading && (
            <div className="px-3.5 py-2.5 text-xs text-stone-500">
              Searching Nigerian neighborhoods...
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 text-xs text-stone-600 flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  lastFetchedKeyRef.current = null;
                  setRetryCount((c) => c + 1);
                }}
                className="text-[#0F5132] font-medium hover:underline ml-2"
              >
                Retry
              </button>
            </div>
          )}

          {suggestions.length > 0 && (
            <ul className="divide-y divide-stone-100 max-h-60 overflow-y-auto">
              {suggestions.map((suggestion, idx) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3.5 py-2.5 text-sm text-stone-800 hover:bg-stone-50 flex items-start gap-2.5 transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
                      <span className="truncate">{pred.text.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
