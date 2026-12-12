import type { Types } from 'mongoose';

/**
 * A plain document as `lean()` returns it for a schema with `timestamps: true`:
 * the schema class's fields as plain data, not a class instance.
 */
export type Lean<T> = {
  [K in keyof T]: T[K];
} & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
