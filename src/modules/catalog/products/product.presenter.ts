import type { ProductRecord, ProductView } from './products.repository.js';

export type ProductResponse = ProductView & { id: string };

/** The legacy `toJSON({ virtuals: true })` shape: an `id` copy of `_id`, review titles only. */
export function presentProduct(
  product: ProductView | ProductRecord,
): ProductResponse {
  const id = String(product._id);
  if (!('reviews' in product) || product.reviews === undefined) {
    return { ...product, id };
  }
  const { reviews, ...rest } = product;
  return { ...rest, id, reviews: reviews.map(({ title }) => ({ title })) };
}
