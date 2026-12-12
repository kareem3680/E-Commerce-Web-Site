import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const USER_ROLES = [
  'admin',
  'accountant',
  'seller',
  'customer',
  'affiliate',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

@Schema()
export class Address {
  @Prop({ type: Types.ObjectId })
  id?: Types.ObjectId;

  @Prop() alias?: string;
  @Prop() phone?: string;
  @Prop() details?: string;
  @Prop() country?: string;
  @Prop() city?: string;
  @Prop() postalCode?: string;
}
export const AddressSchema = SchemaFactory.createForClass(Address);

/**
 * Collection `users`, field for field as the legacy model. Secrets are `select: false`,
 * so only the queries that need them (sign-in, codes) read them.
 */
@Schema({ timestamps: true })
export class User {
  @Prop({
    required: [true, 'user name is required'],
    minlength: [3, 'Too short User name'],
    maxlength: [30, 'Too long User name'],
  })
  name: string;

  @Prop({ lowercase: true })
  slug?: string;

  @Prop({
    required: [true, 'email is required'],
    unique: true,
    lowercase: true,
    trim: true,
  })
  email: string;

  /** bcrypt (legacy, rehashed to scrypt at the next sign-in) or scrypt. */
  @Prop({ select: false })
  password?: string;

  @Prop()
  changedPasswordAt?: Date;

  @Prop({ select: false }) passwordResetCode?: string;
  @Prop({ select: false }) passwordResetCodeExpiresAt?: Date;
  @Prop({ select: false }) passwordResetCodeVerified?: boolean;
  @Prop({ select: false }) passwordResetAttempts?: number;

  /** SHA-256 of the sign-in code (the legacy model stored the code itself). */
  @Prop({ type: String, select: false }) twoFactorCode?: string;
  @Prop({ select: false }) twoFactorExpires?: Date;
  @Prop({ select: false }) twoFactorAttempts?: number;

  @Prop() phone?: string;
  @Prop() profileImage?: string;

  @Prop({ type: String, enum: USER_ROLES, default: 'customer' })
  role: UserRole;

  @Prop({ default: true })
  active: boolean;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Product' }], default: [] })
  wishlist: Types.ObjectId[];

  @Prop({ type: [AddressSchema], default: [] })
  addresses: (Address & { _id: Types.ObjectId })[];

  @Prop({ select: false })
  googleId?: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
