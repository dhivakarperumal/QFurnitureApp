import { API_BASE_URL } from '../api';
import type { StoreCategory, StoreProduct } from './types';

const apiOrigin = API_BASE_URL.replace(/\/api\/?$/, '');

export function mediaUrl(path?: string | null) {
  if (!path?.trim()) return undefined;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return `${apiOrigin}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function parseImages(images?: string[] | string | null): string[] {
  if (Array.isArray(images)) return images.filter(Boolean);
  if (!images) return [];
  try {
    const parsed: unknown = JSON.parse(images);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (image): image is string => typeof image === 'string',
      );
    }
  } catch {
    return [images];
  }
  return [images];
}

export function productImage(product: StoreProduct, variant?: StoreVariant) {
  const variantImage = [
    ...parseImages(variant?.images),
    ...parseImages(variant?.image),
  ][0];
  if (variantImage) return mediaUrl(variantImage);

  const images = parseImages(product.images);
  const preferredIndex = Number(product.main_image_index);
  const path =
    (Number.isInteger(preferredIndex) && preferredIndex >= 0
      ? images[preferredIndex]
      : undefined) ??
    images[0] ??
    product.image ??
    product.variants?.find(productVariant => productVariant.image)?.image;
  return mediaUrl(path);
}

export function categoryImage(category: StoreCategory) {
  return mediaUrl(parseImages(category.images ?? category.image)[0]);
}

export function productCategory(product: StoreProduct) {
  return typeof product.category === 'string'
    ? product.category
    : product.category?.name ?? product.category_name ?? '';
}

export function productPrice(product: StoreProduct) {
  const price = Number(
    product.offer_price ?? product.selling_price ?? product.mrp,
  );
  return Number.isFinite(price) ? price : 0;
}

export function productDiscountPercent(product: StoreProduct) {
  const mrp = Number(product.mrp) || 0;
  const price = productPrice(product);
  return mrp > price ? ((mrp - price) / mrp) * 100 : 0;
}

export type StoreVariant = NonNullable<StoreProduct['variants']>[number];

export type AvailableVariantSelection = {
  index: number;
  variant: StoreVariant;
  size: string;
  stock: number;
};

type StockAwareProduct = Pick<
  StoreProduct,
  'available_stock' | 'total_stock' | 'stock' | 'variants'
>;

function stockQuantity(value: number | string | null | undefined) {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? Math.max(0, quantity) : 0;
}

export function getVariantSizes(variant: StoreVariant) {
  const selectedSizes = variant.selectedSizes ?? [];
  const stockSizes = Object.keys(variant.sizesStock ?? {});
  const sizes = [...selectedSizes, ...stockSizes];
  if (sizes.length) return [...new Set(sizes)];
  if (variant.size) return [variant.size];
  return [];
}

export function getVariantStock(
  variant: StoreVariant,
  size: string,
  fallbackStock = 0,
) {
  if (
    size &&
    variant.sizesStock &&
    Object.prototype.hasOwnProperty.call(variant.sizesStock, size)
  ) {
    return stockQuantity(variant.sizesStock[size]);
  }
  return stockQuantity(variant.stock ?? variant.total_stock ?? fallbackStock);
}

export function getAvailableVariantSelection(
  product: StockAwareProduct,
  preferredVariantIndex?: number,
): AvailableVariantSelection | null {
  const variants = product.variants ?? [];
  const productStock = stockQuantity(
    product.available_stock ?? product.total_stock ?? product.stock,
  );

  for (let index = 0; index < variants.length; index += 1) {
    if (
      preferredVariantIndex !== undefined &&
      index !== preferredVariantIndex
    ) {
      continue;
    }

    const variant = variants[index];
    const sizes = getVariantSizes(variant);
    const sizeMapEntries = Object.entries(variant.sizesStock ?? {});
    const availableSizeEntry =
      sizeMapEntries.find(
        ([size, quantity]) =>
          sizes.includes(size) && stockQuantity(quantity) > 0,
      ) ?? sizeMapEntries.find(([, quantity]) => stockQuantity(quantity) > 0);
    const availableSize = availableSizeEntry?.[0];

    if (availableSize) {
      return {
        index,
        variant,
        size: availableSize,
        stock: getVariantStock(variant, availableSize),
      };
    }

    if (sizeMapEntries.length) continue;

    const stock = stockQuantity(
      variant.stock ?? variant.total_stock ?? productStock,
    );
    if (stock > 0) {
      return {
        index,
        variant,
        size: variant.size ?? variant.selectedSizes?.[0] ?? 'Free Size',
        stock,
      };
    }
  }

  return null;
}

export function isOutOfStock(
  product: Pick<
    StoreProduct,
    'available_stock' | 'total_stock' | 'stock' | 'status' | 'variants'
  >,
) {
  if (product.variants?.length) {
    return getAvailableVariantSelection(product) === null;
  }

  const status = product.status?.trim().toLowerCase();
  if (status === 'out of stock' || status === 'out-of-stock') return true;

  return (
    stockQuantity(
      product.available_stock ?? product.total_stock ?? product.stock,
    ) <= 0
  );
}

export function isCustomerCatalogItem(product: Pick<StoreProduct, 'status'>) {
  const status = product.status?.trim().toLowerCase();
  return (
    status === 'active' ||
    status === 'low stock' ||
    status === 'out of stock' ||
    status === 'out-of-stock'
  );
}

export function sortInStockFirst<T extends StoreProduct>(
  products: readonly T[],
) {
  return [...products].sort(
    (first, second) =>
      Number(isOutOfStock(first)) - Number(isOutOfStock(second)),
  );
}

export function formatPrice(value: number) {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}
