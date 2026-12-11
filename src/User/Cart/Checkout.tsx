import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Check,
  CreditCard,
  MapPin,
  PackageCheck,
  Store,
  Truck,
  Wallet,
  X,
} from 'lucide-react-native';
import RazorpayCheckout from 'react-native-razorpay';
import api from '../../api';
import {
  fetchCachedApiData,
  getCachedApiData,
  hasCachedApiData,
} from '../../apiCache';
import type { StoreBuyNowItem, StoreCartItem } from '../types';
import { formatPrice } from '../utils';
import { buildBuyNowOrderItems } from './buyNow';
import { useUserAlert } from '../UserAlert';
import {
  fetchCurrentAddressWithCoordinates,
  getLocationErrorCode,
  locationErrorMessage,
  openLocationSettings,
} from '../location';
import {
  calculateCartSubtotal,
  calculateDeliveryQuote,
  calculateCheckoutQuote,
  calculateDistanceInKilometres,
  parseDeliverySettings,
  parseGstSettings,
  type CheckoutQuote,
  type DeliverySettings,
  type GstSettings,
} from './checkoutTax';

type Address = {
  id: string | number;
  label: string;
  customer_name: string;
  customer_email?: string;
  customer_phone: string;
  street_address: string;
  city: string;
  district?: string;
  state: string;
  country: string;
  zip_code: string;
  is_default?: boolean | number;
};
const ADDRESSES_CACHE_KEY = 'user.addresses';
const PROFILE_CACHE_KEY = 'user.profile';

type AddressDraft = Omit<Address, 'id' | 'is_default'>;

type CustomerDetails = {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
};

type PaymentOrderResponse = {
  key_id: string;
  order_id: string;
  amount: number;
  currency: string;
};

type CheckoutOrder = {
  id?: string | number;
  order_id?: string | number;
};

type CheckoutOrderResponse = CheckoutOrder & {
  order?: CheckoutOrder;
};

type AppliedCoupon = {
  code: string;
  name: string;
  discount_amount: number;
  cartSignature: string;
};

type DeliveryCoordinates = {
  latitude: number;
  longitude: number;
};

const emptyAddress: AddressDraft = {
  label: 'Home',
  customer_name: '',
  customer_phone: '',
  street_address: '',
  city: '',
  district: '',
  state: '',
  country: 'India',
  zip_code: '',
};

function responseMessage(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    ('message' in error || 'description' in error)
  ) {
    if ('message' in error && typeof error.message === 'string') {
      return error.message;
    }
    if ('description' in error && typeof error.description === 'string') {
      return error.description;
    }
  }
  return 'Please try again.';
}

function RadioMark({ selected }: { selected: boolean }) {
  return (
    <View
      className={`h-[20px] w-[20px] items-center justify-center rounded-full border-2 ${
        selected ? 'border-[#F97316]' : 'border-[#D5C5B6]'
      }`}
    >
      {selected ? (
        <View className="h-[10px] w-[10px] rounded-full bg-[#F97316]" />
      ) : null}
    </View>
  );
}

