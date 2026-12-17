import { useState } from 'react';
import { Calendar, Check, Clock, MessageSquare, Video, X } from 'lucide-react';
import type { InspectionBooking, InspectionStatus, UserPublic } from '../types';
import { apiRequest } from '../utils/api';
import {
  formatInspectionStatus,
  formatNaira,
} from '../utils/format';
import { PropertyImage } from './PropertyImage';

interface InspectionsPanelProps {
  inspections: InspectionBooking[];
  currentUser: UserPublic | null;
  loading: boolean;
  onUpdateBooking: (updated: InspectionBooking) => void;
  onMessageUser: (recipientId: string, propertyId: string) => void;
  onOpenAuth: () => void;
  onBrowseListings: () => void;
}

export function InspectionsPanel({
  inspections,
  currentUser,
  loading,
  onUpdateBooking,
  onMessageUser,
  onOpenAuth,
  onBrowseListings,
}: InspectionsPanelProps) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [rescheduleOpenId, setRescheduleOpenId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('11:30 AM');
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <section className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 text-center">
        <div className="bg-white rounded-2xl border border-stone-200 p-10 space-y-4">
          <Calendar className="w-9 h-9 text-[#0F5132] mx-auto" strokeWidth={1.5} />
          <h2 className="text-2xl font-semibold text-stone-900">
            Track and manage property inspections
          </h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Sign in as a Buyer/Renter to follow your scheduled site tours, or as
            a Real Estate Agent to confirm and coordinate client viewings.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
            >
              Sign In to View Inspections
            </button>
          </div>
        </div>
      </section>
    );
  }

  async function handleStatusChange(
    bookingId: string,
    status: InspectionStatus,
    overrides?: { preferredDate?: string; preferredTime?: string }
  ) {
    setError(null);
    setUpdatingId(bookingId);
    try {
      const res = await apiRequest<{ inspection: InspectionBooking }>(
        `/api/inspections/${bookingId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            agentNote: noteDrafts[bookingId] || undefined,
            ...overrides,
          }),
        }
      );
      onUpdateBooking(res.inspection);
      setRescheduleOpenId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update inspection.'
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <section className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#0F5132]">
            {currentUser.role === 'agent'
              ? 'Agent Inspection Desk'
              : 'My Scheduled Tours'}
          </p>
          <h2 className="text-3xl font-semibold text-stone-900 mt-1">
            Property Inspection Bookings
          </h2>
        </div>
        <p className="text-xs text-stone-500 tabular-nums">
          {inspections.length}{' '}
          {inspections.length === 1 ? 'inspection' : 'inspections'}
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
          Loading inspection schedule...
        </div>
      ) : inspections.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center space-y-3">
          <p className="text-base font-medium text-stone-900">
            No inspection bookings yet
          </p>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            {currentUser.role === 'agent'
              ? 'When clients request in-person or video tours for your listed properties, they will appear here for confirmation.'
              : 'Open any property listing to book an escorted physical tour or live video walkthrough.'}
          </p>
          <button
            type="button"
            onClick={onBrowseListings}
            className="mt-2 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
          >
            Browse Properties
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {inspections.map((booking) => {
            const isAgentOwner = booking.agentId === currentUser.id;
            const statusMeta = formatInspectionStatus(booking.status);
            const isBusy = updatingId === booking.id;
            const otherPartyId = isAgentOwner
              ? booking.clientId
              : booking.agentId;
            const canMessage = !otherPartyId.startsWith('guest-');

            return (
              <article
                key={booking.id}
                className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 flex flex-col lg:flex-row gap-5"
              >
                <div className="w-full lg:w-52 aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 shrink-0">
                  <PropertyImage
                    src={booking.propertyImageUrl}
                    alt={booking.propertyTitle}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-stone-500">
                        {booking.propertyNeighborhood} · {booking.propertyCity}{' '}
                        ·{' '}
                        <span className="tabular-nums font-medium text-stone-700">
                          {formatNaira(
                            booking.propertyPriceNgn,
                            booking.propertyPricePeriod
                          )}
                        </span>
                      </p>
                      <h3 className="text-lg font-semibold text-stone-900 mt-0.5">
                        {booking.propertyTitle}
                      </h3>
                    </div>

                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        booking.status === 'confirmed'
                          ? 'text-[#0F5132]'
                          : booking.status === 'declined' ||
                              booking.status === 'cancelled'
                            ? 'text-rose-700'
                            : booking.status === 'completed'
                              ? 'text-stone-700'
                              : 'text-amber-800'
                      }`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-stone-700 bg-[#FAF9F6] rounded-lg p-3 border border-stone-200/80">
                    <div className="flex items-center gap-2 tabular-nums">
                      <Calendar className="w-4 h-4 text-[#0F5132] shrink-0" />
                      <span>
                        {booking.preferredDate} · {booking.preferredTime}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {booking.mode === 'virtual' ? (
                        <Video className="w-4 h-4 text-[#0F5132] shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#0F5132] shrink-0" />
                      )}
                      <span>
                        {booking.mode === 'virtual'
                          ? 'Live Video Walkthrough'
                          : 'In-Person Site Tour'}
                      </span>
                    </div>
                    <div className="truncate">
                      {isAgentOwner ? (
                        <span>
                          Client: <strong>{booking.clientName}</strong> (
                          {booking.clientPhone})
                        </span>
                      ) : (
                        <span>
                          Agent: <strong>{booking.agentName}</strong> ·{' '}
                          {booking.agentAgency}
                        </span>
                      )}
                    </div>
                  </div>

                  {booking.notes && (
                    <p className="text-xs text-stone-600">
                      <span className="font-medium text-stone-800">
                        Client note:
                      </span>{' '}
                      {booking.notes}
                    </p>
                  )}

                  {booking.agentNote && (
                    <p className="text-xs text-[#0F5132] bg-[#0F5132]/5 border border-[#0F5132]/15 rounded-lg px-3 py-2">
                      <span className="font-medium">Agent update:</span>{' '}
                      {booking.agentNote}
                    </p>
                  )}

                  {/* Actions Row */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    {isAgentOwner &&
                    (booking.status === 'pending' ||
                      booking.status === 'rescheduled') ? (
                      <div className="space-y-2.5 w-full sm:w-auto flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={noteDrafts[booking.id] || ''}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [booking.id]: e.target.value,
                              }))
                            }
                            placeholder="Add gatehouse or meeting note for client..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusChange(booking.id, 'confirmed')
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (rescheduleOpenId === booking.id) {
                                setRescheduleOpenId(null);
                              } else {
                                setRescheduleOpenId(booking.id);
                                setRescheduleDate(booking.preferredDate);
                                setRescheduleTime(booking.preferredTime);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Reschedule
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusChange(booking.id, 'declined')
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>

                        {rescheduleOpenId === booking.id && (
                          <div className="flex flex-wrap items-center gap-2 p-2.5 bg-[#FAF9F6] border border-stone-200 rounded-lg">
                            <input
                              type="date"
                              value={rescheduleDate}
                              onChange={(e) => setRescheduleDate(e.target.value)}
                              className="px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-md tabular-nums"
                            />
                            <select
                              value={rescheduleTime}
                              onChange={(e) => setRescheduleTime(e.target.value)}
                              className="px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-md tabular-nums"
                            >
                              {['09:30 AM', '11:30 AM', '02:00 PM', '04:00 PM'].map(
                                (slot) => (
                                  <option key={slot} value={slot}>
                                    {slot}
                                  </option>
                                )
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={isBusy || !rescheduleDate}
                              onClick={() =>
                                void handleStatusChange(
                                  booking.id,
                                  'rescheduled',
                                  {
                                    preferredDate: rescheduleDate,
                                    preferredTime: rescheduleTime,
                                  }
                                )
                              }
                              className="px-3 py-1.5 text-xs font-medium text-white bg-stone-900 hover:bg-stone-800 rounded-md whitespace-nowrap"
                            >
                              Send New Time
                            </button>
                          </div>
                        )}
                      </div>
                    ) : isAgentOwner && booking.status === 'confirmed' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleStatusChange(booking.id, 'completed')
                        }
                        className="px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                      >
                        Mark Inspection Completed
                      </button>
                    ) : !isAgentOwner &&
                      (booking.status === 'pending' ||
                        booking.status === 'confirmed') ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleStatusChange(booking.id, 'cancelled')
                        }
                        className="px-3 py-1.5 text-xs font-medium text-stone-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        Cancel Request
                      </button>
                    ) : (
                      <span />
                    )}

                    {canMessage && (
                      <button
                        type="button"
                        onClick={() =>
                          onMessageUser(otherPartyId, booking.propertyId)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message {isAgentOwner ? 'Client' : 'Agent'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
