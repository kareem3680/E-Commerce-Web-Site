import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { dropLegacyCartPaymobIndex } from '../../src/migrations/cart-paymob-order-index.js';

describe('migrations', () => {
  let replSet: MongoMemoryReplSet;
  let connection: mongoose.Connection;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await mongoose
      .createConnection(replSet.getUri('migrations'))
      .asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await replSet.stop();
  });

  it('drops the legacy carts.paymobOrderId_1 index once, so carts without a Paymob order coexist', async () => {
    const db = connection.db;
    if (!db) throw new Error('no db');
    expect(await dropLegacyCartPaymobIndex(db)).toBe(false);

    const carts = db.collection('carts');
    await carts.createIndex(
      { paymobOrderId: 1 },
      { unique: true, name: 'paymobOrderId_1' },
    );
    await carts.insertOne({ cartItems: [] });
    await expect(carts.insertOne({ cartItems: [] })).rejects.toThrow(
      /duplicate key/,
    );

    expect(await dropLegacyCartPaymobIndex(db)).toBe(true);
    expect(await dropLegacyCartPaymobIndex(db)).toBe(false);
    await carts.insertOne({ cartItems: [] });
    expect(await carts.countDocuments()).toBe(2);
  });
});
