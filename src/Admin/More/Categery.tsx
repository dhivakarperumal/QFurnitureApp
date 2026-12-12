import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import { useAdminAlert } from '../Navigation/AdminAlert';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, {
  API_BASE_URL,
  invalidateApiResponseCache,
} from '../../api';
import TopHeader from '../Navigation/TopHeader';
import { AdminCatalogSkeleton, AdminStatCard } from '../Navigation/AdminSkeletons';

type Category = {
  id: number | string;
  catId?: string;
  name: string;
  description?: string;
  subcategory?: string[];
  images?: string[];
  status?: string;
};

type CategeryProps = {
  onScrollVisibilityChange?: (visible: boolean) => void;
  onBackPress?: () => void;
};

const CATEGORY_PAGE_SIZE = 10;

const resolveImageUri = (path?: string) => {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
};

export default function Categery({
  onScrollVisibilityChange,
  onBackPress,
}: CategeryProps) {
  const insets = useSafeAreaInsets();
  const showAdminAlert = useAdminAlert();
  const lastScrollY = useRef(0);
  const hasLoadedCategories = useRef(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Active' | 'Inactive'
  >('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilterOpen, setStatusFilterOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    catId: '',
    name: '',
    description: '',
    subcategories: '',
  });
  const [savingCategory, setSavingCategory] = useState(false);

  const loadCategories = useCallback(async (refresh = false) => {
    if (refresh) {
      setRefreshing(true);
      invalidateApiResponseCache();
    } else if (!hasLoadedCategories.current) {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const response = await api.get<Category[]>('/categories');
      if (!Array.isArray(response.data)) {
        throw new Error('The categories response did not contain a category list.');
      }
      setCategories(response.data);
      hasLoadedCategories.current = true;
    } catch (error: unknown) {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Unable to load categories.';
      setLoadError(message);
      if (__DEV__) console.warn('[More] Could not load categories:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    return categories.filter(category => {
      const matchesSearch =
        !query ||
        `${category.name} ${category.catId ?? ''} ${category.description ?? ''}`
          .toLowerCase()
          .includes(query);
      const categoryStatus = category.status || 'Active';
      const matchesStatus =
        statusFilter === 'All' || categoryStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [categories, search, statusFilter]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredCategories.length / CATEGORY_PAGE_SIZE),
  );
  const visiblePage = Math.min(currentPage, pageCount);
  const paginatedCategories = filteredCategories.slice(
    (visiblePage - 1) * CATEGORY_PAGE_SIZE,
    visiblePage * CATEGORY_PAGE_SIZE,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const openCategoryForm = useCallback((category?: Category) => {
    setEditingCategory(category ?? null);
    setCategoryForm({
      catId:
        category?.catId ??
        `CAT${String(
          Math.max(
            0,
            ...categories.map(item =>
              Number(item.catId?.match(/\d+/)?.[0] ?? 0),
            ),
          ) + 1,
        ).padStart(3, '0')}`,
      name: category?.name ?? '',
      description: category?.description ?? '',
      subcategories: category?.subcategory?.join(', ') ?? '',
    });
  }, [categories]);

  const saveCategory = async () => {
    const name = categoryForm.name.trim();
    if (!name) {
      showAdminAlert('Category name required', 'Enter a name for this category.');
      return;
    }

    const payload = {
      catId: categoryForm.catId,
      name,
      description: categoryForm.description.trim(),
      subcategory: categoryForm.subcategories
        .split(',')
        .map(value => value.trim())
        .filter(Boolean),
      images: editingCategory?.images ?? [],
    };

    setSavingCategory(true);
    try {
      if (editingCategory?.catId) {
        await api.put(`/categories/${editingCategory.catId}`, payload);
      } else {
        const response = await api.post<{ id: number | string }>('/categories', payload);
        payload.catId = categoryForm.catId;
        setCategories(current => [
          { ...payload, id: response.data.id },
          ...current,
        ]);
      }

      if (editingCategory?.catId) {
        setCategories(current =>
          current.map(category =>
            category.catId === editingCategory.catId
              ? { ...category, ...payload }
              : category,
          ),
        );
      }
      setEditingCategory(null);
      setCategoryForm({
        catId: '',
        name: '',
        description: '',
        subcategories: '',
      });
      setCurrentPage(1);
    } catch (error: unknown) {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Unable to save this category.';
      showAdminAlert('Save failed', message);
    } finally {
      setSavingCategory(false);
    }
  };

  const deleteCategory = (category: Category) => {
    showAdminAlert(
      'Delete category?',
      `Delete ${category.name}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/categories/${category.catId}`);
              setCategories(current =>
                current.filter(item => item.catId !== category.catId),
              );
            } catch (error: unknown) {
              const message =
                typeof error === 'object' &&
                error !== null &&
                'message' in error &&
                typeof error.message === 'string'
                  ? error.message
                  : 'Unable to delete this category.';
              showAdminAlert('Delete failed', message);
            }
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-[#F7F8FA]">
        <TopHeader
          pageTitle="Categories"
          pageSubtitle={`${categories.length} furniture categories`}
          onBackPress={onBackPress}
        />
        <KeyboardAwareScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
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
              onRefresh={() => loadCategories(true)}
              tintColor="#F97316"
              colors={['#F97316']}
            />
          }
          contentContainerClassName="px-4 pb-[255px]"
          style={{ paddingTop: insets.top + 72 }}>
         
          <View className="mb-3 flex-row flex-wrap justify-between">
            <AdminStatCard
              label="Total Categories"
              value={categories.length}
              description="Furniture categories"
              icon={LayoutGrid}
              color="#F97316"
            />
            <AdminStatCard
              label="Visible Categories"
              value={filteredCategories.length}
              description="After search filter"
              icon={Search}
              color="#2563EB"
              borderColor="#DBEAFE"
              watermarkColor="#E8F1FF"
            />
          </View>

          <View className="mb-4 rounded-[18px] border border-[#ECE8DF] bg-white p-3">
            <View className="mb-3 h-[46px] flex-row items-center rounded-[14px] bg-[#F5F7F8] px-3">
              <Search size={18} color="#94A3B8" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search categories by name or ID"
                placeholderTextColor="#94A3B8"
                className="ml-2 flex-1 text-[12px] text-[#17191C]"
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Filter category status: ${statusFilter}`}
              onPress={() => setStatusFilterOpen(true)}
              className="h-[50px] flex-row items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-white px-3">
              <View>
                <Text className="text-[8px] font-bold uppercase tracking-[0.5px] text-[#94A3B8]">
                  Status
                </Text>
                <Text className="mt-0.5 text-[10px] font-semibold text-[#334155]">
                  {statusFilter === 'All' ? 'All statuses' : statusFilter}
                </Text>
              </View>
              <ChevronDown size={15} color="#64748B" />
            </Pressable>
          </View>

          {loadError && categories.length > 0 ? (
            <View className="mb-3 flex-row items-center justify-between rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5">
              <Text className="mr-3 flex-1 text-[9px] text-[#B91C1C]">
                {loadError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => loadCategories(true)}
              >
                <Text className="text-[9px] font-bold text-[#991B1B]">
                  Retry
                </Text>
              </Pressable>
            </View>
          ) : null}

          {loading ? (
            <AdminCatalogSkeleton count={6} />
          ) : loadError && categories.length === 0 ? (
            <View className="items-center rounded-[16px] bg-white px-5 py-8">
              <Text className="mb-4 text-center text-[13px] text-[#B91C1C]">
                {loadError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => loadCategories()}
                className="rounded-[10px] bg-[#F97316] px-4 py-2.5">
                <Text className="text-[12px] font-bold text-white">Retry</Text>
              </Pressable>
            </View>
          ) : filteredCategories.length === 0 ? (
            <View className="items-center rounded-[16px] bg-white px-5 py-8">
              <Text className="text-[13px] text-[#64748B]">
                {categories.length ? 'No matching categories.' : 'No categories found.'}
              </Text>
            </View>
          ) : (
            <>
              <View className="flex-row flex-wrap justify-between">
              {paginatedCategories.map(category => {
                const imageUri = resolveImageUri(category.images?.[0]);
                return (
                  <View
                    key={category.id}
                    className="mb-3 w-[48.5%] overflow-hidden rounded-[16px] border border-[#ECE8DF] bg-white shadow-sm elevation-[2]">
                    {imageUri ? (
                      <Image
                        source={{ uri: imageUri }}
                        accessibilityLabel={`${category.name} category`}
                        resizeMode="cover"
                        className="h-[112px] w-full bg-[#FFF7ED]"
                      />
                    ) : (
                      <View className="h-[112px] items-center justify-center bg-[#FFF7ED]">
                        <LayoutGrid size={34} color="#F97316" strokeWidth={1.8} />
                      </View>
                    )}
                    <View className="p-3">
                      <View className="mb-1.5 self-start rounded-full bg-[#F1F5F9] px-2 py-1">
                        <Text
                          className={`text-[8px] font-bold ${
                            (category.status || 'Active') === 'Active'
                              ? 'text-[#15803D]'
                              : 'text-[#64748B]'
                          }`}>
                          {category.status || 'Active'}
                        </Text>
                      </View>
                      <Text numberOfLines={2} className="text-[13px] font-black text-[#17191C]">
                        {category.name}
                      </Text>
                      {category.catId ? (
                        <Text className="mt-1 text-[9px] font-bold uppercase tracking-[0.8px] text-[#F97316]">
                          {category.catId}
                        </Text>
                      ) : null}
                      {category.description ? (
                        <Text numberOfLines={2} className="mt-2 text-[10px] leading-4 text-[#64748B]">
                          {category.description}
                        </Text>
                      ) : null}
                      {category.subcategory?.length ? (
                        <Text numberOfLines={2} className="mt-2 text-[9px] text-[#94A3B8]">
                          {category.subcategory.join(' · ')}
                        </Text>
                      ) : null}
                      <View className="mt-3 flex-row justify-end border-t border-[#F1F5F9] pt-2">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${category.name}`}
                          onPress={() => openCategoryForm(category)}
                          className="mr-3 h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#FFF7ED]">
                          <Pencil size={15} color="#C2410C" />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${category.name}`}
                          onPress={() => deleteCategory(category)}
                          className="h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#FEF2F2]">
                          <Trash2 size={15} color="#DC2626" />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
              </View>
              <View className="mb-4 mt-1 flex-row items-center justify-between rounded-[14px] border border-[#ECE8DF] bg-white px-3 py-2.5">
                <Text className="flex-1 text-[9px] font-semibold text-[#64748B]">
                  Showing {(visiblePage - 1) * CATEGORY_PAGE_SIZE + 1}–
                  {Math.min(
                    visiblePage * CATEGORY_PAGE_SIZE,
                    filteredCategories.length,
                  )}{' '}
                  of {filteredCategories.length}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous category page"
                  disabled={visiblePage === 1}
                  onPress={() =>
                    setCurrentPage(page => Math.max(1, page - 1))
                  }
                  className="h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-[#E2E8F0] disabled:opacity-40">
                  <ChevronLeft size={17} color="#475569" />
                </Pressable>
                <Text className="mx-2 text-[9px] font-bold text-[#475569]">
                  {visiblePage}/{pageCount}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next category page"
                  disabled={visiblePage >= pageCount}
                  onPress={() =>
                    setCurrentPage(page => Math.min(pageCount, page + 1))
                  }
                  className="h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-[#E2E8F0] disabled:opacity-40">
                  <ChevronRight size={17} color="#475569" />
                </Pressable>
              </View>
            </>
          )}
        </KeyboardAwareScrollView>

        <Modal
          visible={statusFilterOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setStatusFilterOpen(false)}>
          <Pressable
            onPress={() => setStatusFilterOpen(false)}
            className="flex-1 justify-center bg-[#17191C]/60 px-5">
            <Pressable
              onPress={event => event.stopPropagation()}
              className="rounded-[18px] bg-white p-4">
              <Text className="mb-3 text-[15px] font-black text-[#17191C]">
                Filter categories
              </Text>
              {(['All', 'Active', 'Inactive'] as const).map(option => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: statusFilter === option }}
                  onPress={() => {
                    setStatusFilter(option);
                    setStatusFilterOpen(false);
                  }}
                  className="border-b border-[#F1F5F9] py-3">
                  <Text
                    className={`text-[13px] ${
                      statusFilter === option
                        ? 'font-bold text-[#C2410C]'
                        : 'font-medium text-[#334155]'
                    }`}>
                    {option === 'All' ? 'All statuses' : option}
                  </Text>
                </Pressable>
              ))}
            </Pressable>
          </Pressable>
        </Modal>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add category"
          onPress={() => openCategoryForm()}
          className="absolute h-[58px] w-[58px] items-center justify-center rounded-full bg-[#C2410C]"
          style={{
            right: 20,
            bottom: Math.max(insets.bottom, 12) + 18,
            elevation: 8,
            shadowColor: '#7C2D12',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.25,
            shadowRadius: 6,
          }}>
          <Plus size={27} color="#FFFFFF" strokeWidth={2.8} />
        </Pressable>

        <Modal
          visible={categoryForm.catId !== ''}
          transparent
          animationType="fade"
          onRequestClose={() => setCategoryForm(current => ({ ...current, catId: '' }))}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            className="flex-1 justify-center bg-black/60 px-5"
          >
            <KeyboardAwareScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ flexGrow: 0 }}
              style={{
                alignSelf: 'center',
                width: '100%',
                maxHeight: '90%',
                flexGrow: 0,
                flexShrink: 1,
              }}
              className="rounded-[20px] bg-white p-5"
            >
              <View className="mb-4 flex-row items-center justify-between">
                <Text className="text-[17px] font-black text-[#17191C]">
                  {editingCategory ? 'Edit Category' : 'Add Category'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close category form"
                  onPress={() => {
                    setEditingCategory(null);
                    setCategoryForm({
                      catId: '',
                      name: '',
                      description: '',
                      subcategories: '',
                    });
                  }}
                  className="h-[34px] w-[34px] items-center justify-center rounded-full bg-[#F1F5F9]">
                  <X size={18} color="#64748B" />
                </Pressable>
              </View>
              <TextInput
                value={categoryForm.catId}
                editable={false}
                placeholder="Category ID"
                placeholderTextColor="#94A3B8"
                className="mb-3 h-[46px] rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] text-[#64748B]"
              />
              <TextInput
                value={categoryForm.name}
                onChangeText={name => setCategoryForm(current => ({ ...current, name }))}
                placeholder="Category name"
                placeholderTextColor="#94A3B8"
                className="mb-3 h-[46px] rounded-[11px] border border-[#E2E8F0] px-3 text-[12px] text-[#17191C]"
              />
              <TextInput
                value={categoryForm.description}
                onChangeText={description =>
                  setCategoryForm(current => ({ ...current, description }))
                }
                placeholder="Description (optional)"
                placeholderTextColor="#94A3B8"
                multiline
                className="mb-3 min-h-[76px] rounded-[11px] border border-[#E2E8F0] px-3 py-3 text-[12px] text-[#17191C]"
              />
              <TextInput
                value={categoryForm.subcategories}
                onChangeText={subcategories =>
                  setCategoryForm(current => ({ ...current, subcategories }))
                }
                placeholder="Subcategories, separated by commas"
                placeholderTextColor="#94A3B8"
                multiline
                className="mb-4 min-h-[70px] rounded-[11px] border border-[#E2E8F0] px-3 py-3 text-[12px] text-[#17191C]"
              />
              <Pressable
                accessibilityRole="button"
                onPress={saveCategory}
                disabled={savingCategory}
                className="h-[46px] items-center justify-center rounded-[11px] bg-[#F97316]">
                {savingCategory ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-[12px] font-black text-white">
                    {editingCategory ? 'Save Changes' : 'Create Category'}
                  </Text>
                )}
              </Pressable>
            </KeyboardAwareScrollView>
          </KeyboardAvoidingView>
        </Modal>
    </View>
  );
}
