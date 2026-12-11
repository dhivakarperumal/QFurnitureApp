import {
  calculateCartSubtotal,
  calculateDeliveryQuote,
  calculateCheckoutQuote,
  calculateDistanceInKilometres,
  parseDeliverySettings,
  parseGstSettings,
} from './checkoutTax';

describe('checkout GST calculation', () => {
  it('calculates tax-exclusive GST from cart totals', () => {
    const settings = parseGstSettings({
      gst_enabled: true,
      gst_rate: 12,
      tax_mode: 'Tax Exclusive',
    });
    const subtotal = calculateCartSubtotal([
      {
        id: 1,
        name: 'Furniture',
        quantity: 2,
        price: 41987.5,
      },
    ]);

    expect(subtotal).toBe(83975);
    if (subtotal === null) throw new Error('Expected a valid cart subtotal.');

    expect(calculateCheckoutQuote(subtotal, settings)).toEqual({
      subtotal: 83975,
      gst_rate: 12,
      gst_amount: 10077,
      total_amount: 94052,
    });
  });

  it('extracts GST from tax-inclusive cart totals', () => {
    const settings = parseGstSettings({
      gst_enabled: true,
      gst_rate: 12,
      tax_mode: 'Tax Inclusive',
    });

    expect(calculateCheckoutQuote(112, settings)).toEqual({
      subtotal: 112,
      gst_rate: 12,
      gst_amount: 12,
      total_amount: 112,
    });
  });

  it('does not add GST when disabled', () => {
    const settings = parseGstSettings({
      gst_enabled: false,
      gst_rate: 12,
      tax_mode: 'Tax Exclusive',
    });

    expect(calculateCheckoutQuote(100, settings)).toEqual({
      subtotal: 100,
      gst_rate: 0,
      gst_amount: 0,
      total_amount: 100,
    });
  });

  it('rejects invalid tax settings instead of guessing', () => {
    expect(() =>
      parseGstSettings({
        gst_enabled: true,
        gst_rate: 12,
        tax_mode: 'Unknown',
      }),
    ).toThrow('The GST settings response was invalid.');
  });

  it('calculates delivery and express charges using the discounted subtotal', () => {
    const settings = parseDeliverySettings({
      base_delivery_charge: 50,
      free_delivery_minimum: 1000,
      per_km_charge: 10,
      max_delivery_distance: 30,
      delivery_area: 'City',
      express_delivery: true,
      express_charge: 75,
      estimated_delivery: '3-5 days',
      store_latitude: 13,
      store_longitude: 80,
    });

    expect(
      calculateDeliveryQuote({
        subtotal: 1100,
        discountAmount: 100,
        distanceKm: 5,
        settings,
        fulfillment: 'delivery',
        expressDelivery: true,
      }),
    ).toEqual({
      delivery_charge: 75,
      standard_delivery_charge: 0,
      express_delivery_charge: 75,
      delivery_distance_km: 5,
      outside_delivery_range: false,
    });

    expect(
      calculateDeliveryQuote({
        subtotal: 1000,
        discountAmount: 1,
        distanceKm: 5,
        settings,
        fulfillment: 'delivery',
        expressDelivery: false,
      }).delivery_charge,
    ).toBe(100);
  });

  it('omits delivery charges for pickup and enforces the distance limit', () => {
    const settings = parseDeliverySettings({
      base_delivery_charge: 50,
      free_delivery_minimum: 0,
      per_km_charge: 10,
      max_delivery_distance: 30,
      delivery_area: 'City',
      express_delivery: true,
      express_charge: 75,
      estimated_delivery: '3-5 days',
      store_latitude: 13,
      store_longitude: 80,
    });

    expect(
      calculateDeliveryQuote({
        subtotal: 100,
        discountAmount: 0,
        distanceKm: 31,
        settings,
        fulfillment: 'delivery',
        expressDelivery: false,
      }).outside_delivery_range,
    ).toBe(true);

    expect(
      calculateDeliveryQuote({
        subtotal: 100,
        discountAmount: 0,
        distanceKm: 5,
        settings,
        fulfillment: 'pickup',
        expressDelivery: false,
      }).delivery_charge,
    ).toBe(0);
  });

  it('calculates geographic distance and rejects incomplete store coordinates', () => {
    expect(calculateDistanceInKilometres(0, 0, 0, 1)).toBeCloseTo(111.19, 2);
    expect(() =>
      parseDeliverySettings({
        base_delivery_charge: 0,
        free_delivery_minimum: 0,
        per_km_charge: 0,
        max_delivery_distance: 0,
        delivery_area: 'City',
        express_delivery: false,
        express_charge: 0,
        estimated_delivery: '3-5 days',
        store_latitude: 13,
        store_longitude: null,
      }),
    ).toThrow('The delivery settings response was invalid.');
  });
});
