import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, type ClientSession, type UpdateQuery } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { User, type Address, type UserRole } from './entities/user.schema.js';

/** A user without secrets: what everything outside this repository sees. */
export type UserRecord = Lean<
  Omit<
    User,
    | 'password'
    | 'passwordResetCode'
    | 'passwordResetCodeExpiresAt'
    | 'passwordResetCodeVerified'
    | 'passwordResetAttempts'
    | 'twoFactorCode'
    | 'twoFactorExpires'
    | 'twoFactorAttempts'
    | 'googleId'
  >
>;

export interface Credentials {
  user: UserRecord;
  passwordHash?: string;
  googleId?: string;
}

export interface TwoFactorState {
  user: UserRecord;
  codeHash?: string;
  expiresAt?: Date;
  attempts: number;
}

export interface ResetState {
  user: UserRecord;
  codeHash?: string;
  expiresAt?: Date;
  verified: boolean;
  attempts: number;
}

export interface NewUser {
  name: string;
  slug?: string;
  email: string;
  passwordHash?: string;
  phone?: string;
  profileImage?: string;
  role?: UserRole;
  active?: boolean;
  googleId?: string;
}

export type NewAddress = Pick<
  Address,
  'alias' | 'phone' | 'details' | 'country' | 'city' | 'postalCode'
>;

export type UserChanges = Partial<
  Pick<
    User,
    'name' | 'slug' | 'email' | 'phone' | 'profileImage' | 'role' | 'active'
  >
>;

const SECRETS =
  '+password +googleId +passwordResetCode +passwordResetCodeExpiresAt +passwordResetCodeVerified +passwordResetAttempts +twoFactorCode +twoFactorExpires +twoFactorAttempts';

type WithSecrets = Lean<User>;

function strip(doc: WithSecrets): UserRecord {
  const {
    password: _password,
    googleId: _googleId,
    passwordResetCode: _resetCode,
    passwordResetCodeExpiresAt: _resetExpires,
    passwordResetCodeVerified: _resetVerified,
    passwordResetAttempts: _resetAttempts,
    twoFactorCode: _code,
    twoFactorExpires: _expires,
    twoFactorAttempts: _attempts,
    ...user
  } = doc;
  return user;
}

@Injectable()
export class UsersRepository {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  async findById(id: string): Promise<UserRecord | null> {
    if (!isObjectId(id)) return null;
    return this.users.findById(id).select('-__v').lean<UserRecord>().exec();
  }

  async findActiveById(id: string): Promise<UserRecord | null> {
    if (!isObjectId(id)) return null;
    return this.users
      .findOne({ _id: id, active: true })
      .select('-__v')
      .lean<UserRecord>()
      .exec();
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.users
      .findOne({ email })
      .select('-__v')
      .lean<UserRecord>()
      .exec();
  }

  async findCredentials(email: string): Promise<Credentials | null> {
    const doc = await this.users
      .findOne({ email })
      .select(SECRETS)
      .lean<WithSecrets>()
      .exec();
    return doc
      ? { user: strip(doc), passwordHash: doc.password, googleId: doc.googleId }
      : null;
  }

  async findCredentialsById(id: string): Promise<Credentials | null> {
    if (!isObjectId(id)) return null;
    const doc = await this.users
      .findById(id)
      .select(SECRETS)
      .lean<WithSecrets>()
      .exec();
    return doc ? { user: strip(doc), passwordHash: doc.password } : null;
  }

  async exists(
    filter: { email?: string; name?: string },
    exceptId?: string,
  ): Promise<boolean> {
    const query: Record<string, unknown> = { ...filter };
    if (exceptId) query._id = { $ne: new Types.ObjectId(exceptId) };
    return (await this.users.exists(query).exec()) !== null;
  }

  async create(data: NewUser): Promise<UserRecord> {
    const { passwordHash, ...rest } = data;
    const created = await this.users.create({
      ...rest,
      password: passwordHash,
    });
    return strip(created.toObject<WithSecrets>());
  }

