import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import { useAdminAlert } from '../Navigation/AdminAlert';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  MessageSquare,
  Package,
  Plus,
  Reply,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  launchImageLibrary,
  type Asset,
  type ImagePickerResponse,
} from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, {
  API_BASE_URL,
  invalidateApiResponseCache,
} from '../../api';
import TopHeader from '../Navigation/TopHeader';
import { AdminListSkeleton, AdminStatCard, AdminSkeletonBlock } from '../Navigation/AdminSkeletons';

type ReviewStatus = 'Pending' | 'Published' | 'Flagged';

type ReviewRecord = {
  id: number | string;
  product_id?: number | string | null;
  combo_id?: number | string | null;
  product_name?: string | null;
  combo_name?: string | null;
  user_name?: string | null;
  user_email?: string | null;
  rating?: number | string;
  comment?: string | null;
  review_image?: string | null;
  admin_reply?: string | null;
  status?: ReviewStatus;
  created_at?: string;
};

type ReviewStats = {
  total_reviews?: number | string;
  average_rating?: number | string;
  pending_count?: number | string;
};

type ReviewProduct = {
  id: number | string;
  name: string;
  product_code?: string;
  combo_code?: string;
};

type ReviewCatalogItem = ReviewProduct & {
  type: 'Product' | 'Combo';
};

type ReviewCatalogResponse = {
  products?: ReviewProduct[];
  combos?: ReviewProduct[];
  pagination?: {
    totalPages?: number | string;
  };
};

type ReviewForm = {
  product_id: string;
  combo_id: string;
  user_name: string;
  user_email: string;
  rating: number;
  comment: string;
  review_image: string | null;
};

type ReviewsProps = {
  onBackPress: () => void;
  onScrollVisibilityChange?: (visible: boolean) => void;
};

type ReviewsResponse = {
  reviews?: ReviewRecord[];
  stats?: ReviewStats | null;
};

const initialForm: ReviewForm = {
  product_id: '',
  combo_id: '',
  user_name: '',
  user_email: '',
  rating: 5,
  comment: '',
  review_image: null,
};

const modalStyles = StyleSheet.create({
  addReviewFab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C2410C',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  keyboardAvoiding: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    flexShrink: 1,
  },
  scroll: {
    flexShrink: 1,
    minHeight: 0,
  },
});

