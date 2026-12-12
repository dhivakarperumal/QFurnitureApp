import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import api from '../../api';
import { useAdminAlert } from '../Navigation/AdminAlert';
import TopHeader from '../Navigation/TopHeader';
import {
  Check,
  ChevronDown,
  ImagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';

type Category = {
  id: number | string;
  name: string;
  subcategory?: string[];
  subcategories?: string[];
};

type ProductForm = {
  name: string;
  product_code: string;
  category: string;
  subcategory: string;
  brand: string;
  model_number: string;
  product_type: 'Standard' | 'Variable Product';
  description: string;
  tags: string;
  status: 'Active' | 'Inactive' | 'Draft';
  mrp: string;
  offer_type: 'Percentage' | 'Fixed Amount';
  offer: string;
  total_stock: string;
  warehouse: string;
  rating: string;
  material_type: string;
  wood_type: string;
  colour: string;
  finish_type: string;
  height: string;
  width: string;
  depth: string;
  weight: string;
  seating_capacity: string;
  doors: string;
  drawers: string;
  mattress_size: string;
  warranty_period: string;
  country_of_origin: string;
  package_length: string;
  package_width: string;
  package_height: string;
  delivery_available: boolean;
  delivery_charges: string;
  free_delivery: boolean;
  estimated_delivery_days: string;
  assembly_required: boolean;
  installation_available: boolean;
  return_policy: string;
  video_url: string;
  featured: boolean;
  trending_product: boolean;
  offer_product: boolean;
  customization_enabled: boolean;
};

type PickedImage = {
  uri: string;
  name: string;
  type: string;
};

type ProductVariant = {
  color: string;
  size: string;
  material: string;
  sku: string;
  mrp: string;
  offer_type: 'Percentage' | 'Fixed Amount';
  offer: string;
  stock: string;
  images: PickedImage[];
};

const initialProductVariant = (): ProductVariant => ({
  color: '',
  size: '',
  material: '',
  sku: '',
  mrp: '',
  offer_type: 'Percentage',
  offer: '0',
  stock: '0',
  images: [],
});

const specificationDropdowns = {
  material_type: [
    'Solid Wood',
    'Engineered Wood',
    'Upholstered',
    'Plywood',
    'Metal',
    'Glass',
    'Plastic',
    'Rattan',
    'Other',
  ],
  wood_type: [
    'Teak',
    'Sheesham',
    'Oak',
    'Mango',
    'Pine',
    'Walnut',
    'Birch',
    'Rubberwood',
    'Acacia',
    'Other',
  ],
  finish_type: [
    'Natural Polish',
    'Matte',
    'Glossy',
    'Laminate',
    'Veneer',
    'PU Polish',
    'Melamine',
    'Painted',
    'Other',
  ],
} as const;

const initialForm: ProductForm = {
  name: '',
  product_code: '',
  category: '',
  subcategory: '',
  brand: '',
  model_number: '',
  product_type: 'Standard',
  description: '',
  tags: '',
  status: 'Active',
  mrp: '',
  offer_type: 'Percentage',
  offer: '0',
  total_stock: '0',
  warehouse: '',
  rating: '5',
  material_type: '',
  wood_type: '',
  colour: '',
  finish_type: '',
  height: '',
  width: '',
  depth: '',
  weight: '',
  seating_capacity: '',
  doors: '',
  drawers: '',
  mattress_size: '',
  warranty_period: '',
  country_of_origin: 'India',
  package_length: '',
  package_width: '',
  package_height: '',
  delivery_available: true,
  delivery_charges: '0',
  free_delivery: false,
  estimated_delivery_days: '',
  assembly_required: false,
  installation_available: false,
  return_policy: '',
  video_url: '',
  featured: false,
  trending_product: false,
  offer_product: false,
  customization_enabled: false,
};

const fieldClass =
  'min-h-[46px] rounded-[11px] border border-[#E2E8F0] bg-white px-3 text-[12px] text-[#17191C]';

function Field({
  label,
  value,
  onChangeText,
  placeholder = `Enter ${label.toLowerCase()}`,
  keyboardType,
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
  multiline?: boolean;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        className={`${fieldClass} ${multiline ? 'min-h-[88px] py-3' : ''}`}
      />
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-3 rounded-[16px] border border-[#ECE8E2] bg-white p-4">
      <Text className="mb-3 text-[14px] font-black text-[#17191C]">{title}</Text>
      {children}
    </View>
  );
}

export default function AddProduct({
  onBackPress,
  onProductCreated,
}: {
  onBackPress: () => void;
  onProductCreated: () => void;
}) {
  const insets = useSafeAreaInsets();
  const showAdminAlert = useAdminAlert();
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [categories, setCategories] = useState<Category[]>([]);
  const [images, setImages] = useState<PickedImage[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [mainImageIndex, setMainImageIndex] = useState(0);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [subcategoryPickerOpen, setSubcategoryPickerOpen] = useState(false);
  const [specificationPicker, setSpecificationPicker] = useState<
    keyof typeof specificationDropdowns | null
  >(null);
  const [productOptionPicker, setProductOptionPicker] = useState<
    'product_type' | 'status' | null
  >(null);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [skuError, setSkuError] = useState('');

  const currentCategory = categories.find(item => item.name === form.category);
  const subcategories =
    currentCategory?.subcategory ?? currentCategory?.subcategories ?? [];
  const finalOfferPrice = useMemo(() => {
    const mrp = Number(form.mrp) || 0;
    const offer = Number(form.offer) || 0;
    return Math.max(
      0,
      form.offer_type === 'Percentage'
        ? mrp * (1 - offer / 100)
        : mrp - offer,
    );
  }, [form.mrp, form.offer, form.offer_type]);

  useEffect(() => {
    let active = true;
    const loadFormOptions = async () => {
      setLoadingCategories(true);
      setLoadError(null);
      try {
        const response = await api.get<Category[]>('/categories');
        if (!Array.isArray(response.data)) {
          throw new Error('The categories response was invalid.');
        }
        if (!active) return;
        setCategories(response.data);
        setForm(current => ({
          ...current,
          category: current.category || response.data[0]?.name || '',
        }));

        try {
          const skuResponse = await api.get<{ latestCode?: string }>(
            '/products/latest-code',
          );
          if (!active) return;
          if (typeof skuResponse.data.latestCode === 'string') {
            setForm(current => ({
              ...current,
              product_code: current.product_code || skuResponse.data.latestCode || '',
            }));
          }
        } catch (error: unknown) {
          if (!active) return;
          if (__DEV__) console.warn('[AddProduct] Could not generate SKU:', error);
          showAdminAlert(
            'SKU unavailable',
            'The product form is ready, but a SKU could not be generated. You can enter one manually.',
          );
        }
      } catch (error: unknown) {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error.message : 'Could not load categories.',
        );
        if (__DEV__) console.warn('[AddProduct] Could not load categories:', error);
      } finally {
        if (active) setLoadingCategories(false);
      }
    };
    loadFormOptions();
    return () => {
      active = false;
    };
  }, [showAdminAlert]);

  const updateForm = <K extends keyof ProductForm>(
    key: K,
    value: ProductForm[K],
  ) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const chooseImages = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: Math.min(5, 10 - images.length),
      includeExtra: true,
    });
    if (result.didCancel) return;
    if (result.errorCode) {
      showAdminAlert(
        'Could not open photos',
        result.errorMessage || 'Please try selecting photos again.',
      );
      return;
    }

    const selected = (result.assets ?? [])
      .filter(asset => Boolean(asset.uri))
      .map((asset, index) => ({
        uri: asset.uri!,
        name: asset.fileName || `product-${Date.now()}-${index}.jpg`,
        type: asset.type || 'image/jpeg',
      }));
    if (selected.length !== (result.assets ?? []).length) {
      showAdminAlert('Image unavailable', 'One or more selected photos could not be read.');
    }
    setImages(current => [...current, ...selected].slice(0, 10));
  };

  const uploadImages = async (selectedImages: PickedImage[]) => {
    if (selectedImages.length === 0) return [];
    const uploadedUrls: string[] = [];
    for (let offset = 0; offset < selectedImages.length; offset += 5) {
      const uploadData = new FormData();
      selectedImages.slice(offset, offset + 5).forEach(image => {
        uploadData.append(
          'images',
          { uri: image.uri, name: image.name, type: image.type } as unknown as Blob,
        );
      });
      const response = await api.post<{ images?: string[] }>(
        '/products/upload',
        uploadData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      if (!Array.isArray(response.data.images) || response.data.images.length === 0) {
        throw new Error('Image upload completed without returning image URLs.');
      }
      uploadedUrls.push(...response.data.images);
    }
    return uploadedUrls;
  };

  const chooseVariantImages = async (variantIndex: number) => {
    const remaining = 10 - (variants[variantIndex]?.images.length ?? 0);
    if (remaining <= 0) {
      showAdminAlert('Image limit reached', 'A variant can have up to 10 images.');
      return;
    }

    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: Math.min(5, remaining),
      includeExtra: true,
    });
    if (result.didCancel) return;
    if (result.errorCode) {
      showAdminAlert(
        'Could not open photos',
        result.errorMessage || 'Please try selecting photos again.',
      );
      return;
    }

    const selected = (result.assets ?? [])
      .filter(asset => Boolean(asset.uri))
      .map((asset, index) => ({
        uri: asset.uri!,
        name: asset.fileName || `variant-${Date.now()}-${index}.jpg`,
        type: asset.type || 'image/jpeg',
      }));
    if (selected.length !== (result.assets ?? []).length) {
      showAdminAlert(
        'Image unavailable',
        'One or more selected variant photos could not be read.',
      );
    }
    setVariants(current =>
      current.map((variant, index) =>
        index === variantIndex
          ? { ...variant, images: [...variant.images, ...selected].slice(0, 10) }
          : variant,
      ),
    );
  };

  const updateVariant = <K extends keyof ProductVariant>(
    variantIndex: number,
    key: K,
    value: ProductVariant[K],
  ) => {
    setVariants(current =>
      current.map((variant, index) =>
        index === variantIndex ? { ...variant, [key]: value } : variant,
      ),
    );
  };

  const calculateVariantSellingPrice = (variant: ProductVariant) => {
    const mrp = Number(variant.mrp) || 0;
    const offer = Number(variant.offer) || 0;
    return Math.max(
      0,
      variant.offer_type === 'Percentage'
        ? mrp * (1 - offer / 100)
        : mrp - offer,
    );
  };

  const validateSku = async () => {
    const sku = form.product_code.trim();
    if (!sku) {
      setSkuError('');
      return true;
    }
    try {
      const response = await api.get<
        | Array<{ id: number | string; product_code?: string }>
        | { products?: Array<{ id: number | string; product_code?: string }> }
      >('/products', { params: { search: sku, page: 1, limit: 100 } });
      const products = Array.isArray(response.data)
        ? response.data
        : response.data.products;
      if (!Array.isArray(products)) {
        throw new Error('The product search response was invalid.');
      }
      const duplicate = products.some(
        product => product.product_code?.trim().toLowerCase() === sku.toLowerCase(),
      );
      setSkuError(duplicate ? 'This SKU is already in use.' : '');
      return !duplicate;
    } catch (error: unknown) {
      setSkuError('SKU could not be validated. Try again before saving.');
      if (__DEV__) console.warn('[AddProduct] Could not validate SKU:', error);
      showAdminAlert(
        'Could not validate SKU',
        error instanceof Error ? error.message : 'Please try again before saving.',
      );
      return false;
    }
  };

  const saveProduct = async () => {
    const mrp = Number(form.mrp);
    const offer = Number(form.offer || 0);
    const rating = Number(form.rating);
    if (!form.name.trim() || !form.category || !Number.isFinite(mrp) || mrp <= 0) {
      showAdminAlert(
        'Required details missing',
        'Enter a product name, select a category, and provide a valid MRP.',
      );
      return;
    }
    if (
      !Number.isFinite(offer) ||
      offer < 0 ||
      (form.offer_type === 'Percentage' && offer > 100)
    ) {
      showAdminAlert('Invalid offer', 'Enter a valid offer amount or percentage.');
      return;
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      showAdminAlert('Invalid rating', 'Product rating must be between 1 and 5.');
      return;
    }
    if (Number(form.total_stock) < 0 || !Number.isInteger(Number(form.total_stock))) {
      showAdminAlert('Invalid stock', 'Available stock must be a non-negative whole number.');
      return;
    }
    if (!(await validateSku())) return;

    setSaving(true);
    try {
      setUploading(
        images.length > 0 || variants.some(variant => variant.images.length > 0),
      );
      const savedImages = await uploadImages(images);
      const savedVariants: Array<
        Omit<ProductVariant, 'images'> & {
          images: string[];
          image: string;
          selling_price: string;
        }
      > = [];
      for (const variant of variants) {
        const variantImages = await uploadImages(variant.images);
        savedVariants.push({
          ...variant,
          images: variantImages,
          image: variantImages[0] ?? '',
          selling_price: calculateVariantSellingPrice(variant).toFixed(2),
        });
      }
      const payload = {
        ...form,
        name: form.name.trim(),
        product_code: form.product_code.trim(),
        mrp: String(mrp),
        offer: String(offer),
        offer_price: finalOfferPrice.toFixed(2),
        offer_price_mode: 'auto',
        selling_price: finalOfferPrice.toFixed(2),
        selling_price_mode: 'auto',
        total_stock: String(Number(form.total_stock) || 0),
        rating: rating.toFixed(1),
        product_type: form.product_type,
        material: form.material_type,
        images: savedImages,
        image_roles: savedImages.map(() => 'Product view'),
        main_image_index: mainImageIndex,
        variants: savedVariants,
        customization_enabled: form.customization_enabled,
        customizations: [],
        specifications: {
          materialType: form.material_type,
          woodType: form.wood_type,
          colour: form.colour,
          finishType: form.finish_type,
          height: form.height,
          width: form.width,
          depth: form.depth,
          weight: form.weight,
          seatingCapacity: form.seating_capacity,
          doors: form.doors,
          drawers: form.drawers,
          mattressSize: form.mattress_size,
          warrantyPeriod: form.warranty_period,
          countryOfOrigin: form.country_of_origin,
        },
        shipping: {
          packageLength: form.package_length,
          packageWidth: form.package_width,
          packageHeight: form.package_height,
          deliveryAvailable: form.delivery_available,
          deliveryCharges: form.delivery_charges,
          freeDelivery: form.free_delivery,
          estimatedDeliveryDays: form.estimated_delivery_days,
          assemblyRequired: form.assembly_required,
          installationAvailable: form.installation_available,
          returnPolicy: form.return_policy,
        },
      };
      await api.post('/products', payload);
      showAdminAlert('Product created', 'The product was added to your catalog.');
      onProductCreated();
    } catch (error: unknown) {
      if (__DEV__) console.warn('[AddProduct] Could not save product:', error);
      const message =
        typeof error === 'object' &&
        error !== null &&
        'response' in error &&
        typeof error.response === 'object' &&
        error.response !== null &&
        'data' in error.response &&
        typeof error.response.data === 'object' &&
        error.response.data !== null &&
        'message' in error.response.data &&
        typeof error.response.data.message === 'string'
          ? error.response.data.message
          : error instanceof Error
            ? error.message
            : 'Could not save product. Please try again.';
      showAdminAlert('Product could not be saved', message);
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const categoryOptions = (
    <Modal
      visible={categoryPickerOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setCategoryPickerOpen(false)}>
      <Pressable
        onPress={() => setCategoryPickerOpen(false)}
        className="flex-1 justify-center bg-black/50 px-5">
        <Pressable
          onPress={event => event.stopPropagation()}
          className="max-h-[70%] rounded-[18px] bg-white p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-[15px] font-black text-[#17191C]">
              Select category
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setCategoryPickerOpen(false)}
              className="p-1">
              <X size={19} color="#64748B" />
            </Pressable>
          </View>
          <KeyboardAwareScrollView>
            {categories.map(category => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                onPress={() => {
                  updateForm('category', category.name);
                  updateForm('subcategory', '');
                  setCategoryPickerOpen(false);
                }}
                className="border-b border-[#F1F5F9] py-3">
                <Text className="text-[13px] font-semibold text-[#334155]">
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </KeyboardAwareScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const subcategoryOptions = (
    <Modal
      visible={subcategoryPickerOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setSubcategoryPickerOpen(false)}>
      <Pressable
        onPress={() => setSubcategoryPickerOpen(false)}
        className="flex-1 justify-center bg-black/50 px-5">
        <Pressable
          onPress={event => event.stopPropagation()}
          className="max-h-[70%] rounded-[18px] bg-white p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-[15px] font-black text-[#17191C]">
              Select subcategory
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSubcategoryPickerOpen(false)}
              className="p-1">
              <X size={19} color="#64748B" />
            </Pressable>
          </View>
          <KeyboardAwareScrollView>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !form.subcategory }}
              onPress={() => {
                updateForm('subcategory', '');
                setSubcategoryPickerOpen(false);
              }}
              className="border-b border-[#F1F5F9] py-3">
              <Text
                className={`text-[13px] ${
                  !form.subcategory
                    ? 'font-bold text-[#C2410C]'
                    : 'font-medium text-[#334155]'
                }`}>
                No subcategory
              </Text>
            </Pressable>
            {subcategories.map(subcategory => (
              <Pressable
                key={subcategory}
                accessibilityRole="button"
                accessibilityState={{ selected: form.subcategory === subcategory }}
                onPress={() => {
                  updateForm('subcategory', subcategory);
                  setSubcategoryPickerOpen(false);
                }}
                className="border-b border-[#F1F5F9] py-3">
                <Text
                  className={`text-[13px] ${
                    form.subcategory === subcategory
                      ? 'font-bold text-[#C2410C]'
                      : 'font-medium text-[#334155]'
                  }`}>
                  {subcategory}
                </Text>
              </Pressable>
            ))}
          </KeyboardAwareScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const productOptionValues =
    productOptionPicker === 'product_type'
      ? [
          { label: 'Standard Product', value: 'Standard' },
          { label: 'Variable Product', value: 'Variable Product' },
        ]
      : [
          { label: 'Active', value: 'Active' },
          { label: 'Inactive', value: 'Inactive' },
          { label: 'Draft', value: 'Draft' },
        ];

  const productOptionTitle =
    productOptionPicker === 'product_type' ? 'Product type' : 'Product status';

  const selectedProductOption =
    productOptionPicker === 'product_type' ? form.product_type : form.status;

  const selectProductOption = (value: string) => {
    if (productOptionPicker === 'product_type') {
      if (value === 'Standard' || value === 'Variable Product') {
        updateForm('product_type', value);
      }
    } else if (productOptionPicker === 'status') {
      if (value === 'Active' || value === 'Inactive' || value === 'Draft') {
        updateForm('status', value);
      }
    }
    setProductOptionPicker(null);
  };

  const productOptionModal = (
    <Modal
      visible={productOptionPicker !== null}
      transparent
      animationType="fade"
      onRequestClose={() => setProductOptionPicker(null)}>
      <Pressable
        onPress={() => setProductOptionPicker(null)}
        className="flex-1 justify-center bg-black/50 px-5">
        <Pressable
          onPress={event => event.stopPropagation()}
          className="rounded-[18px] bg-white p-4">
          <Text className="mb-3 text-[15px] font-black text-[#17191C]">
            Select {productOptionTitle.toLowerCase()}
          </Text>
          {productOptionValues.map(option => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedProductOption === option.value }}
              onPress={() => selectProductOption(option.value)}
              className="border-b border-[#F1F5F9] py-3">
              <Text
                className={`text-[13px] ${
                  selectedProductOption === option.value
                    ? 'font-bold text-[#C2410C]'
                    : 'font-medium text-[#334155]'
                }`}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );

  const specificationPickerTitle =
    specificationPicker === 'material_type'
      ? 'Material type'
      : specificationPicker === 'wood_type'
        ? 'Wood type'
        : 'Finish type';
  const specificationValues = specificationPicker
    ? specificationDropdowns[specificationPicker]
    : [];
  const specificationField = (
    key: keyof typeof specificationDropdowns,
    label: string,
  ) => (
    <View className="mb-3">
      <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${form[key] || `Select ${label.toLowerCase()}`}`}
        onPress={() => setSpecificationPicker(key)}
        className="min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
        <Text
          className={`text-[12px] ${
            form[key] ? 'text-[#17191C]' : 'text-[#94A3B8]'
          }`}>
          {form[key] || `Select ${label.toLowerCase()}`}
        </Text>
        <ChevronDown size={17} color="#64748B" />
      </Pressable>
    </View>
  );
  const specificationModal = (
    <Modal
      visible={specificationPicker !== null}
      transparent
      animationType="fade"
      onRequestClose={() => setSpecificationPicker(null)}>
      <Pressable
        onPress={() => setSpecificationPicker(null)}
        className="flex-1 justify-center bg-black/50 px-5">
        <Pressable
          onPress={event => event.stopPropagation()}
          className="max-h-[70%] rounded-[18px] bg-white p-4">
          <Text className="mb-3 text-[15px] font-black text-[#17191C]">
            Select {specificationPickerTitle.toLowerCase()}
          </Text>
          <KeyboardAwareScrollView>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: specificationPicker
                  ? !form[specificationPicker]
                  : false,
              }}
              onPress={() => {
                if (specificationPicker) updateForm(specificationPicker, '');
                setSpecificationPicker(null);
              }}
              className="border-b border-[#F1F5F9] py-3">
              <Text className="text-[13px] font-medium text-[#64748B]">
                Not specified
              </Text>
            </Pressable>
            {specificationValues.map(value => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{
                  selected: specificationPicker
                    ? form[specificationPicker] === value
                    : false,
                }}
                onPress={() => {
                  if (specificationPicker) updateForm(specificationPicker, value);
                  setSpecificationPicker(null);
                }}
                className="border-b border-[#F1F5F9] py-3">
                <Text
                  className={`text-[13px] ${
                    specificationPicker && form[specificationPicker] === value
                      ? 'font-bold text-[#C2410C]'
                      : 'font-medium text-[#334155]'
                  }`}>
                  {value}
                </Text>
              </Pressable>
            ))}
          </KeyboardAwareScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const field = (key: keyof ProductForm, label: string, numeric = false) => (
    <Field
      label={label}
      value={String(form[key])}
      keyboardType={numeric ? 'decimal-pad' : 'default'}
      onChangeText={value => {
        if (key === 'product_code') setSkuError('');
        updateForm(key, value as ProductForm[typeof key]);
      }}
    />
  );

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#F7F8FA]"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopHeader
        pageTitle="Add Product"
        pageSubtitle="Create a furniture catalog listing"
        onBackPress={onBackPress}
      />
      <KeyboardAwareScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="px-4"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 12) + 100,
        }}
        style={{ paddingTop: insets.top + 76 }}>
        {loadError ? (
          <View className="mb-3 rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] p-3">
            <Text className="text-[11px] text-[#B91C1C]">{loadError}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setLoadingCategories(true);
                setLoadError(null);
                api
                  .get<Category[]>('/categories')
                  .then(response => {
                    if (!Array.isArray(response.data)) {
                      throw new Error('The categories response was invalid.');
                    }
                    setCategories(response.data);
                    setForm(current => ({
                      ...current,
                      category: current.category || response.data[0]?.name || '',
                    }));
                  })
                  .catch((error: unknown) => {
                    setLoadError(
                      error instanceof Error
                        ? error.message
                        : 'Could not load categories.',
                    );
                  })
                  .finally(() => setLoadingCategories(false));
              }}
              className="mt-2 self-start">
              <Text className="text-[11px] font-bold text-[#991B1B]">Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <Section title="Basic information">
          {field('name', 'Product name')}
          {field('product_code', 'Product SKU / code')}
          {skuError ? (
            <Text className="mb-3 -mt-2 text-[10px] text-[#B91C1C]">
              {skuError}
            </Text>
          ) : null}
          <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
            Category
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select product category"
            disabled={loadingCategories || categories.length === 0}
            onPress={() => setCategoryPickerOpen(true)}
            className="mb-3 min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
            <Text
              className={
                form.category ? 'text-[12px] text-[#17191C]' : 'text-[12px] text-[#94A3B8]'
              }>
              {loadingCategories
                ? 'Loading categories...'
                : form.category || 'Select a category'}
            </Text>
            {loadingCategories ? (
              <ActivityIndicator size="small" color="#F97316" />
            ) : (
              <ChevronDown size={17} color="#64748B" />
            )}
          </Pressable>
          {subcategories.length ? (
              <View className="mb-3">
              <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
                Subcategory
              </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Select subcategory: ${form.subcategory || 'None'}`}
                  onPress={() => setSubcategoryPickerOpen(true)}
                  className="min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
                  <Text
                    className={`text-[12px] ${
                      form.subcategory ? 'text-[#17191C]' : 'text-[#94A3B8]'
                    }`}>
                    {form.subcategory || 'Select a subcategory (optional)'}
                  </Text>
                  <ChevronDown size={17} color="#64748B" />
                </Pressable>
            </View>
          ) : null}
          {field('brand', 'Brand name')}
          {field('model_number', 'Model number')}
          <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
            Product type
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Product type: ${
              form.product_type === 'Standard'
                ? 'Standard Product'
                : 'Variable Product'
            }`}
            onPress={() => setProductOptionPicker('product_type')}
            className="mb-3 min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
            <Text className="text-[12px] text-[#17191C]">
              {form.product_type === 'Standard'
                ? 'Standard Product'
                : 'Variable Product'}
            </Text>
            <ChevronDown size={17} color="#64748B" />
          </Pressable>
          <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
            Product status
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Product status: ${form.status}`}
            onPress={() => setProductOptionPicker('status')}
            className="mb-3 min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
            <Text className="text-[12px] text-[#17191C]">{form.status}</Text>
            <ChevronDown size={17} color="#64748B" />
          </Pressable>
          {field('rating', 'Product rating (1–5)', true)}
          {field('tags', 'Product tags')}
          <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
            Product description
          </Text>
          <TextInput
            value={form.description}
            onChangeText={value => updateForm('description', value)}
            placeholder="Describe the materials, craftsmanship, and care details..."
            placeholderTextColor="#94A3B8"
            multiline
            textAlignVertical="top"
            className={`${fieldClass} mb-3 min-h-[88px] py-3`}
          />
          {[
            ['Featured', 'featured'],
            ['Trending', 'trending_product'],
            ['Offer product', 'offer_product'],
          ].map(([label, key]) => (
            <View
              key={key}
              className="mb-2 flex-row items-center justify-between rounded-[11px] bg-[#F8FAFC] px-3 py-2">
              <Text className="text-[11px] font-semibold text-[#334155]">
                {label}
              </Text>
              <Switch
                value={form[key as 'featured' | 'trending_product' | 'offer_product']}
                onValueChange={value =>
                  updateForm(
                    key as 'featured' | 'trending_product' | 'offer_product',
                    value,
                  )
                }
                trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                thumbColor={form[key as 'featured' | 'trending_product' | 'offer_product'] ? '#C2410C' : '#F8FAFC'}
              />
            </View>
          ))}
        </Section>

        <Section title="Pricing">
          {field('mrp', 'MRP', true)}
          <Text className="mb-2 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
            Offer type
          </Text>
          <View className="mb-3 flex-row">
            {(['Percentage', 'Fixed Amount'] as const).map(type => (
              <Pressable
                key={type}
                onPress={() => updateForm('offer_type', type)}
                className={`mr-2 rounded-full border px-3 py-2 ${
                  form.offer_type === type
                    ? 'border-[#C2410C] bg-[#FFF7ED]'
                    : 'border-[#E2E8F0] bg-white'
                }`}>
                <Text className="text-[10px] font-bold text-[#9A3412]">{type}</Text>
              </Pressable>
            ))}
          </View>
          {field(
            'offer',
            form.offer_type === 'Percentage' ? 'Offer percentage' : 'Offer amount',
            true,
          )}
          <View className="rounded-[12px] bg-[#FFF7ED] p-3">
            <Text className="text-[10px] font-semibold text-[#9A3412]">
              Calculated selling price
            </Text>
            <Text className="mt-1 text-[18px] font-black text-[#17191C]">
              ₹{finalOfferPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </Text>
          </View>
        </Section>

        <Section title="Furniture specifications">
          {specificationField('material_type', 'Material type')}
          {specificationField('wood_type', 'Wood type')}
          {field('colour', 'Furniture colour')}
          {specificationField('finish_type', 'Finish type')}
          <View className="flex-row">
            <View className="mr-2 flex-1">{field('height', 'Height (cm)', true)}</View>
            <View className="flex-1">{field('width', 'Width (cm)', true)}</View>
          </View>
          <View className="flex-row">
            <View className="mr-2 flex-1">{field('depth', 'Depth (cm)', true)}</View>
            <View className="flex-1">{field('weight', 'Weight (kg)', true)}</View>
          </View>
          {field('seating_capacity', 'Seating capacity', true)}
          {field('doors', 'Number of doors', true)}
          {field('drawers', 'Number of drawers', true)}
          {field('mattress_size', 'Mattress size')}
          {field('warranty_period', 'Warranty period')}
          {field('country_of_origin', 'Country of origin')}
        </Section>

        <Section title="Product variants">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="flex-1 pr-2 text-[10px] text-[#64748B]">
              Offer different colours, sizes, and materials.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setVariants(current => [...current, initialProductVariant()])
              }
              className="flex-row items-center rounded-[10px] bg-[#EA580C] px-3 py-2">
              <Plus size={14} color="#FFFFFF" />
              <Text className="ml-1 text-[10px] font-bold text-white">
                Add variant
              </Text>
            </Pressable>
          </View>
          {variants.length === 0 ? (
            <View className="rounded-[12px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6">
              <Text className="text-center text-[11px] font-semibold text-[#475569]">
                No variants added
              </Text>
              <Text className="mt-1 text-center text-[10px] text-[#94A3B8]">
                Create colour or size options customers can choose.
              </Text>
            </View>
          ) : (
            variants.map((variant, index) => (
              <View
                key={`variant-${index}`}
                className="mb-3 rounded-[12px] border border-[#E2E8F0] bg-white p-3">
                <View className="mb-3 flex-row items-center justify-between">
                  <Text className="text-[12px] font-bold text-[#334155]">
                    Variant {index + 1}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove variant ${index + 1}`}
                    onPress={() =>
                      setVariants(current =>
                        current.filter((_, variantIndex) => variantIndex !== index),
                      )
                    }
                    className="flex-row items-center px-1 py-1">
                    <Trash2 size={13} color="#E11D48" />
                    <Text className="ml-1 text-[10px] font-semibold text-[#E11D48]">
                      Remove
                    </Text>
                  </Pressable>
                </View>
                <View className="flex-row">
                  <View className="mr-2 flex-1">
                    <Field
                      label="Colour"
                      value={variant.color}
                      placeholder="Walnut brown"
                      onChangeText={value => updateVariant(index, 'color', value)}
                    />
                  </View>
                  <View className="flex-1">
                    <Field
                      label="Size"
                      value={variant.size}
                      placeholder="King / 3-seater"
                      onChangeText={value => updateVariant(index, 'size', value)}
                    />
                  </View>
                </View>
                <View className="flex-row">
                  <View className="mr-2 flex-1">
                    <Field
                      label="Material"
                      value={variant.material}
                      placeholder="Teak wood"
                      onChangeText={value => updateVariant(index, 'material', value)}
                    />
                  </View>
                  <View className="flex-1">
                    <Field
                      label="Variant SKU"
                      value={variant.sku}
                      placeholder="Optional variant code"
                      onChangeText={value => updateVariant(index, 'sku', value)}
                    />
                  </View>
                </View>
                <View className="flex-row">
                  <View className="mr-2 flex-1">
                    <Field
                      label="MRP"
                      value={variant.mrp}
                      keyboardType="decimal-pad"
                      placeholder="Enter MRP"
                      onChangeText={value => updateVariant(index, 'mrp', value)}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
                      Offer type
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        updateVariant(
                          index,
                          'offer_type',
                          variant.offer_type === 'Percentage'
                            ? 'Fixed Amount'
                            : 'Percentage',
                        )
                      }
                      className="mb-3 min-h-[46px] flex-row items-center justify-between rounded-[11px] border border-[#E2E8F0] bg-white px-3">
                      <Text className="text-[11px] text-[#334155]">
                        {variant.offer_type}
                      </Text>
                      <ChevronDown size={15} color="#64748B" />
                    </Pressable>
                  </View>
                </View>
                <View className="flex-row">
                  <View className="mr-2 flex-1">
                    <Field
                      label="Offer"
                      value={variant.offer}
                      keyboardType="decimal-pad"
                      placeholder="Enter offer"
                      onChangeText={value => updateVariant(index, 'offer', value)}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.5px] text-[#64748B]">
                      Selling price
                    </Text>
                    <View className="mb-3 min-h-[46px] justify-center rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] px-3">
                      <Text className="text-[12px] font-semibold text-[#334155]">
                        ₹
                        {calculateVariantSellingPrice(variant).toLocaleString(
                          'en-IN',
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                        )}
                      </Text>
                    </View>
                  </View>
                </View>
                <Field
                  label="Stock quantity"
                  value={variant.stock}
                  keyboardType="numeric"
                  placeholder="0"
                  onChangeText={value => updateVariant(index, 'stock', value)}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={variant.images.length >= 10}
                  onPress={() => chooseVariantImages(index)}
                  className="self-start flex-row items-center rounded-[10px] border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2 disabled:opacity-50">
                  <ImagePlus size={14} color="#C2410C" />
                  <Text className="ml-1.5 text-[10px] font-semibold text-[#C2410C]">
                    {variant.images.length >= 10
                      ? 'Maximum 10 images'
                      : 'Upload variant images'}
                  </Text>
                </Pressable>
                {variant.images.length ? (
                  <View className="mt-3 flex-row flex-wrap">
                    {variant.images.map((image, imageIndex) => (
                      <View
                        key={`${image.uri}-${imageIndex}`}
                        className="mb-2 mr-2">
                        <Image
                          source={{ uri: image.uri }}
                          className="h-[62px] w-[62px] rounded-[9px] bg-[#F1F5F9]"
                          resizeMode="cover"
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove variant ${index + 1} image ${imageIndex + 1}`}
                          onPress={() =>
                            updateVariant(
                              index,
                              'images',
                              variant.images.filter(
                                (_, currentIndex) => currentIndex !== imageIndex,
                              ),
                            )
                          }
                          className="absolute -right-1 -top-1 rounded-full bg-white p-1">
                          <X size={12} color="#64748B" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))
          )}
        </Section>

        <Section title="Inventory management">
          {field('total_stock', 'Available stock quantity', true)}
          {field('warehouse', 'Warehouse / store location')}
          <Text className="text-[10px] text-[#64748B]">
            {Number(form.total_stock) <= 0
              ? 'Current inventory status: Out of stock'
              : Number(form.total_stock) <= 5
                ? 'Current inventory status: Low stock'
                : 'Current inventory status: In stock'}
          </Text>
        </Section>

        <Section title="Delivery and shipping">
          {field('package_length', 'Package length (cm)', true)}
          {field('package_width', 'Package width (cm)', true)}
          {field('package_height', 'Package height (cm)', true)}
          {field('delivery_charges', 'Delivery charges', true)}
          {field('estimated_delivery_days', 'Estimated delivery days', true)}
          {[
            ['Delivery available', 'delivery_available'],
            ['Free delivery', 'free_delivery'],
            ['Assembly required', 'assembly_required'],
            ['Installation available', 'installation_available'],
          ].map(([label, key]) => (
            <View
              key={key}
              className="mb-2 flex-row items-center justify-between rounded-[11px] bg-[#F8FAFC] px-3 py-2">
              <Text className="text-[11px] font-semibold text-[#334155]">{label}</Text>
              <Switch
                value={form[key as 'delivery_available' | 'free_delivery' | 'assembly_required' | 'installation_available']}
                onValueChange={value =>
                  updateForm(
                    key as 'delivery_available' | 'free_delivery' | 'assembly_required' | 'installation_available',
                    value,
                  )
                }
                trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                thumbColor={form[key as 'delivery_available' | 'free_delivery' | 'assembly_required' | 'installation_available'] ? '#C2410C' : '#F8FAFC'}
              />
            </View>
          ))}
          {field('return_policy', 'Return policy')}
        </Section>

        <Section title="Product images and gallery">
          <Pressable
            accessibilityRole="button"
            disabled={uploading || images.length >= 10}
            onPress={chooseImages}
            className="mb-3 min-h-[98px] items-center justify-center rounded-[12px] border border-dashed border-[#FDBA74] bg-[#FFF7ED] p-4">
            {uploading ? (
              <ActivityIndicator color="#C2410C" />
            ) : (
              <ImagePlus size={24} color="#C2410C" />
            )}
            <Text className="mt-2 text-[11px] font-bold text-[#9A3412]">
              {uploading
                ? 'Uploading images...'
                : images.length >= 10
                  ? 'Maximum 10 photos selected'
                  : 'Choose up to 10 JPG, PNG, or WEBP photos'}
            </Text>
          </Pressable>
          {images.map((image, index) => (
            <View
              key={`${image.uri}-${index}`}
              className="mb-2 flex-row items-center rounded-[12px] border border-[#E2E8F0] bg-white p-2">
              <Image
                source={{ uri: image.uri }}
                className="h-[58px] w-[58px] rounded-[9px] bg-[#F1F5F9]"
                resizeMode="cover"
              />
              <View className="ml-3 flex-1">
                <Text className="text-[10px] font-bold text-[#334155]">
                  {index === mainImageIndex ? 'Main image' : `Image ${index + 1}`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setMainImageIndex(index)}
                  className="mt-1 self-start">
                  <Text className="text-[9px] font-semibold text-[#C2410C]">
                    {index === mainImageIndex ? 'Selected as main' : 'Set as main'}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove image ${index + 1}`}
                onPress={() => {
                  setImages(current => current.filter((_, currentIndex) => currentIndex !== index));
                  setMainImageIndex(current =>
                    current === index ? 0 : current > index ? current - 1 : current,
                  );
                }}
                className="p-2">
                <Trash2 size={16} color="#DC2626" />
              </Pressable>
            </View>
          ))}
          {field('video_url', 'Product video URL')}
        </Section>

        <Section title="Customization options">
          <View className="flex-row items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3">
            <View className="mr-3 flex-1">
              <Text className="text-[11px] font-semibold text-[#334155]">
                Enable product customization
              </Text>
              <Text className="mt-1 text-[9px] leading-4 text-[#64748B]">
                Customization is available on the product details page when enabled.
              </Text>
            </View>
            <Switch
              value={form.customization_enabled}
              onValueChange={value =>
                updateForm('customization_enabled', value)
              }
              trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
              thumbColor={form.customization_enabled ? '#C2410C' : '#F8FAFC'}
            />
          </View>
        </Section>

      </KeyboardAwareScrollView>
      <View
        className="shrink-0 border-t border-[#E2E8F0] bg-white px-4 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
        <Pressable
          accessibilityRole="button"
          disabled={saving || loadingCategories || categories.length === 0}
          onPress={saveProduct}
          className="h-[50px] flex-row items-center justify-center rounded-[12px] bg-[#C2410C] disabled:opacity-60">
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Check size={18} color="#FFFFFF" />
              <Text className="ml-2 text-[13px] font-black text-white">
                Create Product
              </Text>
            </>
          )}
        </Pressable>
      </View>
      {categoryOptions}
      {subcategoryOptions}
      {productOptionModal}
      {specificationModal}
    </KeyboardAvoidingView>
  );
}
