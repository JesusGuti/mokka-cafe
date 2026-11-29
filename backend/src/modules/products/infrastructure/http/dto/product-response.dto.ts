import { Product } from '../../../domain/entities/product.entity';

export class ProductResponseDto {
  id!: string;
  name!: string;
  description!: string | null;
  priceCents!: number;
  categoryId!: string;
  isAvailable!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
  archivedAt!: Date | null;
  availabilityChangedAt!: Date | null;
  availabilityChangedById!: string | null;

  static fromDomain(product: Product): ProductResponseDto {
    const dto = new ProductResponseDto();
    dto.id = product.id;
    dto.name = product.name;
    dto.description = product.description;
    dto.priceCents = product.priceCents;
    dto.categoryId = product.categoryId;
    dto.isAvailable = product.isAvailable;
    dto.createdAt = product.createdAt;
    dto.updatedAt = product.updatedAt;
    dto.archivedAt = product.archivedAt;
    dto.availabilityChangedAt = product.availabilityChangedAt;
    dto.availabilityChangedById = product.availabilityChangedById;
    return dto;
  }
}
