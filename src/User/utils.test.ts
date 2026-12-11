import {
  getAvailableVariantSelection,
  isCustomerCatalogItem,
  isOutOfStock,
  productImage,
  sortInStockFirst,
} from './utils';
import type { StoreProduct } from './types';

const product = (id: string, stock: number): StoreProduct => ({
  id,
  name: id,
  status: 'Active',
  available_stock: stock,
});

describe('customer catalog stock ordering', () => {
  it('prioritizes available items and preserves order within stock groups', () => {
    const soldOut = product('sold-out', 0);
    const available = product('available', 4);
    const soldOutNext = product('sold-out-next', 0);

    expect(
      sortInStockFirst([soldOut, available, soldOutNext]).map(item => item.id),
    ).toEqual(['available', 'sold-out', 'sold-out-next']);
  });

  it('recognizes explicit out-of-stock status even when a stock field is positive', () => {
    expect(isOutOfStock({ status: 'Out of Stock', available_stock: 3 })).toBe(
      true,
    );
  });

  it('selects an in-stock variant and size when the default variant is sold out', () => {
    const item: StoreProduct = {
      id: 'chair',
      name: 'Chair',
      status: 'Out of Stock',
      total_stock: 0,
      variants: [
        {
          colorName: 'Walnut',
          selectedSizes: ['Small', 'Large'],
          sizesStock: { Small: 0, Large: 0 },
          image: 'https://images.example/walnut.png',
        },
        {
          colorName: 'Oak',
          selectedSizes: ['Small', 'Large'],
          sizesStock: { Small: 0, Large: 4 },
          image: 'https://images.example/oak.png',
        },
      ],
    };

    expect(getAvailableVariantSelection(item)).toMatchObject({
      index: 1,
      size: 'Large',
      stock: 4,
      variant: { colorName: 'Oak' },
    });
    expect(isOutOfStock(item)).toBe(false);
    expect(
      productImage(item, getAvailableVariantSelection(item)?.variant),
    ).toBe('https://images.example/oak.png');
  });

  it('keeps active and out-of-stock items in customer catalogs but excludes inactive items', () => {
    expect(isCustomerCatalogItem({ status: 'Active' })).toBe(true);
    expect(isCustomerCatalogItem({ status: 'Out of Stock' })).toBe(true);
    expect(isCustomerCatalogItem({ status: 'Inactive' })).toBe(false);
  });
});
