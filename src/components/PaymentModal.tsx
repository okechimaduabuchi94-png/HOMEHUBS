import { useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Hash,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AppConfig,
  PaymentKind,
  PaymentMethodId,
  PaymentRecord,
  Property,
  UserPublic,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatDateTime, formatNaira } from '../utils/format';

interface PaymentModalProps {
  mode: PaymentKind;
  appConfig: AppConfig;
  currentUser: UserPublic;
  property?: Property | null;
  onClose: () => void;
  onPaymentCompleted: (payload: {
    payment: PaymentRecord;
    user: UserPublic;
    property?: Property;
  }) => void;
}

const USSD_BANKS = [
  { name: 'GTBank', prefix: '*737*2*' },
  { name: 'First Bank', prefix: '*894*' },
  { name: 'Access Bank', prefix: '*901*' },
  { name: 'Zenith Bank', prefix: '*966*' },
];

export function PaymentModal({
  mode,
  appConfig,
  currentUser,
  property,
  onClose,
  onPaymentCompleted,
}: PaymentModalProps) {
  const availableMethods = appConfig.enabledPaymentMethods;
  const [method, setMethod] = useState<PaymentMethodId>(
    availableMethods[0] || 'card'
  );
  const [selectedTierId, setSelectedTierId] = useState<string>(
    appConfig.boostTiers[0]?.id || ''
  );

  // Card inputs (kept strictly in transient component state; only cardLast4 is transmitted)
  const [cardHolder, setCardHolder] = useState(currentUser.name);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  // Bank transfer & USSD state
  const [payerNote, setPayerNote] = useState('');
  const [ussdBank, setUssdBank] = useState(USSD_BANKS[0]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);
  const [history, setHistory] = useState<PaymentRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ payments: PaymentRecord[] }>('/api/payments')
      .then((res) => {
        if (active) setHistory(res.payments);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const selectedTier = appConfig.boostTiers.find(
    (t) => t.id === selectedTierId
  );

  const totalAmountNgn =
    mode === 'subscription'
      ? appConfig.monthlySubscriptionPriceNgn
      : selectedTier?.priceNgn || 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    let cardLast4: string | undefined;
    if (method === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || digits.length > 19) {
        setError('Enter a valid 16-digit Nigerian or international card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Enter card expiry in MM/YY format.');
        return;
      }
      if (cardCvc.replace(/\D/g, '').length < 3) {
        setError('Enter the 3 or 4 digit security code.');
        return;
      }
      cardLast4 = digits.slice(-4);
    }

    if (method === 'bank_transfer' && payerNote.trim().length < 4) {
      setError('Enter the sender name or bank transfer reference.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        payment: PaymentRecord;
        user: UserPublic;
        property?: Property;
      }>('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          kind: mode,
          method,
          ...(mode === 'property_boost' && property
            ? { propertyId: property.id, boostTierId: selectedTierId }
            : {}),
          ...(method === 'bank_transfer' ? { payerNote: payerNote.trim() } : {}),
          ...(method === 'card' && cardLast4 ? { cardLast4 } : {}),
        }),
      });

      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setReceipt(res.payment);
      setHistory((prev) => [res.payment, ...prev]);
      onPaymentCompleted(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to process payment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="bg-[#FAF9F6] rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl overflow-hidden my-6">
        <div className="bg-white border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F5132]">
              {mode === 'subscription'
                ? 'Agent Monthly Subscription'
                : 'Property Boost Checkout'}
            </p>
            <h2
              id="payment-modal-title"
              className="text-2xl font-semibold text-stone-900 mt-0.5"
            >
              {mode === 'subscription'
                ? 'Activate Monthly Agent Plan'
                : 'Boost Property Visibility'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((s) => !s)}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
              >
                {showHistory ? 'Back to Checkout' : `History (${history.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment checkout"
              className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showHistory ? (
          <div className="p-6 space-y-3 max-h-[70vh] overflow-y-auto">
            <h3 className="text-sm font-semibold text-stone-900">
              Your Recent Payments
            </h3>
            {history.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-stone-900">
                    {item.kind === 'subscription'
                      ? 'Monthly Agent Subscription'
                      : `Boost · ${item.propertyTitle || 'Property'}`}
                  </p>
                  <p className="text-stone-500 tabular-nums">
                    Ref: <span className="font-mono">{item.reference}</span> ·{' '}
                    {item.method.replace('_', ' ').toUpperCase()} ·{' '}
                    {formatDateTime(item.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-stone-900 tabular-nums">
                    {formatNaira(item.amountNgn)}
                  </p>
                  <p
                    className={`font-medium mt-0.5 ${
                      item.status === 'paid'
                        ? 'text-[#0F5132]'
                        : item.status === 'pending_verification'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {item.status === 'paid'
                      ? 'Paid & Active'
                      : item.status === 'pending_verification'
                        ? 'Pending Admin Verification'
                        : 'Declined'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : receipt ? (
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  receipt.status === 'paid'
                    ? 'bg-[#0F5132]/10 text-[#0F5132]'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {receipt.status === 'paid' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Clock className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold text-stone-900">
                  {receipt.status === 'paid'
                    ? 'Payment Confirmed & Activated'
                    : 'Bank Transfer Submitted for Verification'}
                </h3>
                <p className="text-sm text-stone-600 mt-1">
                  {receipt.status === 'paid'
                    ? mode === 'subscription'
                      ? 'Your 30-day HOMEHUBS Agent Subscription is now active.'
                      : `"${property?.title}" is now boosted and pinned at the top of Nigerian marketplace searches.`
                    : 'An administrator will verify your bank transfer shortly and activate your plan.'}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-stone-200 p-4 text-xs space-y-2 tabular-nums">
              <div className="flex justify-between">
                <span className="text-stone-500">Transaction Reference</span>
                <span className="font-mono font-semibold text-stone-900">
                  {receipt.reference}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Amount</span>
                <span className="font-semibold text-stone-900">
                  {formatNaira(receipt.amountNgn)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Payment Method</span>
                <span className="font-medium text-stone-800 uppercase">
                  {receipt.method.replace('_', ' ')}
                  {receipt.maskedCardLast4
                    ? ` (•••• ${receipt.maskedCardLast4})`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Status</span>
                <span
                  className={`font-semibold ${
                    receipt.status === 'paid'
                      ? 'text-[#0F5132]'
                      : 'text-amber-700'
                  }`}
                >
                  {receipt.status === 'paid'
                    ? 'Paid & Active'
                    : 'Pending Admin Verification'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
            >
              Return to HOMEHUBS
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Summary / Package Selection */}
            {mode === 'subscription' ? (
              <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-2">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">
                      HOMEHUBS Monthly Agent Plan
                    </p>
                    <p className="text-xs text-stone-600 mt-1">
                      {appConfig.monthlySubscriptionPerks}
                    </p>
                  </div>
                  <p className="text-xl font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                    {formatNaira(appConfig.monthlySubscriptionPriceNgn)}
                    <span className="text-xs font-normal text-stone-500">
                      {' '}
                      / mo
                    </span>
                  </p>
                </div>
                {currentUser.subscriptionStatus === 'active' &&
                  currentUser.subscriptionExpiresAt && (
                    <p className="text-xs text-[#0F5132] pt-2 border-t border-stone-100 tabular-nums">
                      Current subscription active until{' '}
                      {new Date(
                        currentUser.subscriptionExpiresAt
                      ).toLocaleDateString('en-NG')}
                      . Renewing extends coverage by 30 days.
                    </p>
                  )}
              </div>
            ) : (
              <div className="space-y-3">
                {property && (
                  <div className="bg-white rounded-xl border border-stone-200 p-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-stone-500">Boosting Listing</p>
                      <p className="font-semibold text-stone-900 truncate mt-0.5">
                        {property.title}
                      </p>
                    </div>
                    <span className="text-stone-600 whitespace-nowrap">
                      {property.neighborhood}, {property.city}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-2">
                    Choose Boost Package
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {appConfig.boostTiers.map((tier) => {
                      const active = tier.id === selectedTierId;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setSelectedTierId(tier.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-[#0F5132] bg-[#0F5132]/8'
                              : 'border-stone-200 bg-white hover:border-stone-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-stone-900">
                              {tier.days} Days
                            </span>
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                active ? 'text-[#0F5132]' : 'text-stone-400'
                              }`}
                            />
                          </div>
                          <p className="text-base font-semibold text-[#0F5132] tabular-nums mt-1">
                            {formatNaira(tier.priceNgn)}
                          </p>
                          <p className="text-[11px] text-stone-500 mt-1 leading-snug">
                            {tier.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Payment Method Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-stone-700">
                  Select Payment Method
                </label>
                <span className="text-[11px] text-stone-500">
                  {appConfig.gatewayProviderLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {availableMethods.includes('card') && (
                  <button
                    type="button"
                    onClick={() => setMethod('card')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${
                      method === 'card'
                        ? 'border-[#0F5132] bg-[#0F5132]/8 text-[#0F5132]'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    Card Payment
                  </button>
                )}
                {availableMethods.includes('bank_transfer') && (
                  <button
                    type="button"
                    onClick={() => setMethod('bank_transfer')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${
                      method === 'bank_transfer'
                        ? 'border-[#0F5132] bg-[#0F5132]/8 text-[#0F5132]'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    Bank Transfer
                  </button>
                )}
                {availableMethods.includes('ussd') && (
                  <button
                    type="button"
                    onClick={() => setMethod('ussd')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${
                      method === 'ussd'
                        ? 'border-[#0F5132] bg-[#0F5132]/8 text-[#0F5132]'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <Hash className="w-4 h-4" />
                    Nigerian USSD
                  </button>
                )}
              </div>
            </div>

            {/* Method-Specific Form Fields */}
            {method === 'card' && (
              <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Card Number (Verve, Mastercard, Visa)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={19}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="5399 0000 0000 4242"
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Expiry (MM/YY)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={5}
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="09/28"
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      CVV / CVC
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      placeholder="123"
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-stone-500">
                  Card numbers and CVV are never stored on HOMEHUBS servers; only
                  the last 4 digits are recorded for your receipt.
                </p>
              </div>
            )}

            {method === 'bank_transfer' && (
              <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-3">
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-stone-200 text-xs space-y-1.5">
                  <p className="font-semibold text-stone-900">
                    Transfer exact total to HOMEHUBS Account:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 tabular-nums">
                    <div>
                      <span className="text-stone-500 block">Bank</span>
                      <span className="font-medium text-stone-900">
                        {appConfig.bankName}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 block">
                        Account Number
                      </span>
                      <span className="font-mono font-semibold text-stone-900">
                        {appConfig.bankAccountNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Account Name</span>
                      <span className="font-medium text-stone-900">
                        {appConfig.bankAccountName}
                      </span>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Sender Name or Bank Transfer Reference
                  </label>
                  <input
                    type="text"
                    required
                    value={payerNote}
                    onChange={(e) => setPayerNote(e.target.value)}
                    placeholder="e.g. Chinedu Eze / NIP Ref 009182"
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                </div>
                <p className="text-[11px] text-stone-500">
                  Bank transfers enter Admin verification and activate as soon as
                  confirmed in the Admin Dashboard.
                </p>
              </div>
            )}

            {method === 'ussd' && (
              <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Select Your Nigerian Bank
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {USSD_BANKS.map((bank) => (
                      <button
                        key={bank.name}
                        type="button"
                        onClick={() => setUssdBank(bank)}
                        className={`py-2 px-2.5 text-xs font-medium rounded-lg border transition-colors ${
                          ussdBank.name === bank.name
                            ? 'border-[#0F5132] bg-[#0F5132]/8 text-[#0F5132]'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        {bank.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-stone-200 text-center space-y-1">
                  <p className="text-xs text-stone-500">
                    Dial on your mobile phone to authorize {ussdBank.name}:
                  </p>
                  <p className="text-lg font-mono font-semibold text-stone-900 tabular-nums">
                    {ussdBank.prefix}
                    {totalAmountNgn}*{appConfig.bankAccountNumber}#
                  </p>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-stone-200">
              <div>
                <span className="text-xs text-stone-500 block">Total Due</span>
                <span className="text-xl font-semibold text-stone-900 tabular-nums">
                  {formatNaira(totalAmountNgn)}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting || totalAmountNgn < 0}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {submitting
                  ? 'Processing...'
                  : method === 'bank_transfer'
                    ? 'Submit Transfer Proof'
                    : method === 'ussd'
                      ? `Confirm USSD Payment (${formatNaira(totalAmountNgn)})`
                      : `Pay ${formatNaira(totalAmountNgn)}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