function CheckoutInput({
  label,
  value,
  onChangeText,
  keyboardType,
  placeholder,
  onFocus,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'phone-pad' | 'numeric' | 'email-address';
  placeholder?: string;
  onFocus?: (target: number) => void;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-[11px] font-bold text-[#5B4839]">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        onFocus={event => onFocus?.(event.nativeEvent.target)}
        placeholderTextColor="#C0A99A"
        className="h-[44px] rounded-[11px] border border-[#E7DCCF] bg-white px-3 text-[13px] text-[#351D0E]"
      />
    </View>
  );
}

type CheckoutProps = {
  items: StoreCartItem[];
  buyNowItem?: StoreBuyNowItem | null;
  onBack: () => void;
  onOrderPlaced: () => void | Promise<void>;
};

export default function Checkout({
  items,
  buyNowItem = null,
  onBack,
  onOrderPlaced,
}: CheckoutProps) {
  const insets = useSafeAreaInsets();
  const showUserAlert = useUserAlert();
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>(
    'delivery',
  );
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>(
    'razorpay',
  );
  const [addresses, setAddresses] = useState<Address[]>(
    () => getCachedApiData<Address[]>(ADDRESSES_CACHE_KEY) ?? [],
  );
  const [selectedAddressId, setSelectedAddressId] = useState<
    string | number | null
  >(null);
  const [addressesLoading, setAddressesLoading] = useState(
    () => !hasCachedApiData(ADDRESSES_CACHE_KEY),
  );
  const [addressesError, setAddressesError] = useState('');
  const cachedProfile =
    getCachedApiData<Record<string, unknown>>(PROFILE_CACHE_KEY);
  const [customerDetails, setCustomerDetails] = useState<CustomerDetails>(
    () => ({
      customer_name: String(
        cachedProfile?.name || cachedProfile?.username || '',
      ),
      customer_email: String(cachedProfile?.email || ''),
      customer_phone: String(cachedProfile?.phone || ''),
    }),
  );
  const [gstSettings, setGstSettings] = useState<GstSettings | null>(null);
  const [gstSettingsLoading, setGstSettingsLoading] = useState(true);
  const [gstSettingsError, setGstSettingsError] = useState('');
  const [gstSettingsLoadKey, setGstSettingsLoadKey] = useState(0);
  const [deliverySettings, setDeliverySettings] =
    useState<DeliverySettings | null>(null);
  const [deliverySettingsLoading, setDeliverySettingsLoading] = useState(true);
  const [deliverySettingsError, setDeliverySettingsError] = useState('');
  const [deliverySettingsLoadKey, setDeliverySettingsLoadKey] = useState(0);
  const [deliveryCoordinates, setDeliveryCoordinates] =
    useState<DeliveryCoordinates | null>(null);
  const [deliveryLocationIsApproximate, setDeliveryLocationIsApproximate] =
    useState(false);
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(
    null,
  );
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressKeyboardHeight, setAddressKeyboardHeight] = useState(0);
  const [addressDraft, setAddressDraft] = useState<AddressDraft>(emptyAddress);
  const [addressFormError, setAddressFormError] = useState('');
  const [deliveryCalculationError, setDeliveryCalculationError] = useState('');
  const [fetchingAddressLocation, setFetchingAddressLocation] = useState(false);
  const [calculatingDelivery, setCalculatingDelivery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const addressFormScrollRef = useRef<ScrollViewInstance | null>(null);
  const focusedAddressInput = useRef<number | null>(null);
  const addressScrollContentStyle = useMemo(
    () => ({
      paddingBottom: addressKeyboardHeight
        ? addressKeyboardHeight + 16
        : 16,
    }),
    [addressKeyboardHeight],
  );

  const scrollAddressInputIntoView = useCallback((target: number) => {
    focusedAddressInput.current = target;
    requestAnimationFrame(() =>
      addressFormScrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(
        target,
        120,
        true,
      ),
    );
  }, []);

  useEffect(() => {
    if (!addressModalOpen) {
      setAddressKeyboardHeight(0);
      focusedAddressInput.current = null;
      return;
    }

    const keyboardDidShow = Keyboard.addListener('keyboardDidShow', event => {
      setAddressKeyboardHeight(event.endCoordinates.height);
      const target = focusedAddressInput.current;
      if (target !== null) {
        requestAnimationFrame(() =>
          addressFormScrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(
            target,
            120,
            true,
          ),
        );
      }
    });
    const keyboardDidHide = Keyboard.addListener('keyboardDidHide', () => {
      setAddressKeyboardHeight(0);
    });

    return () => {
      keyboardDidShow.remove();
      keyboardDidHide.remove();
    };
  }, [addressModalOpen]);

  useEffect(() => {
    let active = true;

    const loadSavedUserDetails = async () => {
      try {
        const serializedUser = await AsyncStorage.getItem('user');
        if (!serializedUser) return;
        const user: unknown = JSON.parse(serializedUser);
        if (typeof user !== 'object' || user === null) return;

        const savedUser = user as Record<string, unknown>;
        const savedName =
          (typeof savedUser.name === 'string' && savedUser.name.trim()) ||
          (typeof savedUser.username === 'string' &&
            savedUser.username.trim()) ||
          '';
        const savedEmail =
          typeof savedUser.email === 'string' ? savedUser.email.trim() : '';
        const savedPhone =
          typeof savedUser.phone === 'string' ? savedUser.phone.trim() : '';
        const profileName = String(
          cachedProfile?.name || cachedProfile?.username || '',
        );
        const profileEmail = String(cachedProfile?.email || '');
        const profilePhone = String(cachedProfile?.phone || '');

        if (active) {
          setCustomerDetails(current => ({
            customer_name: profileName || savedName || current.customer_name,
            customer_email:
              profileEmail || savedEmail || current.customer_email,
            customer_phone:
              profilePhone || savedPhone || current.customer_phone,
          }));
        }
      } catch (error) {
        if (__DEV__) {
          console.warn(
            '[Checkout] Could not load saved customer details:',
            error,
          );
        }
      }
    };

    loadSavedUserDetails();
    return () => {
      active = false;
    };
  }, [cachedProfile]);

  const loadAddresses = useCallback(async (forceRefresh = false) => {
    if (!hasCachedApiData(ADDRESSES_CACHE_KEY)) setAddressesLoading(true);
    if (hasCachedApiData(ADDRESSES_CACHE_KEY)) setAddressesError('');
    try {
      const data = await fetchCachedApiData(
        ADDRESSES_CACHE_KEY,
        async force => {
          const { data: responseData } = await api.get<Address[]>(
            '/users/me/addresses',
            {
              headers: force ? { 'Cache-Control': 'no-store' } : undefined,
            },
          );
          if (!Array.isArray(responseData)) {
            throw new Error('The saved-address response was invalid.');
          }
          return responseData;
        },
        forceRefresh,
      );
      setAddresses(data);
      setAddressesError('');
      const defaultAddress =
        data.find(address => Boolean(Number(address.is_default))) ?? data[0];
      if (defaultAddress) {
        setCustomerDetails(current => ({
          customer_name: current.customer_name || defaultAddress.customer_name,
          customer_email:
            current.customer_email || defaultAddress.customer_email || '',
          customer_phone:
            current.customer_phone || defaultAddress.customer_phone,
        }));
      }
      setSelectedAddressId(
        current =>
          current ??
          data.find(address => Boolean(Number(address.is_default)))?.id ??
          data[0]?.id ??
          null,
      );
      return data;
    } catch (error) {
      setAddressesError(responseMessage(error));
      return [];
    } finally {
      setAddressesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (!addressesLoading && !addressesError && addresses.length === 0) {
      setAddressModalOpen(true);
    }
  }, [addresses, addressesError, addressesLoading]);

  const updateAddressDraft = (patch: Partial<AddressDraft>) => {
    setAddressDraft(current => ({ ...current, ...patch }));
    setDeliveryCalculationError('');
    if (
      'street_address' in patch ||
      'city' in patch ||
      'district' in patch ||
      'state' in patch ||
      'zip_code' in patch
    ) {
      setDeliveryCoordinates(null);
      setDeliveryLocationIsApproximate(false);
    }
  };

  useEffect(() => {
    let active = true;
    setGstSettingsLoading(true);
    setGstSettingsError('');
    api
      .get<unknown>('/settings/gst/public')
      .then(({ data }) => {
        const settings = parseGstSettings(data);
        if (active) setGstSettings(settings);
      })
      .catch(error => {
        if (active) setGstSettingsError(responseMessage(error));
      })
      .finally(() => {
        if (active) setGstSettingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [gstSettingsLoadKey]);

  useEffect(() => {
    let active = true;
    setDeliverySettingsLoading(true);
    setDeliverySettingsError('');
    api
      .get<unknown>('/settings/delivery/public')
      .then(({ data }) => {
        const settings = parseDeliverySettings(data);
        if (active) setDeliverySettings(settings);
      })
      .catch(error => {
        if (active) {
          setDeliverySettings(null);
          setDeliverySettingsError(responseMessage(error));
        }
      })
      .finally(() => {
        if (active) setDeliverySettingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [deliverySettingsLoadKey]);

  const subtotal = useMemo(() => calculateCartSubtotal(items), [items]);
  const cartSignature = useMemo(
    () =>
      JSON.stringify(
        items.map(item => [
          item.id,
          item.product_id,
          item.combo_id,
          item.quantity,
          item.price,
          item.variant_color ?? '',
          item.variant_size ?? '',
        ]),
      ),
    [items],
  );
  const couponIsApplied =
    appliedCoupon?.cartSignature === cartSignature &&
    couponInput.trim().toUpperCase() === appliedCoupon.code;
  const couponDiscount = couponIsApplied ? appliedCoupon.discount_amount : 0;
  const discountedSubtotal =
    subtotal === null
      ? null
      : Math.max(
          0,
          Math.round((subtotal - couponDiscount + Number.EPSILON) * 100) / 100,
        );
  const quote = useMemo<CheckoutQuote | null>(() => {
    if (!gstSettings || discountedSubtotal === null) return null;
    return calculateCheckoutQuote(discountedSubtotal, gstSettings);
  }, [discountedSubtotal, gstSettings]);
  const deliveryDistanceKm =
    deliverySettings?.store_latitude != null &&
    deliverySettings.store_longitude != null &&
    deliveryCoordinates
      ? calculateDistanceInKilometres(
          deliverySettings.store_latitude,
          deliverySettings.store_longitude,
          deliveryCoordinates.latitude,
          deliveryCoordinates.longitude,
        )
      : null;
  const deliveryQuote =
    deliverySettings && subtotal !== null
      ? calculateDeliveryQuote({
          subtotal,
          discountAmount: couponDiscount,
          distanceKm: deliveryDistanceKm,
          settings: deliverySettings,
          fulfillment,
          expressDelivery,
        })
      : null;
  const totalAmount =
    quote && deliveryQuote
      ? Math.round(
          (quote.total_amount +
            deliveryQuote.delivery_charge +
            Number.EPSILON) *
            100,
        ) / 100
      : null;
  const quoteLoading = gstSettingsLoading || deliverySettingsLoading;
  const quoteError =
    gstSettingsError ||
    deliverySettingsError ||
    (subtotal === null
      ? 'Cart prices are invalid. Please refresh your cart.'
      : '');

  const saveAddress = async () => {
    if (
      !addressDraft.customer_name.trim() ||
      !/^\+?[0-9\s()-]{8,18}$/.test(addressDraft.customer_phone.trim()) ||
      !addressDraft.street_address.trim() ||
      !addressDraft.city.trim() ||
      !addressDraft.state.trim() ||
      !/^[0-9]{6}$/.test(addressDraft.zip_code.trim())
    ) {
      setAddressFormError(
        'Enter a valid name, phone, street, city, state, and 6-digit PIN code.',
      );
      return;
    }
    const addressToSave = addressDraft;
    const locationCoordinates = deliveryCoordinates;
    setSavingAddress(true);
    setAddressFormError('');
    try {
      const { data } = await api.post<Address>('/users/me/addresses', {
        ...addressToSave,
        is_default: addresses.length === 0,
      });
      const refreshedAddresses = await loadAddresses(true);
      const savedAddress = data?.id
        ? data
        : refreshedAddresses.find(
            address =>
              address.customer_phone === addressToSave.customer_phone &&
              address.street_address === addressToSave.street_address,
          );
      if (savedAddress?.id) setSelectedAddressId(savedAddress.id);
      setDeliveryCoordinates(locationCoordinates);
      setAddressModalOpen(false);
      setAddressDraft(emptyAddress);
    } catch (error) {
      setAddressFormError(responseMessage(error));
    } finally {
      setSavingAddress(false);
    }
  };

  const fetchAddressLocation = async () => {
    if (fetchingAddressLocation) return;
    setFetchingAddressLocation(true);
    setAddressFormError('');
    setDeliveryCalculationError('');
    try {
      const location = await fetchCurrentAddressWithCoordinates();
      setAddressDraft(current => ({ ...current, ...location.address }));
      setDeliveryCoordinates({
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setDeliveryLocationIsApproximate(false);
    } catch (error) {
      const message = locationErrorMessage(error);
      setAddressFormError(message);
      if ([1, 2].includes(getLocationErrorCode(error) ?? -1)) {
        showUserAlert(
          getLocationErrorCode(error) === 1
            ? 'Location permission needed'
            : 'Turn on device location',
          `${message} The address form will stay open. Return here and tap Use my current location after enabling it.`,
          [
            { text: 'Not now', style: 'cancel' },
            {
              text: 'Open settings',
              onPress: () => {
                openLocationSettings(error).catch(settingsError => {
                  showUserAlert(
                    'Could not open settings',
                    locationErrorMessage(settingsError),
                  );
                });
              },
            },
          ],
        );
      }
    } finally {
      setFetchingAddressLocation(false);
    }
  };

  const calculateDeliveryFromAddress = async (
    address: Pick<
      AddressDraft,
      'street_address' | 'city' | 'district' | 'state' | 'country' | 'zip_code'
    >,
  ) => {
    if (calculatingDelivery || fetchingAddressLocation || savingAddress) return;
    if (
      !deliverySettings ||
      deliverySettings.store_latitude == null ||
      deliverySettings.store_longitude == null
    ) {
      setDeliveryCalculationError(
        'Store coordinates are not set, so delivery distance cannot be calculated.',
      );
      return;
    }

    if (
      !address.street_address.trim() ||
      !address.city.trim() ||
      !address.state.trim() ||
      !address.zip_code.trim() ||
      !address.country.trim()
    ) {
      setDeliveryCalculationError(
        'Enter the street address, city, state, country, and PIN code before calculating delivery charges.',
      );
      return;
    }

    setCalculatingDelivery(true);
    setDeliveryCalculationError('');
    try {
      const query = [
        address.street_address,
        address.city,
        address.district,
        address.state,
        address.zip_code,
        address.country,
      ]
        .filter(Boolean)
        .join(', ');
      const readCoordinates = (results: unknown): DeliveryCoordinates | null => {
        const firstResult = Array.isArray(results) ? results[0] : null;
        if (typeof firstResult !== 'object' || firstResult === null) return null;
        const result = firstResult as Record<string, unknown>;
        const latitude = Number(result.lat);
        const longitude = Number(result.lon);
        if (
          !Number.isFinite(latitude) ||
          latitude < -90 ||
          latitude > 90 ||
          !Number.isFinite(longitude) ||
          longitude < -180 ||
          longitude > 180
        ) {
          return null;
        }
        return { latitude, longitude };
      };
      const lookup = async (url: string) => {
        const response = await fetch(url, {
          headers: { 'Accept-Language': 'en' },
        });
        if (!response.ok) {
          throw new Error(
            'Address lookup failed. Please check the address and try again.',
          );
        }
        return readCoordinates(await response.json());
      };
      const exactCoordinates = await lookup(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(query)}`,
      );
      let coordinates = exactCoordinates;
      let approximate = false;
      if (!coordinates) {
        await new Promise(resolve => setTimeout(resolve, 1100));
        coordinates = await lookup(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&postalcode=${encodeURIComponent(address.zip_code.trim())}&city=${encodeURIComponent(address.city.trim())}&state=${encodeURIComponent(address.state.trim())}&country=${encodeURIComponent(address.country.trim())}`,
        );
        approximate = Boolean(coordinates);
      }

      if (!coordinates) {
        throw new Error(
          'Could not locate that street address or PIN code. Check the address or use your current location.',
        );
      }

      setDeliveryCoordinates(coordinates);
      setDeliveryLocationIsApproximate(approximate);
    } catch (error) {
      setDeliveryCalculationError(
        error instanceof Error
          ? error.message
          : 'Unable to calculate delivery charges for this address.',
      );
    } finally {
      setCalculatingDelivery(false);
    }
  };

  const checkoutPayload = () => {
    const deliveryAddress =
      fulfillment === 'delivery'
        ? addresses.find(address => address.id === selectedAddressId)
        : undefined;

    return {
      customer_name: customerDetails.customer_name.trim(),
      customer_email: customerDetails.customer_email.trim(),
      customer_phone: customerDetails.customer_phone.trim(),
      fulfillment_type: fulfillment === 'pickup' ? 'Pickup' : 'Delivery',
      street_address: deliveryAddress?.street_address ?? '',
      city: deliveryAddress?.city ?? '',
      district: deliveryAddress?.district ?? '',
      state: deliveryAddress?.state ?? '',
      country: deliveryAddress?.country || 'India',
      zip_code: deliveryAddress?.zip_code ?? '',
      payment_method: paymentMethod === 'cod' ? 'Cash' : 'Razorpay',
      ...(buyNowItem
        ? {
            buy_now_items: buildBuyNowOrderItems(buyNowItem),
          }
        : {}),
      coupon_code: couponIsApplied ? appliedCoupon.code : '',
      delivery_latitude:
        fulfillment === 'delivery'
          ? deliveryCoordinates?.latitude ?? null
          : null,
      delivery_longitude:
        fulfillment === 'delivery'
          ? deliveryCoordinates?.longitude ?? null
          : null,
      express_delivery: fulfillment === 'delivery' && expressDelivery,
    };
  };

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code || couponLoading || submitting) return;
    setCouponLoading(true);
    setCouponError('');
    try {
      const { data } = await api.post<{
        coupon?: {
          code?: unknown;
          name?: unknown;
          discount_amount?: unknown;
        };
      }>('/orders/checkout/apply-coupon', {
        ...checkoutPayload(),
        coupon_code: code,
      });
      const coupon = data?.coupon;
      const discountAmount = Number(coupon?.discount_amount);
      if (
        typeof coupon?.code !== 'string' ||
        !coupon.code.trim() ||
        typeof coupon.name !== 'string' ||
        !coupon.name.trim() ||
        !Number.isFinite(discountAmount) ||
        discountAmount <= 0 ||
        subtotal === null ||
        discountAmount > subtotal
      ) {
        throw new Error('The server returned an invalid coupon response.');
      }
      const normalizedCode = coupon.code.trim().toUpperCase();
      setAppliedCoupon({
        code: normalizedCode,
        name: coupon.name.trim(),
        discount_amount: discountAmount,
        cartSignature,
      });
      setCouponInput(normalizedCode);
    } catch (error) {
      setAppliedCoupon(null);
      setCouponError(responseMessage(error));
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
  };

  const placeOrder = async () => {
    if (!quote || submitting) return;
    if (!deliverySettings || !deliveryQuote) {
      setSubmitError(
        'Current delivery settings are unavailable. Please retry before placing your order.',
      );
      return;
    }
    if (deliveryQuote.outside_delivery_range) {
      setSubmitError(
        `Delivery is available only within ${deliverySettings.max_delivery_distance} km of our store.`,
      );
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    let completedPaymentId: string | null = null;
    const payload = checkoutPayload();
    try {
      if (paymentMethod === 'cod') {
        const { data } = await api.post<CheckoutOrderResponse>(
          '/orders/checkout',
          payload,
        );
        const order = data?.order ?? data;
        const orderId = order?.order_id ?? order?.id;
        if (orderId == null) {
          throw new Error(
            'The server did not confirm the order. Please try again.',
          );
        }
        showUserAlert(
          'Order placed',
          `Your order ${order.order_id ?? `#${orderId}`} is confirmed.`,
        );
        await onOrderPlaced();
        return;
      }

      const { data: paymentOrder } = await api.post<PaymentOrderResponse>(
        '/orders/checkout/payment-order',
        payload,
      );
      if (
        !paymentOrder.key_id ||
        !paymentOrder.order_id ||
        !Number.isSafeInteger(paymentOrder.amount) ||
        paymentOrder.amount < 100 ||
        paymentOrder.currency !== 'INR'
      ) {
        throw new Error(
          'The server returned invalid Razorpay payment details.',
        );
      }

      const paymentResponse = await RazorpayCheckout.open({
        key: paymentOrder.key_id,
        amount: paymentOrder.amount,
        currency: paymentOrder.currency,
        name: 'Q Living Furniture',
        description: 'Furniture order payment',
        order_id: paymentOrder.order_id,
        prefill: {
          name: payload.customer_name,
          email: payload.customer_email,
          contact: payload.customer_phone,
        },
        theme: { color: '#351D0E' },
        config: {
          display: {
            blocks: {
              all_payment_methods: {
                name: 'All Payment Options',
                instruments: [
                  { method: 'upi' },
                  { method: 'card' },
                  { method: 'wallet' },
                  { method: 'netbanking' },
                  { method: 'emi' },
                ],
              },
            },
            sequence: ['block.all_payment_methods'],
            preferences: { show_default_blocks: false },
          },
        },
      });
      completedPaymentId = paymentResponse.razorpay_payment_id;

      const { data } = await api.post<CheckoutOrderResponse>(
        '/orders/checkout/verify-payment',
        { ...payload, ...paymentResponse },
      );
      const order = data?.order ?? data;
      const orderId = order?.order_id ?? order?.id;
      if (orderId == null) {
        throw new Error(
          'The server did not confirm the paid order. Please contact support.',
        );
      }
      showUserAlert(
        'Order placed',
        `Your order ${order.order_id ?? `#${orderId}`} is confirmed.`,
      );
      await onOrderPlaced();
    } catch (error) {
      setSubmitError(
        completedPaymentId
          ? `Payment ${completedPaymentId} was received, but the order could not be confirmed: ${responseMessage(
              error,
            )} Please contact support if this remains unresolved.`
          : responseMessage(error),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedAddress = addresses.find(
    address => address.id === selectedAddressId,
  );
  const destinationReady =
    fulfillment === 'delivery' ? selectedAddress != null : true;
  const contactReady =
    customerDetails.customer_name.trim().length > 0 &&
    customerDetails.customer_phone.trim().length > 0;
  const orderReady =
    destinationReady &&
    contactReady &&
    quote != null &&
    deliverySettings != null &&
    deliveryQuote != null &&
    totalAmount != null &&
    !quoteLoading &&
    !quoteError &&
    !deliverySettingsError &&
    !deliveryQuote?.outside_delivery_range &&
    !submitting;

  return (
    <View className="px-4 pb-8 pt-3">
      <View className="mb-5 flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to cart"
          onPress={onBack}
          className="mr-3 h-[40px] w-[40px] items-center justify-center rounded-full bg-white"
        >
          <ArrowLeft size={19} color="#351D0E" />
        </Pressable>
        <View>
          <Text className="text-[23px] font-black text-[#351D0E]">
            Checkout
          </Text>
          <Text className="text-[12px] text-[#8B735E]">
            Secure your furniture order
          </Text>
        </View>
      </View>

      <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
        <Text className="mb-3 text-[14px] font-black text-[#351D0E]">
          Fulfilment
        </Text>
        <View className="flex-row gap-3">
          {(
            [
              ['delivery', 'Home delivery', MapPin],
              ['pickup', 'Pick up', Store],
            ] as const
          ).map(([value, label, Icon]) => {
            const selected = fulfillment === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  setFulfillment(value);
                  if (value === 'pickup') setExpressDelivery(false);
                }}
                className={`flex-1 flex-row items-center rounded-[13px] border p-3 ${
                  selected
                    ? 'border-[#F97316] bg-[#FFF5ED]'
                    : 'border-[#E7DCCF] bg-white'
                }`}
              >
                <Icon size={17} color={selected ? '#F97316' : '#8B735E'} />
                <Text className="ml-2 flex-1 text-[12px] font-bold text-[#351D0E]">
                  {label}
                </Text>
                <RadioMark selected={selected} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
        <Text className="mb-3 text-[14px] font-black text-[#351D0E]">
          Customer details
        </Text>
        <CheckoutInput
          label="Full name"
          value={customerDetails.customer_name}
          onChangeText={value =>
            setCustomerDetails(current => ({
              ...current,
              customer_name: value,
            }))
          }
          placeholder="Your name"
        />
        <CheckoutInput
          label="Phone number"
          value={customerDetails.customer_phone}
          onChangeText={value =>
            setCustomerDetails(current => ({
              ...current,
              customer_phone: value,
            }))
          }
          keyboardType="phone-pad"
          placeholder="Mobile number"
        />
        <CheckoutInput
          label="Email address (optional)"
          value={customerDetails.customer_email}
          onChangeText={value =>
            setCustomerDetails(current => ({
              ...current,
              customer_email: value,
            }))
          }
          keyboardType="email-address"
          placeholder="you@example.com"
        />
      </View>

      {fulfillment === 'delivery' ? (
        <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-[14px] font-black text-[#351D0E]">
              Delivery address
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAddressFormError('');
                setAddressDraft(emptyAddress);
                setDeliveryCoordinates(null);
                setDeliveryLocationIsApproximate(false);
                setAddressModalOpen(true);
              }}
              className="rounded-full bg-[#FFF0E1] px-3 py-2"
            >
              <Text className="text-[11px] font-bold text-[#B94719]">
                + Add new
              </Text>
            </Pressable>
          </View>
          {addressesLoading ? (
            <ActivityIndicator color="#F97316" />
          ) : addressesError && addresses.length === 0 ? (
            <Text className="text-[12px] text-[#8B2D20]">{addressesError}</Text>
          ) : addresses.length === 0 ? (
            <Text className="text-[12px] leading-5 text-[#8B735E]">
              Add a delivery address to continue.
            </Text>
          ) : (
            <>
              {addressesError ? (
                <Text className="mb-2 text-[12px] text-[#8B2D20]">
                  {addressesError}
                </Text>
              ) : null}
              {addresses.map(address => {
                const selected = address.id === selectedAddressId;
                return (
                  <Pressable
                    key={address.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setSelectedAddressId(address.id);
                      if (address.id !== selectedAddressId) {
                        setDeliveryCoordinates(null);
                        setDeliveryLocationIsApproximate(false);
                      }
                      setCustomerDetails(current => ({
                        customer_name:
                          address.customer_name || current.customer_name,
                        customer_email:
                          address.customer_email || current.customer_email,
                        customer_phone:
                          address.customer_phone || current.customer_phone,
                      }));
                    }}
                    className={`mb-2 flex-row items-start rounded-[13px] border p-3 ${
                      selected
                        ? 'border-[#F97316] bg-[#FFF9F4]'
                        : 'border-[#EFE6DC]'
                    }`}
                  >
                    <View className="mr-3 mt-0.5">
                      <RadioMark selected={selected} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-[12px] font-bold text-[#351D0E]">
                        {address.label || 'Address'} · {address.customer_name}
                      </Text>
                      <Text className="mt-1 text-[11px] leading-4 text-[#725D4B]">
                        {[
                          address.street_address,
                          address.city,
                          address.state,
                          address.zip_code,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </Text>
                      <Text className="mt-1 text-[11px] text-[#8B735E]">
                        {address.customer_phone}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
              {selectedAddress ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    disabled={
                      calculatingDelivery ||
                      fetchingAddressLocation ||
                      savingAddress
                    }
                    onPress={() =>
                      calculateDeliveryFromAddress(selectedAddress)
                    }
                    className="mt-1 h-[44px] flex-row items-center justify-center rounded-[12px] border border-[#F6C79F] bg-[#FFF5ED] disabled:opacity-60"
                  >
                    {calculatingDelivery ? (
                      <ActivityIndicator size="small" color="#B94719" />
                    ) : (
                      <MapPin size={15} color="#B94719" />
                    )}
                    <Text className="ml-2 text-[12px] font-bold text-[#B94719]">
                      {calculatingDelivery
                        ? 'Calculating delivery distance…'
                        : 'Calculate delivery distance'}
                    </Text>
                  </Pressable>
                  {deliveryCoordinates && deliveryDistanceKm != null ? (
                    <Text className="mt-2 text-[11px] font-semibold text-green-700">
                      {deliveryLocationIsApproximate
                        ? 'Approximate delivery distance (PIN-code area)'
                        : 'Delivery distance'}
                      : {deliveryDistanceKm} km
                    </Text>
                  ) : null}
                  {deliveryCalculationError ? (
                    <Text className="mt-2 text-[11px] text-red-700">
                      {deliveryCalculationError}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </>
          )}
          {addressesError ? (
            <Pressable
              onPress={() => loadAddresses(true)}
              className="mt-2 self-start"
            >
              <Text className="text-[12px] font-bold text-[#B94719]">
                Try loading addresses again
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
          <Text className="text-[14px] font-black text-[#351D0E]">
            Store pickup
          </Text>
          <Text className="mt-2 text-[12px] leading-5 text-[#8B735E]">
            Pickup was selected. The store will share collection details after
            your order is confirmed.
          </Text>
        </View>
      )}

      <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
        <Text className="mb-3 text-[14px] font-black text-[#351D0E]">
          Payment method
        </Text>
        {(
          [
            ['razorpay', 'Pay online', 'UPI, cards & net banking', CreditCard],
            ['cod', 'Cash on delivery', 'Pay when your order arrives', Wallet],
          ] as const
        ).map(([value, label, detail, Icon]) => {
          const selected = paymentMethod === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setPaymentMethod(value)}
              className={`mb-2 flex-row items-center rounded-[13px] border p-3 ${
                selected ? 'border-[#F97316] bg-[#FFF9F4]' : 'border-[#EFE6DC]'
              }`}
            >
              <Icon size={18} color={selected ? '#F97316' : '#8B735E'} />
              <View className="ml-3 flex-1">
                <Text className="text-[12px] font-bold text-[#351D0E]">
                  {label}
                </Text>
                <Text className="mt-0.5 text-[10px] text-[#8B735E]">
                  {detail}
                </Text>
              </View>
              <RadioMark selected={selected} />
            </Pressable>
          );
        })}
      </View>

      <View className="mb-4 rounded-[18px] border border-[#F0E7DE] bg-white p-4">
        <View className="mb-3 flex-row items-center">
          <PackageCheck size={17} color="#F97316" />
          <Text className="ml-2 text-[14px] font-black text-[#351D0E]">
            Order summary
          </Text>
        </View>
        {items.map(item => (
          <View key={item.id} className="mb-2 flex-row justify-between">
            <Text
              numberOfLines={1}
              className="mr-3 flex-1 text-[11px] text-[#725D4B]"
            >
              {item.name} × {Number(item.quantity)}
            </Text>
            <Text className="text-[11px] font-semibold text-[#351D0E]">
              {formatPrice(Number(item.price) * Number(item.quantity))}
            </Text>
          </View>
        ))}
        <View className="mt-1 border-t border-[#F0E7DE] pt-3">
          <View className="mb-3 rounded-[12px] border border-[#F0E7DE] bg-[#FFFCF8] p-3">
            <Text className="mb-2 text-[11px] font-bold text-[#351D0E]">
              Coupon code
            </Text>
            <View className="flex-row items-center">
              <TextInput
                value={couponInput}
                onChangeText={value => {
                  setCouponInput(value.toUpperCase());
                  setCouponError('');
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={64}
                editable={!couponLoading && !submitting}
                placeholder="Enter coupon code"
                placeholderTextColor="#C0A99A"
                className="h-[42px] flex-1 rounded-l-[10px] border border-[#E7DCCF] bg-white px-3 text-[12px] text-[#351D0E]"
              />
              <Pressable
                accessibilityRole="button"
                disabled={
                  couponLoading ||
                  submitting ||
                  (!couponIsApplied && !couponInput.trim())
                }
                onPress={couponIsApplied ? removeCoupon : applyCoupon}
                className="h-[42px] min-w-[72px] flex-row items-center justify-center rounded-r-[10px] bg-[#351D0E] px-3 disabled:opacity-50"
              >
                {couponLoading ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text className="text-[11px] font-bold text-white">
                    {couponIsApplied ? 'Remove' : 'Apply'}
                  </Text>
                )}
              </Pressable>
            </View>
            {couponIsApplied ? (
              <Text className="mt-2 text-[11px] font-semibold text-green-700">
                {appliedCoupon.name} applied
              </Text>
            ) : null}
            {couponError ? (
              <Text className="mt-2 text-[11px] text-red-700">
                {couponError}
              </Text>
            ) : null}
          </View>

          {fulfillment === 'delivery' && deliverySettings?.express_delivery ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: expressDelivery }}
              disabled={submitting}
              onPress={() => setExpressDelivery(current => !current)}
              className="mb-3 flex-row items-center rounded-[12px] border border-[#E7DCCF] bg-white p-3"
            >
              <Truck size={16} color="#B94719" />
              <View className="ml-2 flex-1">
                <Text className="text-[11px] font-bold text-[#351D0E]">
                  Express delivery
                </Text>
                <Text className="mt-0.5 text-[10px] text-[#8B735E]">
                  Estimated: {deliverySettings.estimated_delivery}
                </Text>
              </View>
              <Text className="mr-2 text-[11px] font-bold text-[#351D0E]">
                {formatPrice(deliverySettings.express_charge)}
              </Text>
              <RadioMark selected={expressDelivery} />
            </Pressable>
          ) : null}

          {quoteLoading ? (
            <View className="flex-row items-center py-2">
              <ActivityIndicator size="small" color="#F97316" />
              <Text className="ml-2 text-[11px] text-[#8B735E]">
                Fetching tax and delivery settings…
              </Text>
            </View>
          ) : quote &&
            deliveryQuote &&
            subtotal !== null &&
            totalAmount !== null ? (
            <>
              <SummaryLine label="Subtotal" value={subtotal} />
              {couponDiscount > 0 ? (
                <SummaryLine
                  label={`Coupon discount (${
                    appliedCoupon?.code ?? couponInput.trim().toUpperCase()
                  })`}
                  value={`−${formatPrice(couponDiscount)}`}
                />
              ) : null}
              {couponDiscount > 0 ? (
                <SummaryLine
                  label="Amount after discount"
                  value={discountedSubtotal ?? 0}
                />
              ) : null}
              <SummaryLine
                label={
                  !gstSettings?.gst_enabled
                    ? 'GST (disabled)'
                    : gstSettings.tax_mode === 'Tax Inclusive'
                    ? `GST included (${quote.gst_rate}%)`
                    : `GST (${quote.gst_rate}%)`
                }
                value={quote.gst_amount}
              />
              <SummaryLine
                label={
                  fulfillment === 'pickup'
                    ? 'Pickup charges'
                    : deliveryQuote.delivery_distance_km == null
                    ? 'Delivery charges'
                    : `Delivery (${deliveryQuote.delivery_distance_km} km)`
                }
                value={
                  fulfillment === 'pickup'
                    ? 'None'
                    : deliveryQuote.standard_delivery_charge === 0
                    ? 'Free'
                    : deliveryQuote.standard_delivery_charge
                }
              />
              {deliveryQuote.express_delivery_charge > 0 ? (
                <SummaryLine
                  label="Express delivery"
                  value={deliveryQuote.express_delivery_charge}
                />
              ) : null}
              {fulfillment === 'delivery' &&
              deliverySettings?.estimated_delivery ? (
                <SummaryLine
                  label="Estimated delivery"
                  value={deliverySettings.estimated_delivery}
                />
              ) : null}
              {fulfillment === 'delivery' &&
              !deliveryCoordinates &&
              deliverySettings &&
              (deliverySettings.per_km_charge > 0 ||
                deliverySettings.max_delivery_distance > 0) ? (
                <Text className="my-2 rounded-[10px] bg-[#FFF7EF] px-3 py-2 text-[10px] leading-4 text-[#8B5A35]">
                  {deliverySettings.store_latitude == null
                    ? 'Store coordinates are not set, so distance fees and range checks are unavailable.'
                    : 'Use current location when adding an address to include distance-based delivery charges and check the delivery range.'}
                </Text>
              ) : null}
              {deliveryQuote.outside_delivery_range && deliverySettings ? (
                <Text className="my-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                  Delivery is available only within{' '}
                  {deliverySettings.max_delivery_distance} km of our store.
                </Text>
              ) : null}
              <View className="mt-2 flex-row justify-between border-t border-[#F0E7DE] pt-3">
                <Text className="text-[13px] font-black text-[#351D0E]">
                  Total
                </Text>
                <Text className="text-[16px] font-black text-[#351D0E]">
                  {formatPrice(Number(totalAmount))}
                </Text>
              </View>
            </>
          ) : (
            <Text className="text-[11px] leading-4 text-[#8B735E]">
              Checkout totals are calculated using current tax and delivery
              settings from the server.
            </Text>
          )}
          {quoteError ? (
            <View className="mt-3 flex-row items-center rounded-[11px] bg-red-50 px-3 py-2">
              <Text className="flex-1 text-[11px] leading-4 text-red-700">
                {quoteError}
              </Text>
              {gstSettingsError ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setGstSettingsLoadKey(current => current + 1)}
                  className="ml-3 rounded-full bg-white px-3 py-2"
                >
                  <Text className="text-[11px] font-bold text-red-700">
                    Retry
                  </Text>
                </Pressable>
              ) : null}
              {deliverySettingsError ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setDeliverySettingsLoadKey(current => current + 1)
                  }
                  className="ml-3 rounded-full bg-white px-3 py-2"
                >
                  <Text className="text-[11px] font-bold text-red-700">
                    Retry
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {submitError ? (
        <View className="mb-3 rounded-[12px] bg-red-50 px-4 py-3">
          <Text className="text-[12px] text-red-700">{submitError}</Text>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={!orderReady}
        onPress={placeOrder}
        className="mb-2 h-[52px] flex-row items-center justify-center rounded-[15px] bg-[#F97316] disabled:opacity-50"
      >
        {submitting ? (
          <ActivityIndicator size="small" color="white" />
        ) : (
          <Check size={17} color="white" />
        )}
        <Text className="ml-2 text-[14px] font-black text-white">
          {submitting
            ? 'Processing…'
            : paymentMethod === 'cod'
            ? 'Place order'
            : 'Continue to Razorpay'}
        </Text>
      </Pressable>
      <View className="mb-3 flex-row items-center justify-center">
        <Check size={12} color="#8B735E" />
        <Text className="ml-1 text-[10px] text-[#8B735E]">
          Coupon, tax and delivery totals are confirmed by the server at
          checkout
        </Text>
      </View>

      <Modal
        visible={addressModalOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 justify-end bg-black/40"
        >
          <View
            className="max-h-[90%] rounded-t-[24px] bg-[#FCFAF7] px-5 pt-4"
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <View className="mb-3 flex-row items-center justify-between">
              <View>
                <Text className="text-[16px] font-black text-[#351D0E]">
                  Add delivery address
                </Text>
                <Text className="mt-0.5 text-[11px] text-[#8B735E]">
                  Saved securely for your orders
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close address form"
                onPress={() => setAddressModalOpen(false)}
                className="h-[34px] w-[34px] items-center justify-center rounded-full bg-white"
              >
                <X size={16} color="#351D0E" />
              </Pressable>
            </View>
            <ScrollView
              ref={addressFormScrollRef}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={addressScrollContentStyle}
            >
              <Pressable
                accessibilityRole="button"
                disabled={fetchingAddressLocation}
                onPress={fetchAddressLocation}
                className="mb-4 h-[44px] flex-row items-center justify-center rounded-[12px] border border-[#F6C79F] bg-[#FFF5ED] disabled:opacity-60"
              >
                {fetchingAddressLocation ? (
                  <ActivityIndicator size="small" color="#F97316" />
                ) : (
                  <MapPin size={15} color="#B94719" />
                )}
                <Text className="ml-2 text-[12px] font-bold text-[#B94719]">
                  {fetchingAddressLocation
                    ? 'Fetching your address…'
                    : 'Use my current location'}
                </Text>
              </Pressable>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <CheckoutInput
                    label="Label"
                    value={addressDraft.label}
                    onChangeText={value => updateAddressDraft({ label: value })}
                    placeholder="Home"
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
                <View className="flex-1">
                  <CheckoutInput
                    label="Full name"
                    value={addressDraft.customer_name}
                    onChangeText={value =>
                      updateAddressDraft({ customer_name: value })
                    }
                    placeholder="Recipient name"
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
              </View>
              <CheckoutInput
                label="Phone number"
                value={addressDraft.customer_phone}
                onChangeText={value =>
                  updateAddressDraft({ customer_phone: value })
                }
                keyboardType="phone-pad"
                placeholder="Mobile number"
                onFocus={scrollAddressInputIntoView}
              />
              <CheckoutInput
                label="Street address"
                value={addressDraft.street_address}
                onChangeText={value =>
                  updateAddressDraft({ street_address: value })
                }
                placeholder="Door no, street, area"
                onFocus={scrollAddressInputIntoView}
              />
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <CheckoutInput
                    label="City"
                    value={addressDraft.city}
                    onChangeText={value => updateAddressDraft({ city: value })}
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
                <View className="flex-1">
                  <CheckoutInput
                    label="State"
                    value={addressDraft.state}
                    onChangeText={value => updateAddressDraft({ state: value })}
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
              </View>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <CheckoutInput
                    label="District (optional)"
                    value={addressDraft.district ?? ''}
                    onChangeText={value =>
                      updateAddressDraft({ district: value })
                    }
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
                <View className="flex-1">
                  <CheckoutInput
                    label="PIN code"
                    value={addressDraft.zip_code}
                    onChangeText={value =>
                      updateAddressDraft({ zip_code: value })
                    }
                    keyboardType="numeric"
                    placeholder="6-digit PIN"
                    onFocus={scrollAddressInputIntoView}
                  />
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={
                  calculatingDelivery ||
                  fetchingAddressLocation ||
                  savingAddress
                }
                onPress={() => calculateDeliveryFromAddress(addressDraft)}
                className="mb-3 h-[44px] flex-row items-center justify-center rounded-[12px] border border-[#F6C79F] bg-[#FFF5ED] disabled:opacity-60"
              >
                {calculatingDelivery ? (
                  <ActivityIndicator size="small" color="#B94719" />
                ) : (
                  <MapPin size={15} color="#B94719" />
                )}
                <Text className="ml-2 text-[12px] font-bold text-[#B94719]">
                  {calculatingDelivery
                    ? 'Calculating delivery charge…'
                    : 'Calculate delivery charge'}
                </Text>
              </Pressable>
              {deliveryCoordinates ? (
                <Text className="mb-3 text-[11px] font-semibold text-green-700">
                  {deliveryLocationIsApproximate
                    ? 'Approximate delivery distance (PIN-code area)'
                    : 'Delivery distance calculated'}
                  {deliveryDistanceKm == null
                    ? '.'
                    : `: ${deliveryDistanceKm} km.`}
                </Text>
              ) : null}
              {addressFormError || deliveryCalculationError ? (
                <Text className="mb-3 text-[11px] text-red-700">
                  {addressFormError || deliveryCalculationError}
                </Text>
              ) : null}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              disabled={savingAddress}
              onPress={saveAddress}
              className="h-[48px] flex-row items-center justify-center rounded-[14px] bg-[#F97316] disabled:opacity-60"
            >
              {savingAddress ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Check size={15} color="white" />
              )}
              <Text className="ml-2 text-[13px] font-bold text-white">
                {savingAddress ? 'Saving…' : 'Save address'}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function SummaryLine({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  const parsed = Number(value);
  return (
    <View className="mb-2 flex-row justify-between">
      <Text className="text-[11px] text-[#725D4B]">{label}</Text>
      <Text className="text-[11px] font-semibold text-[#351D0E]">
        {formatPrice(Number.isFinite(parsed) ? parsed : 0)}
      </Text>
    </View>
  );
}
