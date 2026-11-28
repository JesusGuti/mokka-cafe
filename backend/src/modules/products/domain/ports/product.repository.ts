import { Product } from '../entities/product.entity';

export const PRODUCT_STATUSES = ['active', 'unavailable', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export interface ProductFilters {
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
}

export interface ProductPriceChange {
  oldPriceCents: number;
  changedById: string;
}

/**
 * Puerto (contrato) que define cómo la capa de aplicación accede a la
 * persistencia de productos, sin saber que por debajo hay Prisma/Postgres.
 * La implementación concreta vive en infrastructure/persistence.
 */
export abstract class ProductRepository {
  /** @throws DuplicatedProductNameError si el nombre ya existe  **/
  abstract create(product: Product): Promise<void>;

  /**
   * @throws DuplicatedProductNameError si el nombre ya existe
   * @throws ProductNotFoundError si el producto ya no existe
   **/
  abstract update(
    product: Product,
    priceChange?: ProductPriceChange,
  ): Promise<void>;

  abstract findAll(filters?: ProductFilters): Promise<Product[]>;

  abstract findById(id: string): Promise<Product | null>;
}
