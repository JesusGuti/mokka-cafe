import type { Product as PrismaProduct } from '@generated/prisma/client';
import { Product } from '../../domain/entities/product.entity';

export class ProductMapper {
  static toDomain(raw: PrismaProduct): Product {
    return Product.reconstitute({
      id: raw.id,
      name: raw.name,
      description: raw.description,
      priceCents: raw.priceCents,
      categoryId: raw.categoryId,
      isAvailable: raw.isAvailable,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      archivedAt: raw.archivedAt,
      availabilityChangedAt: raw.availabilityChangedAt,
      availabilityChangedById: raw.availabilityChangedById,
    });
  }

  static toPersistence(product: Product) {
    return product.toPrimitives();
  }
}
