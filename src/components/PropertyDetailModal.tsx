import { useState, type FormEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import type {
  InspectionBooking,
  InspectionMode,
  Property,
  UserPublic,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatNaira, formatPurposeLabel } from '../utils/format';
import { GoogleMapsView } from './GoogleMapsView';
import { PropertyImage } from './PropertyImage';

interface PropertyDetailModalProps {
  property: Property;
  currentUser: UserPublic | null;
  onClose: () => void;
  onBookingCreated: (booking: InspectionBooking) => void;
  onConnectAgent: (agentId: string, property: Property) => void;
}

const TIME_SLOTS = ['09:30 AM', '11:30 AM', '02:00 PM', '04:00 PM'];

export function PropertyDetailModal({
  property,
  currentUser,
  onClose,
  onBookingCreated,
  onConnectAgent,
}: PropertyDetailModalProps) {
  const tomorrow = new Date(Date.now() + 86400000 * 2)
    .toISOString()
    .slice(0, 10);

  const [preferredDate, setPreferredDate] = useState(tomorrow);
  const [preferredTime, setPreferredTime] = useState(TIME_SLOTS[1]);
  const [mode, setMode] = useState<InspectionMode>('in_person');
  const [clientName, setClientName] = useState(currentUser?.name || '');
  const [clientEmail, setClientEmail] = useState(currentUser?.email || '');
  const [clientPhone, setClientPhone] = useState(currentUser?.phone || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] =
    useState<InspectionBooking | null>(null);

  const isOwnListing = currentUser?.id === property.agentId;

  async function handleBookSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ inspection: InspectionBooking }>(
        '/api/inspections',
        {
          method: 'POST',
          body: JSON.stringify({
            propertyId: property.id,
            preferredDate,
            preferredTime,
            mode,
            clientName,
            clientEmail,
            clientPhone,
            notes,
          }),
        }
      );
      setConfirmedBooking(res.inspection);
      onBookingCreated(res.inspection);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to book inspection.'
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
      aria-labelledby="property-modal-title"
    >
      <div className="bg-[#FAF9F6] rounded-2xl border border-stone-200 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-20 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-stone-200 px-5 sm:px-7 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-stone-500 truncate">
              {formatPurposeLabel(property.purpose)} · {property.propertyType} ·{' '}
              {property.neighborhood}, {property.city}
            </p>
            <h2
              id="property-modal-title"
              className="text-xl sm:text-2xl font-semibold text-stone-900 truncate"
            >
              {property.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-7">
          {/* Left Column: Imagery, Specs, Map, Agent Card */}
          <div className="lg:col-span-7 space-y-6">
            <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              <PropertyImage
                src={property.imageUrl}
                alt={property.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-stone-200">
              <div>
                <p className="text-xs text-stone-500">Asking Price</p>
                <p className="text-2xl sm:text-3xl font-semibold text-[#0F5132] tabular-nums mt-0.5">
                  {formatNaira(property.priceNgn, property.pricePeriod)}
                </p>
              </div>
              <div className="flex items-center gap-4 text-sm text-stone-700 tabular-nums">
                {property.bedrooms > 0 && (
                  <span>
                    <strong className="font-semibold text-stone-900">
                      {property.bedrooms}
                    </strong>{' '}
                    Beds
                  </span>
                )}
                {property.bathrooms > 0 && (
                  <span>
                    <strong className="font-semibold text-stone-900">
                      {property.bathrooms}
                    </strong>{' '}
                    Baths
                  </span>
                )}
                <span>
                  <strong className="font-semibold text-stone-900">
                    {property.areaSqm.toLocaleString()}
                  </strong>{' '}
                  sqm
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-stone-900 mb-2">
                Architectural Overview & Title
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                {property.description}
              </p>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">Street Address</span>
                  <span className="font-medium text-stone-900 mt-0.5 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    {property.address}
                  </span>
                </div>
                <div className="p-3 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">Title Document</span>
                  <span className="font-medium text-stone-900 mt-0.5 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    {property.titleDocument}
                  </span>
                </div>
              </div>

              {property.features.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs text-stone-500 mb-1.5">Key Features</p>
                  <p className="text-sm text-stone-700">
                    {property.features.join(' · ')}
                  </p>
                </div>
              )}
            </div>

            {/* Embedded Google Map Pin */}
            <div>
              <h3 className="text-sm font-semibold text-stone-900 mb-2.5">
                Location on Google Maps
              </h3>
              <GoogleMapsView
                properties={[property]}
                selectedPropertyId={property.id}
                focusCoords={{ lat: property.lat, lng: property.lng }}
                onSelectProperty={() => {}}
                onInspectProperty={() => {}}
                heightClass="h-[240px]"
              />
            </div>

            {/* Agent Connection Card */}
            <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-stone-900">
                    {property.agentName}
                  </p>
                  {property.agentVerified && (
                    <span className="text-xs text-[#0F5132] font-medium">
                      · Verified Agent
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  {property.agentAgency} · {property.agentPhone}
                </p>
              </div>
              {!isOwnListing && (
                <button
                  type="button"
                  onClick={() => onConnectAgent(property.agentId, property)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Connect & Message Agent
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Contiguous Inspection Booking Form */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 sticky top-20">
              {confirmedBooking ? (
                <div className="py-4 space-y-4">
                  <div className="w-10 h-10 rounded-full bg-[#0F5132]/10 text-[#0F5132] flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-stone-900">
                      Inspection Requested
                    </h3>
                    <p className="text-sm text-stone-600 mt-1">
                      Your{' '}
                      {confirmedBooking.mode === 'virtual'
                        ? 'live video walkthrough'
                        : 'in-person tour'}{' '}
                      with <strong>{property.agentName}</strong> is scheduled for{' '}
                      <span className="tabular-nums font-medium">
                        {confirmedBooking.preferredDate} at{' '}
                        {confirmedBooking.preferredTime}
                      </span>
                      .
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-stone-200 text-xs text-stone-600 space-y-1">
                    <p>
                      Booking Ref:{' '}
                      <span className="font-mono text-stone-900">
                        {confirmedBooking.id}
                      </span>
                    </p>
                    <p>Status: Awaiting Agent Confirmation</p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onConnectAgent(property.agentId, property)}
                      className="flex-1 py-2.5 px-4 text-xs font-medium bg-[#0F5132] text-white rounded-lg hover:bg-[#0A3622] transition-colors"
                    >
                      Message {property.agentName.split(' ')[0]}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="py-2.5 px-4 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBookSubmit} className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold text-stone-900">
                      Book a Property Inspection
                    </h3>
                    <p className="text-xs text-stone-500 mt-1">
                      Schedule an escorted physical viewing or a live video
                      walkthrough directly with {property.agentName}.
                    </p>
                  </div>

                  {/* Tour Mode Toggle */}
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Inspection Format
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setMode('in_person')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          mode === 'in_person'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        In-Person Tour
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('virtual')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          mode === 'virtual'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        <Video className="w-3.5 h-3.5" />
                        Video Walkthrough
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Preferred Date
                      </label>
                      <input
                        type="date"
                        required
                        min={new Date().toISOString().slice(0, 10)}
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Time Slot
                      </label>
                      <select
                        value={preferredTime}
                        onChange={(e) => setPreferredTime(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Chidi Okonkwo"
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Nigerian Phone / WhatsApp
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          required
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="+234 803 000 0000"
                          className="w-full pl-8 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Questions for the Agent (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ask about title verification, service charge, or landmark directions..."
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || isOwnListing}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {isOwnListing
                      ? 'This is your listing'
                      : submitting
                        ? 'Submitting Request...'
                        : 'Request Inspection'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
