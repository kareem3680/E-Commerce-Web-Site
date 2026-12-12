import mongoose from 'mongoose';
import { dropLegacyCartPaymobIndex } from './cart-paymob-order-index.js';

/**
 * Runs the idempotent data migrations against `MONGODB_URI`:
 * `node --env-file=.env dist/migrations/run.js` (or `npm run migrate`).
 */
async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  const connection = await mongoose
    .createConnection(uri, { serverSelectionTimeoutMS: 10_000 })
    .asPromise();
  try {
    const db = connection.db;
    if (!db) throw new Error('No database selected in MONGODB_URI');
    const dropped = await dropLegacyCartPaymobIndex(db);
    console.log(
      `carts.paymobOrderId_1: ${dropped ? 'dropped' : 'nothing to do'}`,
    );
  } finally {
    await connection.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Migration failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
