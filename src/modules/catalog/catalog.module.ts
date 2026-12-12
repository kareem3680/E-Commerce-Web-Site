import { Module } from '@nestjs/common';
import { CategoriesModule } from './categories/categories.module.js';
import { ProductsModule } from './products/products.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';

@Module({
  imports: [CategoriesModule, ProductsModule, ReviewsModule],
  exports: [ProductsModule],
})
export class CatalogModule {}
