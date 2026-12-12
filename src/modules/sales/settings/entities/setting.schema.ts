import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

/** Collection `settings`: free-form key/value pairs (orders read `taxes` and `shipping`). */
@Schema({ timestamps: true })
export class Setting {
  @Prop({ required: true, unique: true })
  key: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  value: unknown;
}

export const SettingSchema = SchemaFactory.createForClass(Setting);
