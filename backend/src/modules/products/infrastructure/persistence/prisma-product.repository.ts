import { Injectable } from '@nestjs/common';
import { Prisma } from '@generated/prisma/client';
import { normalizeText } from '@shared/domain/normalize-text';
import { PrismaService } from '@shared/infrastructure/prisma/prisma.service';
import { Product } from '../../domain/entities/product.entity';
import {
  ProductFilters,
  ProductPriceChange,
  ProductRepository,
  ProductStatus,
} from '../../domain/ports/product.repository';
import { ProductMapper } from './product.mapper';
import {
  hasPrismaCode,
  isForeignKeyViolationOn,
  PRISMA_RECORD_NOT_FOUND,
  PRISMA_UNIQUE_VIOLATION,
} from '@shared/infrastructure/prisma/prisma-error';
import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { ProductCategoryNotFoundError } from '../../../product-categories/domain/errors/product-category-not-found.error';

const PRODUCT_CATEGORY_FK = 'products_categoryId_fkey';

const STATUS_WHERE = {
  active: { archivedAt: null, isAvailable: true },
  unavailable: { archivedAt: null, isAvailable: false },
  archived: { archivedAt: { not: null } },
  default: { archivedAt: null },
} satisfies Record<ProductStatus | 'default', Prisma.ProductWhereInput>;

/**
 * Adaptador de salida: implementa el puerto ProductRepository usando Prisma.
 * Es el único lugar del módulo que sabe que la persistencia es Postgres/Prisma.
 */
@Injectable()
export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaService) {}
  async create(product: Product): Promise<void> {
    const data = ProductMapper.toPersistence(product);

    try {
      await this.prisma.product.create({ data });
    } catch (error) {
      if (hasPrismaCode(error, PRISMA_UNIQUE_VIOLATION)) {
        throw new DuplicatedProductNameError();
      }
      if (isForeignKeyViolationOn(error, PRODUCT_CATEGORY_FK)) {
        throw new ProductCategoryNotFoundError(data.categoryId);
      }
      throw error;
    }
  }

  async update(
    product: Product,
    priceChange?: ProductPriceChange,
  ): Promise<void> {
    const {
      id,
      name,
      description,
      priceCents,
      categoryId,
      isAvailable,
      updatedAt,
      archivedAt,
      availabilityChangedAt,
      availabilityChangedById,
    } = ProductMapper.toPersistence(product);

    try {
      // Una sola transacción: si falla el producto no queda historial huérfano (AC-2.21).
      await this.prisma.$transaction([
        this.prisma.product.update({
          where: { id },
          data: {
            name,
            description,
            priceCents,
            categoryId,
            isAvailable,
            updatedAt,
            archivedAt,
            availabilityChangedAt,
            availabilityChangedById,
          },
        }),
        ...(priceChange
          ? [
              this.prisma.productPriceChange.create({
                data: {
                  productId: id,
                  oldPriceCents: priceChange.oldPriceCents,
                  newPriceCents: priceCents,
                  changedById: priceChange.changedById,
                },
              }),
            ]
          : []),
      ]);
    } catch (error) {
      if (hasPrismaCode(error, PRISMA_RECORD_NOT_FOUND))
        throw new ProductNotFoundError(product.id);
      if (hasPrismaCode(error, PRISMA_UNIQUE_VIOLATION))
        throw new DuplicatedProductNameError();
      if (isForeignKeyViolationOn(error, PRODUCT_CATEGORY_FK)) {
        throw new ProductCategoryNotFoundError(categoryId);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Product | null> {
    const raw = await this.prisma.product.findUnique({ where: { id } });
    return raw ? ProductMapper.toDomain(raw) : null;
  }

  async findAll(filters?: ProductFilters): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({
      where: {
        categoryId: filters?.categoryId,
        ...STATUS_WHERE[filters?.status ?? 'default'],
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    // Búsqueda sin mayúsculas ni acentos (AC-2.6): Prisma `insensitive` solo
    // ignora mayúsculas, así que se filtra aquí (el catálogo es pequeño, AC-2.14).
    const search = filters?.search ? normalizeText(filters.search) : null;
    return rows
      .filter((row) => !search || normalizeText(row.name).includes(search))
      .map((row) => ProductMapper.toDomain(row));
  }
}