  async list(
    query: ListQuery,
  ): Promise<{ total: number; items: UserRecord[] }> {
    const [total, items] = await Promise.all([
      this.users.countDocuments(query.filter).exec(),
      this.users
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean<UserRecord[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async update(id: string, changes: UserChanges): Promise<UserRecord | null> {
    if (!isObjectId(id)) return null;
    return this.users
      .findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .select('-__v')
      .lean<UserRecord>()
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    if (!isObjectId(id)) return false;
    return (await this.users.findByIdAndDelete(id).exec()) !== null;
  }

  async setPassword(
    filter: { id: string } | { email: string },
    passwordHash: string,
    changedAt: Date | undefined,
  ): Promise<UserRecord | null> {
    const update: UpdateQuery<User> = {
      $set: {
        password: passwordHash,
        ...(changedAt ? { changedPasswordAt: changedAt } : {}),
      },
    };
    const query = 'id' in filter ? { _id: filter.id } : { email: filter.email };
    return this.users
      .findOneAndUpdate(query, update, { returnDocument: 'after' })
      .select('-__v')
      .lean<UserRecord>()
      .exec();
  }

  async findTwoFactorState(email: string): Promise<TwoFactorState | null> {
    const doc = await this.users
      .findOne({ email })
      .select(SECRETS)
      .lean<WithSecrets>()
      .exec();
    return doc
      ? {
          user: strip(doc),
          codeHash: doc.twoFactorCode,
          expiresAt: doc.twoFactorExpires,
          attempts: doc.twoFactorAttempts ?? 0,
        }
      : null;
  }

  async startTwoFactor(
    id: Types.ObjectId,
    codeHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.users
      .updateOne(
        { _id: id },
        {
          $set: {
            twoFactorCode: codeHash,
            twoFactorExpires: expiresAt,
            twoFactorAttempts: 0,
          },
        },
      )
      .exec();
  }

  /** Spends the code: true only for the request that matched it, before it expired. */
  async consumeTwoFactor(
    id: Types.ObjectId,
    codeHash: string,
    now: Date,
  ): Promise<boolean> {
    const result = await this.users
      .updateOne(
        { _id: id, twoFactorCode: codeHash, twoFactorExpires: { $gt: now } },
        {
          $unset: {
            twoFactorCode: '',
            twoFactorExpires: '',
            twoFactorAttempts: '',
          },
        },
      )
      .exec();
    return result.modifiedCount === 1;
  }

  async recordTwoFactorFailure(
    id: Types.ObjectId,
    maxAttempts: number,
  ): Promise<void> {
    await this.users
      .updateOne({ _id: id }, { $inc: { twoFactorAttempts: 1 } })
      .exec();
    await this.users
      .updateOne(
        { _id: id, twoFactorAttempts: { $gte: maxAttempts } },
        { $unset: { twoFactorCode: '' } },
      )
      .exec();
  }

  async findResetState(
    filter: { email: string } | { codeHash: string; now: Date },
  ): Promise<ResetState | null> {
    const query =
      'email' in filter
        ? { email: filter.email }
        : {
            passwordResetCode: filter.codeHash,
            passwordResetCodeExpiresAt: { $gt: filter.now },
          };
    const doc = await this.users
      .findOne(query)
      .select(SECRETS)
      .lean<WithSecrets>()
      .exec();
    return doc
      ? {
          user: strip(doc),
          codeHash: doc.passwordResetCode,
          expiresAt: doc.passwordResetCodeExpiresAt,
          verified: doc.passwordResetCodeVerified === true,
          attempts: doc.passwordResetAttempts ?? 0,
        }
      : null;
  }

  async startPasswordReset(
    id: Types.ObjectId,
    codeHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.users
      .updateOne(
        { _id: id },
        {
          $set: {
            passwordResetCode: codeHash,
            passwordResetCodeExpiresAt: expiresAt,
            passwordResetCodeVerified: false,
            passwordResetAttempts: 0,
          },
        },
      )
      .exec();
  }

  async markResetVerified(
    id: Types.ObjectId,
    codeHash: string,
  ): Promise<boolean> {
    const result = await this.users
      .updateOne(
        { _id: id, passwordResetCode: codeHash },
        { $set: { passwordResetCodeVerified: true } },
      )
      .exec();
    return result.modifiedCount === 1 || result.matchedCount === 1;
  }

  async recordResetFailure(
    id: Types.ObjectId,
    maxAttempts: number,
  ): Promise<void> {
    await this.users
      .updateOne({ _id: id }, { $inc: { passwordResetAttempts: 1 } })
      .exec();
    await this.users
      .updateOne(
        { _id: id, passwordResetAttempts: { $gte: maxAttempts } },
        { $unset: { passwordResetCode: '', passwordResetCodeVerified: '' } },
      )
      .exec();
  }

  async clearPasswordReset(id: Types.ObjectId): Promise<void> {
    await this.users
      .updateOne(
        { _id: id },
        {
          $unset: {
            passwordResetCode: '',
            passwordResetCodeExpiresAt: '',
            passwordResetCodeVerified: '',
            passwordResetAttempts: '',
          },
        },
      )
      .exec();
  }

  /**
   * Sets the new password and spends the reset in one statement: only a verified,
   * unexpired reset (with the same code, when given) is accepted.
   */
  async completePasswordReset(
    id: Types.ObjectId,
    passwordHash: string,
    now: Date,
    codeHash?: string,
  ): Promise<UserRecord | null> {
    return this.users
      .findOneAndUpdate(
        {
          _id: id,
          passwordResetCodeVerified: true,
          passwordResetCodeExpiresAt: { $gt: now },
          ...(codeHash ? { passwordResetCode: codeHash } : {}),
        },
        {
          $set: { password: passwordHash, changedPasswordAt: now },
          $unset: {
            passwordResetCode: '',
            passwordResetCodeExpiresAt: '',
            passwordResetCodeVerified: '',
            passwordResetAttempts: '',
          },
        },
        { returnDocument: 'after' },
      )
      .select('-__v')
      .lean<UserRecord>()
      .exec();
  }

  async wishlistOf(userId: Types.ObjectId): Promise<Types.ObjectId[]> {
    const doc = await this.users
      .findById(userId)
      .select('wishlist')
      .lean<Pick<UserRecord, 'wishlist'>>()
      .exec();
    return doc?.wishlist ?? [];
  }

  async changeWishlist(
    userId: Types.ObjectId,
    change: { add: Types.ObjectId } | { remove: Types.ObjectId },
  ): Promise<Types.ObjectId[]> {
    const update =
      'add' in change
        ? { $addToSet: { wishlist: change.add } }
        : { $pull: { wishlist: change.remove } };
    const doc = await this.users
      .findByIdAndUpdate(userId, update, { returnDocument: 'after' })
      .select('wishlist')
      .lean<Pick<UserRecord, 'wishlist'>>()
      .exec();
    return doc?.wishlist ?? [];
  }

  async addressesOf(userId: Types.ObjectId): Promise<UserRecord['addresses']> {
    const doc = await this.users
      .findById(userId)
      .select('addresses')
      .lean<Pick<UserRecord, 'addresses'>>()
      .exec();
    return doc?.addresses ?? [];
  }

  async addAddress(
    userId: Types.ObjectId,
    address: NewAddress,
  ): Promise<UserRecord['addresses']> {
    const doc = await this.users
      .findByIdAndUpdate(
        userId,
        { $push: { addresses: address } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('addresses')
      .lean<Pick<UserRecord, 'addresses'>>()
      .exec();
    return doc?.addresses ?? [];
  }

  /** Removes one of the caller's own addresses; null when the caller has no such address. */
  async removeAddress(
    userId: Types.ObjectId,
    addressId: string,
  ): Promise<UserRecord['addresses'] | null> {
    if (!isObjectId(addressId)) return null;
    const doc = await this.users
      .findOneAndUpdate(
        { _id: userId, 'addresses._id': addressId },
        { $pull: { addresses: { _id: addressId } } },
        { returnDocument: 'after' },
      )
      .select('addresses')
      .lean<Pick<UserRecord, 'addresses'>>()
      .exec();
    return doc ? doc.addresses : null;
  }

  async setRole(
    id: Types.ObjectId,
    role: UserRole,
    session?: ClientSession,
  ): Promise<void> {
    await this.users
      .updateOne({ _id: id }, { $set: { role } }, { session })
      .exec();
  }

  async anyWithRole(role: UserRole): Promise<boolean> {
    return (await this.users.exists({ role }).exec()) !== null;
  }
}
