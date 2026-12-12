import type { mongo } from 'mongoose';

const LEGACY_INDEX = 'paymobOrderId_1';

/**
 * D-18: legacy carts had a plain unique index on `paymobOrderId`, so every cart without
 * a Paymob order shared the `null` key and a second such cart could not be saved. The
 * app now declares a partial unique index (`paymobOrderId_unique_when_set`); this drops
 * the legacy one. Idempotent: does nothing when the index is absent or already partial.
 */
export async function dropLegacyCartPaymobIndex(
  db: mongo.Db,
): Promise<boolean> {
  const collections = await db
    .listCollections({ name: 'carts' }, { nameOnly: true })
    .toArray();
  if (collections.length === 0) return false;

  const carts = db.collection('carts');
  const legacy = (await carts.indexes()).find(
    (index) => index.name === LEGACY_INDEX && !index.partialFilterExpression,
  );
  if (!legacy) return false;
  await carts.dropIndex(LEGACY_INDEX);
  return true;
}
