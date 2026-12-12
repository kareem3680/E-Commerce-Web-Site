import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Collection `categories`, as the legacy model. */
@Schema({ timestamps: true })
export class Category {
  @Prop({
    required: [true, 'Category name is required'],
    unique: true,
    minlength: [3, 'Too short category name'],
    maxlength: [30, 'Too long category name'],
  })
  name: string;

  @Prop({ lowercase: true })
  slug?: string;

  @Prop()
  image?: string;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
