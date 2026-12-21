/**
 * Google Analytics 4 ecommerce helpers.
 * Never send names, emails, phone numbers, or MSISDNs.
 */

export type AnalyticsItemInput = {
  id?: string | number | null;
  name?: string | null;
  price?: string | number | null;
  currency?: string | null;
  quantity?: number;
  dataMb?: number | null;
  validityDays?: number | null;
};

export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
  item_category?: string;
  item_variant?: string;
};

type EventParams = Record<string, unknown>;

const PURCHASE_STORAGE_KEY = 'travela:ga-purchases';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function toNumber(value: string | number | null | undefined): number {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function sessionOnce(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return true;
  }
}

function readTrackedPurchases(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PURCHASE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function markPurchaseTracked(transactionId: string) {
  try {
    const next = [...readTrackedPurchases().filter((id) => id !== transactionId), transactionId].slice(-50);
    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota / private mode */
  }
}

export function toAnalyticsItem(input: AnalyticsItemInput): AnalyticsItem {
  const dataLabel =
    input.dataMb && input.dataMb >= 1024
      ? `${Math.round(input.dataMb / 1024)} GB`
      : input.dataMb
        ? `${input.dataMb} MB`
        : undefined;
  const validity = input.validityDays ? `${input.validityDays} days` : undefined;

  return {
    item_id: String(input.id ?? input.name ?? 'unknown'),
    item_name: input.name?.trim() || 'eSIM plan',
    price: toNumber(input.price),
    quantity: input.quantity ?? 1,
    item_category: 'esim',
    item_variant: [dataLabel, validity].filter(Boolean).join(' / ') || undefined,
  };
}

export function trackEvent(name: string, params: EventParams = {}) {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag === 'function') {
    window.gtag('event', name, params);
    return;
  }

  window.dataLayer.push(['event', name, params]);
}

export function trackViewItemList(items: AnalyticsItemInput[], listName = 'eSIM plans') {
  if (!items.length) return;
  if (!sessionOnce(`travela:ga:view_item_list:${listName}`)) return;

  trackEvent('view_item_list', {
    item_list_name: listName,
    items: items.map(toAnalyticsItem),
  });
}

export function trackSelectItem(item: AnalyticsItemInput, listName = 'eSIM plans') {
  trackEvent('select_item', {
    item_list_name: listName,
    items: [toAnalyticsItem(item)],
  });
}

export function trackBeginCheckout(opts: {
  item: AnalyticsItemInput;
  currency?: string | null;
  value?: string | number | null;
  checkoutMode?: string | null;
  country?: string | null;
}) {
  const item = toAnalyticsItem(opts.item);
  const value = opts.value != null ? toNumber(opts.value) : item.price;
  const key = `travela:ga:begin_checkout:${item.item_id}:${opts.checkoutMode ?? 'standard'}`;
  if (!sessionOnce(key)) return;

  trackEvent('begin_checkout', {
    currency: opts.currency ?? opts.item.currency ?? 'USD',
    value,
    checkout_mode: opts.checkoutMode ?? 'standard',
    country: opts.country ?? undefined,
    items: [item],
  });
}

export function trackCheckoutStep(opts: {
  step: string;
  item?: AnalyticsItemInput | null;
  checkoutMode?: string | null;
}) {
  const key = `travela:ga:checkout_step:${opts.checkoutMode ?? 'standard'}:${opts.step}`;
  if (!sessionOnce(key)) return;

  trackEvent('checkout_step', {
    checkout_step: opts.step,
    checkout_mode: opts.checkoutMode ?? 'standard',
    items: opts.item ? [toAnalyticsItem(opts.item)] : undefined,
  });
}

export function trackSignUp(method = 'checkout') {
  if (!sessionOnce(`travela:ga:sign_up:${method}`)) return;
  trackEvent('sign_up', { method });
}

export function trackAddPaymentInfo(opts: {
  item: AnalyticsItemInput;
  currency?: string | null;
  value?: string | number | null;
  checkoutMode?: string | null;
  paymentRetry?: boolean;
  transactionId?: string | number | null;
}) {
  const item = toAnalyticsItem(opts.item);
  trackEvent('add_payment_info', {
    currency: opts.currency ?? opts.item.currency ?? 'USD',
    value: opts.value != null ? toNumber(opts.value) : item.price,
    payment_type: 'redirect',
    checkout_mode: opts.checkoutMode ?? 'standard',
    payment_retry: opts.paymentRetry ? true : undefined,
    transaction_id: opts.transactionId != null ? String(opts.transactionId) : undefined,
    items: [item],
  });
}

export function trackPurchase(opts: {
  transactionId: string | number;
  item: AnalyticsItemInput;
  currency?: string | null;
  value?: string | number | null;
  checkoutMode?: string | null;
  country?: string | null;
}) {
  const transactionId = String(opts.transactionId);
  if (!transactionId || readTrackedPurchases().includes(transactionId)) return;

  const item = toAnalyticsItem(opts.item);
  trackEvent('purchase', {
    transaction_id: transactionId,
    currency: opts.currency ?? opts.item.currency ?? 'USD',
    value: opts.value != null ? toNumber(opts.value) : item.price,
    checkout_mode: opts.checkoutMode ?? 'standard',
    country: opts.country ?? undefined,
    items: [item],
  });
  markPurchaseTracked(transactionId);
}

export function trackPaymentStartFailed(reason?: string) {
  trackEvent('payment_start_failed', {
    reason: reason?.slice(0, 120) || 'unknown',
  });
}
