import type { StoreCartItem } from '../types';

export type GstSettings = {
  gst_enabled: boolean;
  gst_rate: number;
  tax_mode: 'Tax Exclusive' | 'Tax Inclusive';
};

export type CheckoutQuote = {
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
};

export type DeliverySettings = {
  base_delivery_charge: number;
  free_delivery_minimum: number;
  per_km_charge: number;
  max_delivery_distance: number;
  delivery_area: 'Local' | 'City' | 'Custom radius';
  express_delivery: boolean;
  express_charge: number;
  estimated_delivery: string;
  store_latitude: number | null;
  store_longitude: number | null;
};

export type DeliveryQuote = {
  delivery_charge: number;
  standard_delivery_charge: number;
  express_delivery_charge: number;
  delivery_distance_km: number | null;
  outside_delivery_range: boolean;
};

function amount(value: number | string | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDeliveryArea(
  value: unknown,
): value is DeliverySettings['delivery_area'] {
  return value === 'Local' || value === 'City' || value === 'Custom radius';
}

export function parseGstSettings(data: unknown): GstSettings {
  if (!isRecord(data)) {
    throw new Error('The GST settings response was invalid.');
  }

  const settings = isRecord(data.settings) ? data.settings : data;
  const enabledValue = settings.gst_enabled;
  const gstEnabled =
    enabledValue === true || enabledValue === 1 || enabledValue === 'true';
  const gstDisabled =
    enabledValue === false || enabledValue === 0 || enabledValue === 'false';
  const rateValue = settings.gst_rate;
  const rate =
    typeof rateValue === 'number' || typeof rateValue === 'string'
      ? amount(rateValue)
      : null;
  const rawTaxMode = (
    typeof settings.tax_mode === 'string' ? settings.tax_mode : ''
  )
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  const taxMode =
    rawTaxMode === 'taxexclusive'
      ? 'Tax Exclusive'
      : rawTaxMode === 'taxinclusive'
      ? 'Tax Inclusive'
      : null;

  if (
    (!gstEnabled && !gstDisabled) ||
    rate === null ||
    rate < 0 ||
    rate > 100 ||
    !taxMode
  ) {
    throw new Error('The GST settings response was invalid.');
  }

  return {
    gst_enabled: gstEnabled,
    gst_rate: rate,
    tax_mode: taxMode,
  };
}

export function calculateCartSubtotal(items: StoreCartItem[]) {
  let subtotal = 0;

  for (const item of items) {
    const price = amount(item.price);
    const quantity = amount(item.quantity);
    if (price === null || quantity === null) return null;
    const lineTotal = roundCurrency(price * quantity);

    if (lineTotal === null || lineTotal < 0) return null;
    subtotal = roundCurrency(subtotal + lineTotal);
  }

  return subtotal;
}

export function calculateCheckoutQuote(
  subtotal: number,
  settings: GstSettings,
): CheckoutQuote {
  const gstRate = settings.gst_enabled ? settings.gst_rate : 0;
  const taxInclusive = settings.tax_mode === 'Tax Inclusive';
  const gstAmount = settings.gst_enabled
    ? roundCurrency(
        taxInclusive
          ? (subtotal * gstRate) / (100 + gstRate)
          : (subtotal * gstRate) / 100,
      )
    : 0;

  return {
    subtotal,
    gst_rate: gstRate,
    gst_amount: gstAmount,
    total_amount: roundCurrency(taxInclusive ? subtotal : subtotal + gstAmount),
  };
}

export function parseDeliverySettings(data: unknown): DeliverySettings {
  if (!isRecord(data)) {
    throw new Error('The delivery settings response was invalid.');
  }

  const numericFields = [
    data.base_delivery_charge,
    data.free_delivery_minimum,
    data.per_km_charge,
    data.max_delivery_distance,
    data.express_charge,
  ];
  const parsedFields = numericFields.map(value =>
    typeof value === 'number' || (typeof value === 'string' && value.trim())
      ? amount(value)
      : null,
  );
  const deliveryArea = data.delivery_area;
  const estimatedDelivery =
    typeof data.estimated_delivery === 'string'
      ? data.estimated_delivery.trim()
      : '';
  const storeLatitude =
    data.store_latitude == null
      ? null
      : typeof data.store_latitude === 'number' ||
        (typeof data.store_latitude === 'string' && data.store_latitude.trim())
      ? amount(data.store_latitude)
      : null;
  const storeLongitude =
    data.store_longitude == null
      ? null
      : typeof data.store_longitude === 'number' ||
        (typeof data.store_longitude === 'string' &&
          data.store_longitude.trim())
      ? amount(data.store_longitude)
      : null;
  const [
    baseDeliveryCharge,
    freeDeliveryMinimum,
    perKmCharge,
    maxDeliveryDistance,
    expressCharge,
  ] = parsedFields;

  if (
    parsedFields.some(value => value === null || value < 0) ||
    typeof data.express_delivery !== 'boolean' ||
    !isDeliveryArea(deliveryArea) ||
    !estimatedDelivery ||
    (data.store_latitude != null && storeLatitude == null) ||
    (data.store_longitude != null && storeLongitude == null) ||
    (storeLatitude == null) !== (storeLongitude == null) ||
    (storeLatitude != null && (storeLatitude < -90 || storeLatitude > 90)) ||
    (storeLongitude != null && (storeLongitude < -180 || storeLongitude > 180))
  ) {
    throw new Error('The delivery settings response was invalid.');
  }

  if (
    baseDeliveryCharge === null ||
    freeDeliveryMinimum === null ||
    perKmCharge === null ||
    maxDeliveryDistance === null ||
    expressCharge === null
  ) {
    throw new Error('The delivery settings response was invalid.');
  }

  return {
    base_delivery_charge: baseDeliveryCharge,
    free_delivery_minimum: freeDeliveryMinimum,
    per_km_charge: perKmCharge,
    max_delivery_distance: maxDeliveryDistance,
    express_delivery: data.express_delivery,
    express_charge: expressCharge,
    delivery_area: deliveryArea,
    estimated_delivery: estimatedDelivery,
    store_latitude: storeLatitude,
    store_longitude: storeLongitude,
  };
}

export function calculateDistanceInKilometres(
  originLatitude: number,
  originLongitude: number,
  latitude: number,
  longitude: number,
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(latitude - originLatitude);
  const longitudeDelta = radians(longitude - originLongitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(originLatitude)) *
      Math.cos(radians(latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return roundCurrency(distance);
}

export function calculateDeliveryQuote({
  subtotal,
  discountAmount,
  distanceKm,
  settings,
  fulfillment,
  expressDelivery,
}: {
  subtotal: number;
  discountAmount: number;
  distanceKm: number | null;
  settings: DeliverySettings;
  fulfillment: 'delivery' | 'pickup';
  expressDelivery: boolean;
}): DeliveryQuote {
  const isDelivery = fulfillment === 'delivery';
  const discountedSubtotal = Math.max(
    0,
    roundCurrency(subtotal - discountAmount),
  );
  const qualifiesForFreeDelivery =
    settings.free_delivery_minimum > 0 &&
    discountedSubtotal >= settings.free_delivery_minimum;
  const standardDeliveryCharge =
    !isDelivery || qualifiesForFreeDelivery
      ? 0
      : roundCurrency(
          settings.base_delivery_charge +
            (distanceKm == null ? 0 : distanceKm * settings.per_km_charge),
        );
  const expressDeliveryCharge =
    isDelivery && expressDelivery && settings.express_delivery
      ? settings.express_charge
      : 0;
  const outsideDeliveryRange =
    isDelivery &&
    distanceKm != null &&
    settings.max_delivery_distance > 0 &&
    distanceKm > settings.max_delivery_distance;

  return {
    delivery_charge: roundCurrency(
      standardDeliveryCharge + expressDeliveryCharge,
    ),
    standard_delivery_charge: standardDeliveryCharge,
    express_delivery_charge: expressDeliveryCharge,
    delivery_distance_km: isDelivery ? distanceKm : null,
    outside_delivery_range: outsideDeliveryRange,
  };
}
