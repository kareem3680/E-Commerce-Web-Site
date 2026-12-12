import type { Types } from 'mongoose';

/** A plain document as `lean()` returns it for a schema with `timestamps: true`. */
export type Lean<T> = T & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
