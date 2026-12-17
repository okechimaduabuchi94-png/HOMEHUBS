import type { InspectionStatus, PropertyPurpose } from '../types';

export function formatNaira(
  amount: number,
  period: 'total' | 'year' | 'night' = 'total'
): string {
  const formatted = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount);

  if (period === 'year') return `${formatted} / yr`;
  if (period === 'night') return `${formatted} / night`;
  return formatted;
}

export function formatCompactNaira(
  amount: number,
  period: 'total' | 'year' | 'night' = 'total'
): string {
  let base: string;
  if (amount >= 1_000_000_000) {
    base = `₦${(amount / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  } else if (amount >= 1_000_000) {
    base = `₦${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (amount >= 1_000) {
    base = `₦${Math.round(amount / 1_000)}k`;
  } else {
    base = `₦${amount}`;
  }
  if (period === 'year') return `${base}/yr`;
  if (period === 'night') return `${base}/nt`;
  return base;
}

export function formatPurposeLabel(purpose: PropertyPurpose): string {
  if (purpose === 'rent') return 'For Rent';
  if (purpose === 'shortlet') return 'Short Let';
  return 'For Sale';
}

export function formatInspectionStatus(status: InspectionStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'confirmed':
      return {
        label: 'Confirmed',
        tone: 'text-[#0F5132] bg-[#0F5132]/10 border-[#0F5132]/20',
      };
    case 'rescheduled':
      return {
        label: 'New Time Proposed',
        tone: 'text-amber-800 bg-amber-50 border-amber-200',
      };
    case 'completed':
      return {
        label: 'Completed',
        tone: 'text-stone-700 bg-stone-100 border-stone-200',
      };
    case 'declined':
      return {
        label: 'Declined',
        tone: 'text-rose-800 bg-rose-50 border-rose-200',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        tone: 'text-stone-500 bg-stone-100 border-stone-200',
      };
    default:
      return {
        label: 'Awaiting Confirmation',
        tone: 'text-amber-900 bg-amber-50 border-amber-200',
      };
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-NG', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const NIGERIAN_CITY_COORDS: Record<
  string,
  { lat: number; lng: number; state: string; defaultNeighborhood: string }
> = {
  Lagos: {
    lat: 6.4549,
    lng: 3.4346,
    state: 'Lagos State',
    defaultNeighborhood: 'Lekki Phase 1',
  },
  Abuja: {
    lat: 9.0765,
    lng: 7.4721,
    state: 'FCT Abuja',
    defaultNeighborhood: 'Maitama',
  },
  'Port Harcourt': {
    lat: 4.8242,
    lng: 6.9936,
    state: 'Rivers State',
    defaultNeighborhood: 'New GRA',
  },
  Ibadan: {
    lat: 7.4192,
    lng: 3.9145,
    state: 'Oyo State',
    defaultNeighborhood: 'Old Bodija',
  },
};

export const GALLERY_PRESETS = [
  {
    label: 'Ikoyi Limestone Villa',
    url: '/src/assets/images/hero_ikoyi_villa_1797536400077.jpg',
  },
  {
    label: 'Lekki Smart Duplex',
    url: '/src/assets/images/prop_lekki_duplex_1797536400091.jpg',
  },
  {
    label: 'Maitama Sandstone Atrium',
    url: '/src/assets/images/prop_maitama_residence_1797536401080.jpg',
  },
  {
    label: 'Victoria Island Waterfront',
    url: '/src/assets/images/prop_vi_penthouse_1797536400787.jpg',
  },
  {
    label: 'Ikeja GRA Terrace',
    url: '/src/assets/images/prop_ikeja_terrace_1797536401437.jpg',
  },
  {
    label: 'Port Harcourt Courtyard',
    url: '/src/assets/images/prop_portharcourt_estate_1797536401284.jpg',
  },
];