const toNumber = (value: number | string | undefined, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const fetchAllReviewCatalogItems = async (
  endpoint: '/products' | '/combos',
  itemType: 'Product' | 'Combo',
): Promise<ReviewCatalogItem[]> => {
  const items: ReviewCatalogItem[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const response = await api.get<ReviewCatalogResponse>(endpoint, {
      params: {
        page,
        limit: 10,
        search: '',
        status: 'All',
        ...(itemType === 'Product' ? { exclude_combo_products: true } : {}),
      },
    });
    const pageItems =
      itemType === 'Product' ? response.data.products : response.data.combos;
    if (!Array.isArray(pageItems)) {
      throw new Error(
        `The ${itemType.toLowerCase()} response did not contain a valid item list.`,
      );
    }
    items.push(...pageItems.map(item => ({ ...item, type: itemType })));
    if (page === 1) {
      totalPages = Math.max(
        1,
        toNumber(response.data.pagination?.totalPages, 1),
      );
    }
  }
  return items;
};

const resolveReviewImage = (image?: string | null) => {
  if (!image) return undefined;
  if (/^(https?:|data:|blob:)/i.test(image)) return image;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${image.startsWith('/') ? '' : '/'}${image}`;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error !== 'object' || error === null) return fallback;
  if (
    'response' in error &&
    typeof error.response === 'object' &&
    error.response
  ) {
    const response = error.response as { data?: { message?: unknown } };
    if (typeof response.data?.message === 'string')
      return response.data.message;
  }
  if ('message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return fallback;
};

const formatDate = (value?: string) => {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
};

const statusColor: Record<
  ReviewStatus,
  { background: string; foreground: string }
> = {
  Published: { background: '#ECFDF5', foreground: '#047857' },
  Pending: { background: '#FFFBEB', foreground: '#B45309' },
  Flagged: { background: '#FEF2F2', foreground: '#B91C1C' },
};

const imageFileName = (asset: Asset) => {
  if (asset.fileName) return asset.fileName;
  return `review-${Date.now()}.${asset.type?.split('/')[1] || 'jpg'}`;
};

export default function Review({
  onBackPress,
  onScrollVisibilityChange,
}: ReviewsProps) {
  const insets = useSafeAreaInsets();
  const showAdminAlert = useAdminAlert();
  const addReviewFabPosition = useMemo(
    () => ({ bottom: Math.max(insets.bottom, 12) + 16 }),
    [insets.bottom],
  );
  const lastScrollY = useRef(0);
  const requestId = useRef(0);
  const lastRefreshKey = useRef(0);
  const hasLoadedReviews = useRef(false);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All');
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [filterPicker, setFilterPicker] = useState<'status' | 'rating' | null>(
    null,
  );
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyReviewId, setBusyReviewId] = useState<number | string | null>(
    null,
  );
  const [activeReplyId, setActiveReplyId] = useState<number | string | null>(
    null,
  );
  const [replyText, setReplyText] = useState('');
  const [addVisible, setAddVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [catalogItems, setCatalogItems] = useState<ReviewCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [productPickerVisible, setProductPickerVisible] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [newReview, setNewReview] = useState<ReviewForm>(initialForm);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const id = ++requestId.current;
    const manualRefresh = refreshKey !== lastRefreshKey.current;
    lastRefreshKey.current = refreshKey;
    if (manualRefresh) {
      if (hasLoadedReviews.current) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
    } else if (!hasLoadedReviews.current) {
      setLoading(true);
    }
    setLoadError(null);
    const params: Record<string, string | number> = {};
    if (statusFilter !== 'All') params.status = statusFilter;
    if (ratingFilter) params.rating = ratingFilter;
    if (search) params.search = search;

    const loadReviews = async () => {
      try {
        const response = await api.get<ReviewsResponse>('/reviews/admin/all', {
          params,
        });
        if (id !== requestId.current) return;
        if (!Array.isArray(response.data.reviews)) {
          throw new Error('The review response did not contain a review list.');
        }
        setReviews(response.data.reviews);
        setStats(response.data.stats ?? null);
        hasLoadedReviews.current = true;
      } catch (error: unknown) {
        if (id !== requestId.current) return;
        if (!hasLoadedReviews.current) setReviews([]);
        setLoadError(getErrorMessage(error, 'Could not load reviews.'));
        if (__DEV__) console.warn('[Review] Could not load reviews:', error);
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };
    loadReviews();
    return () => {
      if (id === requestId.current) requestId.current += 1;
    };
  }, [statusFilter, ratingFilter, search, refreshKey]);

  useEffect(() => {
    if (!addVisible) return;
    let active = true;
    setCatalogLoading(true);
    setCatalogError(null);
    const loadCatalog = async () => {
      try {
        const [products, combos] = await Promise.all([
          fetchAllReviewCatalogItems('/products', 'Product'),
          fetchAllReviewCatalogItems('/combos', 'Combo'),
        ]);
        if (!active) return;
        setCatalogItems([...products, ...combos]);
      } catch (error: unknown) {
        if (!active) return;
        setCatalogError(
          getErrorMessage(error, 'Could not load products and combos.'),
        );
        if (__DEV__)
          console.warn('[Review] Could not load products and combos:', error);
      } finally {
        if (active) setCatalogLoading(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, [addVisible]);

  const filteredCatalogItems = useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    return catalogItems.filter(item =>
      `${item.type} ${item.name} ${item.product_code || ''} ${
        item.combo_code || ''
      }`
        .toLowerCase()
        .includes(query),
    );
  }, [catalogItems, productSearch]);

  const updateStatus = async (review: ReviewRecord, status: ReviewStatus) => {
    setBusyReviewId(review.id);
    try {
      await api.put(`/reviews/admin/${review.id}/status`, { status });
      setRefreshKey(value => value + 1);
      showAdminAlert('Review updated', `Review marked ${status.toLowerCase()}.`);
    } catch (error: unknown) {
      if (__DEV__) console.warn('[Review] Could not update status:', error);
      showAdminAlert(
        'Update failed',
        getErrorMessage(error, 'Could not update this review.'),
      );
    } finally {
      setBusyReviewId(null);
    }
  };

  const deleteReview = (review: ReviewRecord) => {
    showAdminAlert('Delete review?', 'This review will be permanently removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusyReviewId(review.id);
          try {
            await api.delete(`/reviews/admin/${review.id}`);
            setRefreshKey(value => value + 1);
          } catch (error: unknown) {
            if (__DEV__)
              console.warn('[Review] Could not delete review:', error);
            showAdminAlert(
              'Delete failed',
              getErrorMessage(error, 'Could not delete this review.'),
            );
          } finally {
            setBusyReviewId(null);
          }
        },
      },
    ]);
  };

  const openReply = (review: ReviewRecord) => {
    setActiveReplyId(current => (current === review.id ? null : review.id));
    setReplyText(review.admin_reply || '');
  };

  const sendReply = async (review: ReviewRecord) => {
    const reply = replyText.trim();
    if (!reply) {
      showAdminAlert('Reply required', 'Enter a reply before sending.');
      return;
    }
    if (reply.length > 5000) {
      showAdminAlert('Reply too long', 'Keep the reply under 5,000 characters.');
      return;
    }
    setBusyReviewId(review.id);
    try {
      await api.put(`/reviews/admin/${review.id}/reply`, {
        admin_reply: reply,
      });
      setActiveReplyId(null);
      setReplyText('');
      setRefreshKey(value => value + 1);
      showAdminAlert('Reply sent', 'Your response was added to the review.');
    } catch (error: unknown) {
      if (__DEV__) console.warn('[Review] Could not send reply:', error);
      showAdminAlert(
        'Reply failed',
        getErrorMessage(error, 'Could not send this reply.'),
      );
    } finally {
      setBusyReviewId(null);
    }
  };

  const uploadReviewImage = async () => {
    let pickerResult: ImagePickerResponse;
    try {
      pickerResult = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.9,
      });
    } catch (error: unknown) {
      if (__DEV__) console.warn('[Review] Photo selection failed:', error);
      showAdminAlert(
        'Photo unavailable',
        getErrorMessage(error, 'Could not open the photo library.'),
      );
      return;
    }
    if (pickerResult.didCancel) return;
    if (pickerResult.errorCode) {
      showAdminAlert(
        'Photo unavailable',
        pickerResult.errorMessage || 'Could not open the photo library.',
      );
      return;
    }
    const asset = pickerResult.assets?.[0];
    if (!asset?.uri) {
      showAdminAlert('Photo unavailable', 'No photo was selected.');
      return;
    }
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      showAdminAlert('Photo too large', 'Choose an image smaller than 5 MB.');
      return;
    }
    const mimeType = asset.type || 'image/jpeg';
    if (
      !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mimeType)
    ) {
      showAdminAlert(
        'Unsupported photo',
        'Choose a JPG, PNG, GIF, or WEBP image.',
      );
      return;
    }

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        name: imageFileName(asset),
        type: mimeType,
      } as unknown as Blob);
      const response = await api.post<{ url?: string }>(
        '/reviews/upload',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      if (!response.data.url) {
        throw new Error('The server did not return an image URL.');
      }
      setNewReview(current => ({
        ...current,
        review_image: response.data.url!,
      }));
    } catch (error: unknown) {
      if (__DEV__) console.warn('[Review] Image upload failed:', error);
      showAdminAlert(
        'Upload failed',
        getErrorMessage(error, 'Could not upload this review image.'),
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const closeAddModal = () => {
    if (submitting || uploadingImage) return;
    setAddVisible(false);
    setProductPickerVisible(false);
    setNewReview(initialForm);
    setProductSearch('');
  };

  const submitReview = async () => {
    const userName = newReview.user_name.trim();
    const comment = newReview.comment.trim();
    const userEmail = newReview.user_email.trim();
    if (
      (!newReview.product_id && !newReview.combo_id) ||
      (newReview.product_id && newReview.combo_id) ||
      !userName ||
      !comment
    ) {
      showAdminAlert(
        'Required information',
        'Select one product or combo and enter the customer name and review.',
      );
      return;
    }
    if (userEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
      showAdminAlert('Invalid email', 'Enter a valid customer email address.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/reviews', {
        ...(newReview.product_id
          ? { product_id: Number(newReview.product_id) }
          : { combo_id: Number(newReview.combo_id) }),
        user_name: userName,
        user_email: userEmail || null,
        rating: newReview.rating,
        comment,
        review_image: newReview.review_image,
      });
      closeAddModal();
      setRefreshKey(value => value + 1);
      showAdminAlert('Review added', 'The review was created successfully.');
    } catch (error: unknown) {
      if (__DEV__) console.warn('[Review] Could not create review:', error);
      showAdminAlert(
        'Create failed',
        getErrorMessage(error, 'Could not create this review.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const productName = (review: ReviewRecord) =>
    review.combo_id
      ? review.combo_name || 'Combo unavailable'
      : review.product_name || 'Product unavailable';
  const selectedCatalogItem = catalogItems.find(
    item =>
      (item.type === 'Product' && String(item.id) === newReview.product_id) ||
      (item.type === 'Combo' && String(item.id) === newReview.combo_id),
  );
  const filters: Array<'All' | ReviewStatus> = [
    'All',
    'Pending',
    'Published',
    'Flagged',
  ];
  const ratingOptions: Array<{ value: number | null; label: string }> = [
    { value: null, label: 'All ratings' },
    ...[5, 4, 3, 2, 1].map(value => ({
      value,
      label: `${value} star${value > 1 ? 's' : ''}`,
    })),
  ];

  return (
    <View className="flex-1 bg-[#F7F8FA]">
      <TopHeader
        pageTitle="Reviews"
        pageSubtitle="Customer feedback and moderation"
        onBackPress={onBackPress}
      />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="px-4 pb-[255px]"
        style={{ paddingTop: insets.top + 72 }}
        scrollEventThrottle={16}
        onScroll={event => {
          const currentScrollY = event.nativeEvent.contentOffset.y;
          if (currentScrollY < 20 || currentScrollY < lastScrollY.current - 8) {
            onScrollVisibilityChange?.(true);
          } else if (currentScrollY > lastScrollY.current + 8) {
            onScrollVisibilityChange?.(false);
          }
          lastScrollY.current = currentScrollY;
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              invalidateApiResponseCache();
              setRefreshKey(value => value + 1);
            }}
            tintColor="#F97316"
            colors={['#F97316']}
          />
        }
      >
        <View className="mb-3 flex-row flex-wrap justify-between">
          {[
            {
              label: 'Total reviews',
              value: toNumber(stats?.total_reviews),
              icon: MessageSquare,
              color: '#F97316',
            },
            {
              label: 'Average rating',
              value: toNumber(stats?.average_rating).toFixed(1),
              icon: Star,
              color: '#F59E0B',
            },
            {
              label: 'Pending',
              value: toNumber(stats?.pending_count),
              icon: AlertCircle,
              color: '#10B981',
            },
            {
              label: 'Published',
              value: reviews.filter(review => review.status === 'Published').length,
              icon: CheckCircle2,
              color: '#2563EB',
            },
          ].map(stat => {
            const StatIcon = stat.icon;
            return (
              <AdminStatCard
                key={stat.label}
                label={stat.label}
                value={
                  loading ? (
                    <View className="mt-1">
                      <AdminSkeletonBlock width={54} height={24} radius={5} />
                    </View>
                  ) : stat.value
                }
                description="Customer feedback"
                icon={StatIcon}
                color={stat.color}
                borderColor={stat.color === '#F59E0B' ? '#FDECC8' : '#FCE6D7'}
                watermarkColor={stat.color === '#F59E0B' ? '#FFF4D8' : '#FCE6D7'}
              />
            );
          })}
        </View>

        <View className="mb-4 rounded-[18px] border border-[#ECE8DF] bg-white p-3">
          <View className="mb-3 h-[46px] flex-row items-center rounded-[14px] bg-[#F5F7F8] px-3">
            <Search size={17} color="#94A3B8" />
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Search reviews, products or users..."
              placeholderTextColor="#94A3B8"
              className="ml-2 flex-1 text-[10px] text-[#17191C]"
            />
          </View>
          <View className="flex-row justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Filter by status: ${
                statusFilter === 'All' ? 'All statuses' : statusFilter
              }`}
              onPress={() => setFilterPicker('status')}
              className="h-[50px] w-[48.5%] flex-row items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-white px-3"
            >
              <View className="flex-1 pr-2">
                <Text className="text-[8px] font-bold uppercase tracking-[0.5px] text-[#94A3B8]">
                  Status
                </Text>
                <Text
                  numberOfLines={1}
                  className="mt-0.5 text-[10px] font-semibold text-[#334155]"
                >
                  {statusFilter === 'All' ? 'All statuses' : statusFilter}
                </Text>
              </View>
              <ChevronDown size={16} color="#64748B" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Filter by rating: ${
                ratingFilter === null
                  ? 'All ratings'
                  : `${ratingFilter} star${ratingFilter > 1 ? 's' : ''}`
              }`}
              onPress={() => setFilterPicker('rating')}
              className="h-[50px] w-[48.5%] flex-row items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-white px-3"
            >
              <View className="flex-1 pr-2">
                <Text className="text-[8px] font-bold uppercase tracking-[0.5px] text-[#94A3B8]">
                  Rating
                </Text>
                <Text
                  numberOfLines={1}
                  className="mt-0.5 text-[10px] font-semibold text-[#334155]"
                >
                  {ratingFilter === null
                    ? 'All ratings'
                    : `${ratingFilter} star${ratingFilter > 1 ? 's' : ''}`}
                </Text>
              </View>
              <ChevronDown size={16} color="#64748B" />
            </Pressable>
          </View>
        </View>

        {loadError && hasLoadedReviews.current ? (
          <View className="mb-3 flex-row items-center justify-between rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5">
            <Text className="mr-3 flex-1 text-[9px] text-[#B91C1C]">
              {loadError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRefreshKey(value => value + 1)}
            >
              <Text className="text-[9px] font-bold text-[#991B1B]">Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <AdminListSkeleton count={6} />
        ) : loadError && !hasLoadedReviews.current ? (
          <View className="items-center rounded-[15px] bg-white px-5 py-8">
            <Text className="mb-4 text-center text-[11px] text-[#B91C1C]">
              {loadError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRefreshKey(value => value + 1)}
              className="rounded-[10px] bg-[#C2410C] px-4 py-2.5"
            >
              <Text className="text-[10px] font-bold text-white">Retry</Text>
            </Pressable>
          </View>
        ) : reviews.length === 0 ? (
          <View className="items-center rounded-[15px] bg-white px-5 py-10">
            <MessageSquare size={30} color="#CBD5E1" />
            <Text className="mt-3 text-[12px] font-black text-[#334155]">
              No reviews found
            </Text>
            <Text className="mt-1 text-center text-[10px] text-[#64748B]">
              Try different filters or search terms.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setStatusFilter('All');
                setRatingFilter(null);
                setSearchInput('');
              }}
              className="mt-4 rounded-[10px] bg-[#FFF7ED] px-4 py-2.5"
            >
              <Text className="text-[10px] font-bold text-[#C2410C]">
                Clear filters
              </Text>
            </Pressable>
          </View>
        ) : (
          reviews.map(review => {
            const reviewStatus = review.status || 'Pending';
            const colors = statusColor[reviewStatus];
            const rating = Math.min(5, Math.max(0, toNumber(review.rating)));
            const imageUri = resolveReviewImage(review.review_image);
            const replyOpen = activeReplyId === review.id;
            const busy = busyReviewId === review.id;
            return (
              <View
                key={review.id}
                className="mb-3 overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white shadow-sm"
              >
                <View className="p-4">
                  <View className="flex-row items-start">
                    <View className="mr-3 h-[42px] w-[42px] items-center justify-center rounded-[12px] bg-[#FFF1D6]">
                      <Text className="text-[15px] font-black text-[#C2410C]">
                        {(review.user_name || '?')
                          .trim()
                          .charAt(0)
                          .toUpperCase()}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text
                        numberOfLines={1}
                        className="text-[12px] font-black text-[#17191C]"
                      >
                        {review.user_name || 'Anonymous reviewer'}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="mt-1 text-[9px] text-[#94A3B8]"
                      >
                        {review.user_email || formatDate(review.created_at)}
                      </Text>
                    </View>
                    <View
                      className="rounded-full px-2.5 py-1"
                      style={{ backgroundColor: colors.background }}
                    >
                      <Text
                        className="text-[8px] font-bold"
                        style={{ color: colors.foreground }}
                      >
                        {reviewStatus}
                      </Text>
                    </View>
                  </View>
                  <View className="mt-3 flex-row items-center">
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        size={14}
                        color={index < rating ? '#F59E0B' : '#E2E8F0'}
                        fill={index < rating ? '#F59E0B' : 'transparent'}
                      />
                    ))}
                    <Text className="ml-2 text-[9px] font-bold text-[#64748B]">
                      {rating}/5 · {formatDate(review.created_at)}
                    </Text>
                  </View>
                  <Text className="mt-3 text-[11px] leading-[18px] text-[#475569]">
                    “{review.comment || 'No comment'}”
                  </Text>
                  <View className="mt-3 flex-row items-center rounded-[10px] bg-[#FFF7ED] px-3 py-2">
                    <Package size={14} color="#C2410C" />
                    <Text
                      numberOfLines={1}
                      className="ml-2 flex-1 text-[9px] font-bold text-[#7C2D12]"
                    >
                      {review.combo_id ? 'Combo: ' : 'Product: '}
                      {productName(review)}
                    </Text>
                  </View>
                  {imageUri ? (
                    <Image
                      source={{ uri: imageUri }}
                      accessibilityLabel="Review attachment"
                      className="mt-3 h-[150px] w-full rounded-[12px] bg-[#F8FAFC]"
                      resizeMode="cover"
                    />
                  ) : null}
                  {review.admin_reply && !replyOpen ? (
                    <View className="mt-3 rounded-[11px] border border-[#FED7AA] bg-[#FFF7ED] p-3">
                      <Text className="text-[8px] font-black uppercase text-[#C2410C]">
                        Official reply
                      </Text>
                      <Text className="mt-1 text-[10px] leading-[15px] text-[#64748B]">
                        {review.admin_reply}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {replyOpen ? (
                  <View className="border-t border-[#F1F5F9] bg-[#FAFAFA] p-3">
                    <TextInput
                      value={replyText}
                      onChangeText={setReplyText}
                      placeholder="Type your official response..."
                      placeholderTextColor="#94A3B8"
                      multiline
                      maxLength={5000}
                      textAlignVertical="top"
                      className="min-h-[90px] rounded-[10px] border border-[#E2E8F0] bg-white p-3 text-[10px] text-[#17191C]"
                    />
                    <View className="mt-2 flex-row justify-end">
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setActiveReplyId(null)}
                        className="mr-2 rounded-[9px] px-3 py-2"
                      >
                        <Text className="text-[9px] font-bold text-[#64748B]">
                          Cancel
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy || !replyText.trim()}
                        onPress={() => sendReply(review)}
                        className="flex-row items-center rounded-[9px] bg-[#C2410C] px-3 py-2 disabled:opacity-50"
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Send size={12} color="#FFFFFF" />
                        )}
                        <Text className="ml-1.5 text-[9px] font-bold text-white">
                          Send reply
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View className="flex-row items-center justify-between border-t border-[#F1F5F9] bg-[#FAFAFA] px-3 py-3">
                    <View className="flex-row items-center">
                      {reviewStatus !== 'Published' ? (
                        <ActionButton
                          label="Approve"
                          icon={<CheckCircle2 size={14} color="#047857" />}
                          onPress={() => updateStatus(review, 'Published')}
                          disabled={busy}
                        />
                      ) : null}
                      {reviewStatus !== 'Flagged' ? (
                        <ActionButton
                          label="Flag"
                          icon={<AlertCircle size={14} color="#B45309" />}
                          onPress={() => updateStatus(review, 'Flagged')}
                          disabled={busy}
                        />
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Reply to review"
                        onPress={() => openReply(review)}
                        className="ml-1 h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#FFF7ED]"
                      >
                        <Reply size={15} color="#C2410C" />
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete review"
                      disabled={busy}
                      onPress={() => deleteReview(review)}
                      className="h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#FEF2F2] disabled:opacity-50"
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#DC2626" />
                      ) : (
                        <Trash2 size={15} color="#DC2626" />
                      )}
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}
      </KeyboardAwareScrollView>

      <Modal
        visible={filterPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterPicker(null)}
      >
        <Pressable
          onPress={() => setFilterPicker(null)}
          className="flex-1 justify-center bg-[#17191C]/60 px-5"
        >
          <Pressable
            onPress={event => event.stopPropagation()}
            className="rounded-[18px] bg-white p-4"
          >
            <Text className="mb-3 text-[15px] font-black text-[#17191C]">
              Filter reviews by {filterPicker === 'status' ? 'status' : 'rating'}
            </Text>
            {filterPicker === 'status'
              ? filters.map(filter => (
                  <Pressable
                    key={filter}
                    accessibilityRole="button"
                    accessibilityState={{ selected: statusFilter === filter }}
                    onPress={() => {
                      setStatusFilter(filter);
                      setFilterPicker(null);
                    }}
                    className="border-b border-[#F1F5F9] py-3"
                  >
                    <Text
                      className={`text-[13px] ${
                        statusFilter === filter
                          ? 'font-bold text-[#C2410C]'
                          : 'font-medium text-[#334155]'
                      }`}
                    >
                      {filter === 'All' ? 'All statuses' : filter}
                    </Text>
                  </Pressable>
                ))
              : ratingOptions.map(option => (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: ratingFilter === option.value,
                    }}
                    onPress={() => {
                      setRatingFilter(option.value);
                      setFilterPicker(null);
                    }}
                    className="border-b border-[#F1F5F9] py-3"
                  >
                    <Text
                      className={`text-[13px] ${
                        ratingFilter === option.value
                          ? 'font-bold text-[#C2410C]'
                          : 'font-medium text-[#334155]'
                      }`}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add manual review"
        onPress={() => setAddVisible(true)}
        style={[modalStyles.addReviewFab, addReviewFabPosition]}
      >
        <Plus size={26} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>

      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={closeAddModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={modalStyles.keyboardAvoiding}
        >
          <View className="flex-1 justify-end bg-black/60">
            <View
              className="rounded-t-[22px] bg-white"
              style={modalStyles.sheet}
            >
              <View className="flex-row items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                <View>
                  <Text className="text-[15px] font-black text-[#17191C]">
                    {productPickerVisible
                      ? 'Select product or combo'
                      : 'Add manual review'}
                  </Text>
                  <Text className="mt-1 text-[9px] text-[#64748B]">
                    {productPickerVisible
                      ? 'Choose what the customer reviewed'
                      : 'Record customer feedback'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close add review"
                  disabled={submitting || uploadingImage}
                  onPress={closeAddModal}
                  className="h-[34px] w-[34px] items-center justify-center rounded-full bg-[#F1F5F9]"
                >
                  <X size={17} color="#64748B" />
                </Pressable>
              </View>

              {productPickerVisible ? (
                <View className="flex-1">
                  <View className="flex-row items-center border-b border-[#F1F5F9] px-4 py-3">
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setProductPickerVisible(false)}
                      className="mr-2 h-[34px] w-[34px] items-center justify-center rounded-full bg-[#F8FAFC]"
                    >
                      <ChevronLeft size={17} color="#475569" />
                    </Pressable>
                    <View className="h-[40px] flex-1 flex-row items-center rounded-[10px] bg-[#F8FAFC] px-3">
                      <Search size={15} color="#94A3B8" />
                      <TextInput
                        value={productSearch}
                        onChangeText={setProductSearch}
                        placeholder="Search products..."
                        placeholderTextColor="#94A3B8"
                        className="ml-2 flex-1 text-[10px] text-[#17191C]"
                      />
                    </View>
                  </View>
                  {catalogLoading ? (
                    <View className="flex-1 px-4 py-3">
                      {[0, 1, 2, 3, 4].map(index => (
                        <View
                          key={index}
                          className="mb-2 flex-row items-center rounded-[10px] border border-[#EDF2F4] p-2"
                        >
                          <AdminSkeletonBlock width={42} height={42} radius={8} />
                          <View className="ml-3 flex-1">
                            <AdminSkeletonBlock width="65%" height={11} />
                            <View className="mt-2">
                              <AdminSkeletonBlock width="42%" height={8} />
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : catalogError ? (
                    <View className="items-center px-5 py-8">
                      <Text className="text-center text-[10px] text-[#B91C1C]">
                        {catalogError}
                      </Text>
                    </View>
                  ) : (
                    <KeyboardAwareScrollView
                      keyboardShouldPersistTaps="handled"
                      contentContainerClassName="px-4 py-2"
                    >
                      {filteredCatalogItems.map(item => (
                        <Pressable
                          key={`${item.type}-${item.id}`}
                          accessibilityRole="button"
                          onPress={() => {
                            setNewReview(current => ({
                              ...current,
                              product_id:
                                item.type === 'Product' ? String(item.id) : '',
                              combo_id:
                                item.type === 'Combo' ? String(item.id) : '',
                            }));
                            setProductPickerVisible(false);
                            setProductSearch('');
                          }}
                          className="flex-row items-center border-b border-[#F1F5F9] py-3"
                        >
                          <View className="mr-3 h-[36px] w-[36px] items-center justify-center rounded-[10px] bg-[#FFF1D6]">
                            {item.type === 'Combo' ? (
                              <Boxes size={17} color="#C2410C" />
                            ) : (
                              <Package size={17} color="#C2410C" />
                            )}
                          </View>
                          <View className="flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-[11px] font-bold text-[#334155]"
                            >
                              {item.name}
                            </Text>
                            <Text className="mt-1 text-[8px] font-semibold text-[#C2410C]">
                              {item.type}
                            </Text>
                            <Text className="mt-0.5 text-[8px] text-[#94A3B8]">
                              {item.product_code ||
                                item.combo_code ||
                                `${item.type} #${item.id}`}
                            </Text>
                          </View>
                          <ChevronRight size={17} color="#94A3B8" />
                        </Pressable>
                      ))}
                      {!filteredCatalogItems.length ? (
                        <Text className="py-8 text-center text-[10px] text-[#64748B]">
                          No products or combos found.
                        </Text>
                      ) : null}
                    </KeyboardAwareScrollView>
                  )}
                </View>
              ) : (
                <>
                  <ScrollView
                    keyboardShouldPersistTaps="always"
                    keyboardDismissMode={
                      Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                    }
                    nestedScrollEnabled
                    style={modalStyles.scroll}
                    contentContainerClassName="px-5 py-4"
                  >
                    <Text className="mb-1.5 text-[10px] font-bold text-[#64748B]">
                      Product or combo *
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setProductPickerVisible(true);
                        setCatalogError(null);
                      }}
                      className="mb-4 h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] px-3"
                    >
                      <Text
                        numberOfLines={1}
                        className={`flex-1 text-[10px] ${
                          newReview.product_id
                            ? 'font-bold text-[#334155]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {selectedCatalogItem
                          ? `${selectedCatalogItem.type}: ${selectedCatalogItem.name}`
                          : 'Select a product or combo'}
                      </Text>
                      <ChevronRight size={16} color="#94A3B8" />
                    </Pressable>
                    <ReviewInput
                      label="Customer name *"
                      value={newReview.user_name}
                      onChangeText={user_name =>
                        setNewReview(current => ({ ...current, user_name }))
                      }
                      placeholder="Customer name"
                      autoCapitalize="words"
                    />
                    <ReviewInput
                      label="Customer email"
                      value={newReview.user_email}
                      onChangeText={user_email =>
                        setNewReview(current => ({ ...current, user_email }))
                      }
                      placeholder="email@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <Text className="mb-2 text-[10px] font-bold text-[#64748B]">
                      Customer rating
                    </Text>
                    <View className="mb-4 flex-row items-center rounded-[11px] border border-[#E2E8F0] px-3 py-3">
                      {[1, 2, 3, 4, 5].map(rating => (
                        <Pressable
                          key={rating}
                          accessibilityRole="button"
                          accessibilityLabel={`${rating} star${
                            rating === 1 ? '' : 's'
                          }`}
                          accessibilityState={{
                            selected: rating === newReview.rating,
                          }}
                          onPress={() =>
                            setNewReview(current => ({ ...current, rating }))
                          }
                          className="mr-2"
                        >
                          <Star
                            size={22}
                            color={
                              rating <= newReview.rating ? '#F59E0B' : '#CBD5E1'
                            }
                            fill={
                              rating <= newReview.rating
                                ? '#F59E0B'
                                : 'transparent'
                            }
                          />
                        </Pressable>
                      ))}
                      <Text className="ml-1 text-[9px] font-bold text-[#64748B]">
                        {newReview.rating} stars
                      </Text>
                    </View>
                    <Text className="mb-1.5 text-[10px] font-bold text-[#64748B]">
                      Review comment *
                    </Text>
                    <TextInput
                      value={newReview.comment}
                      onChangeText={comment =>
                        setNewReview(current => ({ ...current, comment }))
                      }
                      placeholder="Write the customer's feedback..."
                      placeholderTextColor="#94A3B8"
                      multiline
                      maxLength={5000}
                      textAlignVertical="top"
                      className="mb-4 min-h-[110px] rounded-[11px] border border-[#E2E8F0] px-3 py-3 text-[10px] text-[#17191C]"
                    />
                    <Text className="mb-1.5 text-[10px] font-bold text-[#64748B]">
                      Review image (optional)
                    </Text>
                    {newReview.review_image ? (
                      <View className="mb-3">
                        <Image
                          source={{
                            uri: resolveReviewImage(newReview.review_image),
                          }}
                          accessibilityLabel="Review image preview"
                          className="h-[150px] w-full rounded-[12px] bg-[#F8FAFC]"
                          resizeMode="cover"
                        />
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setNewReview(current => ({
                              ...current,
                              review_image: null,
                            }))
                          }
                          className="mt-2 self-start"
                        >
                          <Text className="text-[9px] font-bold text-[#B91C1C]">
                            Remove image
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        disabled={uploadingImage}
                        onPress={uploadReviewImage}
                        className="mb-2 min-h-[90px] items-center justify-center rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC]"
                      >
                        {uploadingImage ? (
                          <ActivityIndicator color="#F97316" />
                        ) : (
                          <>
                            <ImagePlus size={20} color="#C2410C" />
                            <Text className="mt-2 text-[9px] font-bold text-[#64748B]">
                              Choose a photo (up to 5 MB)
                            </Text>
                          </>
                        )}
                      </Pressable>
                    )}
                  </ScrollView>
                  <View
                    className="flex-row justify-end border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 pt-4"
                    style={{ paddingBottom: Math.max(insets.bottom, 12) }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting || uploadingImage}
                      onPress={closeAddModal}
                      className="mr-2 rounded-[10px] px-4 py-3"
                    >
                      <Text className="text-[10px] font-bold text-[#64748B]">
                        Cancel
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting || uploadingImage}
                      onPress={submitReview}
                      className="min-w-[130px] flex-row items-center justify-center rounded-[10px] bg-[#C2410C] px-4 py-3 disabled:opacity-60"
                    >
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text className="text-[10px] font-bold text-white">
                          Create review
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

type ActionButtonProps = {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
};

function ActionButton({ label, icon, onPress, disabled }: ActionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className="mr-1 h-[34px] flex-row items-center rounded-[9px] bg-[#F8FAFC] px-2 disabled:opacity-50"
    >
      {icon}
      <Text className="ml-1 text-[8px] font-bold text-[#475569]">{label}</Text>
    </Pressable>
  );
}

type ReviewInputProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'sentences' | 'words';
};

function ReviewInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
}: ReviewInputProps) {
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-[10px] font-bold text-[#64748B]">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        className="h-[46px] rounded-[11px] border border-[#E2E8F0] bg-white px-3 text-[10px] text-[#17191C]"
      />
    </View>
  );
}
