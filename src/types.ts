export type UserRole = 'client' | 'agent' | 'admin';

export type PropertyPurpose = 'sale' | 'rent' | 'shortlet';

export type PropertyType =
  | 'Detached Duplex'
  | 'Terrace'
  | 'Penthouse'
  | 'Apartment'
  | 'Commercial'
  | 'Land';

export type PropertyStatus = 'available' | 'under_offer' | 'closed';

export type InspectionMode = 'in_person' | 'virtual';

export type InspectionStatus =
  | 'pending'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'declined'
  | 'cancelled';

export type SubscriptionStatus = 'inactive' | 'pending' | 'active';

export type PaymentMethodId = 'card' | 'bank_transfer' | 'ussd';

export type PaymentKind = 'subscription' | 'property_boost';

export type PaymentStatus = 'paid' | 'pending_verification' | 'rejected';

export interface BoostTierConfig {
  id: string;
  label: string;
  days: number;
  priceNgn: number;
  description: string;
}

export interface AppConfig {
  appName: string;
  announcementEnabled: boolean;
  announcementText: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  supportEmail: string;
  supportPhone: string;
  monthlySubscriptionPriceNgn: number;
  monthlySubscriptionPerks: string;
  boostTiers: BoostTierConfig[];
  enabledPaymentMethods: PaymentMethodId[];
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  gatewayProviderLabel: string;
  updatedAt: string;
}

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  agencyName?: string;
  licenseRef?: string;
  city?: string;
  neighborhoods?: string[];
  bio?: string;
  verifiedAgent?: boolean;
  responseTime?: string;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionExpiresAt?: string;
  createdAt: string;
}

export interface AgentSummary extends UserPublic {
  activeListingsCount: number;
}

export interface Property {
  id: string;
  agentId: string;
  agentName: string;
  agentAgency: string;
  agentPhone: string;
  agentVerified: boolean;
  title: string;
  purpose: PropertyPurpose;
  propertyType: PropertyType;
  priceNgn: number;
  pricePeriod: 'total' | 'year' | 'night';
  city: string;
  state: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  titleDocument: string;
  features: string[];
  description: string;
  imageUrl: string;
  status: PropertyStatus;
  isBoosted?: boolean;
  boostTierLabel?: string;
  boostExpiresAt?: string;
  createdAt: string;
}

export interface InspectionBooking {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyNeighborhood: string;
  propertyImageUrl: string;
  propertyPriceNgn: number;
  propertyPricePeriod: 'total' | 'year' | 'night';
  agentId: string;
  agentName: string;
  agentAgency: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  preferredDate: string;
  preferredTime: string;
  mode: InspectionMode;
  notes: string;
  status: InspectionStatus;
  agentNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  propertyId?: string;
  propertyTitle?: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId: string;
  recipientName: string;
  body: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  kind: PaymentKind;
  method: PaymentMethodId;
  amountNgn: number;
  reference: string;
  status: PaymentStatus;
  propertyId?: string;
  propertyTitle?: string;
  boostTierId?: string;
  boostDays?: number;
  payerNote?: string;
  maskedCardLast4?: string;
  createdAt: string;
  updatedAt: string;
}
