import { normalizeText } from '@shared/domain/normalize-text';
import { isNameTaken } from '@shared/domain/ports/fake-repository.helpers';
import { Product } from '../entities/product.entity';
import {
  ProductFilters,
  ProductPriceChange,
  ProductRepository,
  ProductStatus,
} from './product.repository';
import { DuplicatedProductNameError } from '../errors/duplicated-product-name.error';
import { ProductNotFoundError } from '../errors/product-not-found.error';

/** Copia para que mutar una entidad no cambie lo "persistido" sin pasar por update(). */
const clone = (product: Product) =>
  Product.reconstitute(product.toPrimitives());

const matchesStatus = (product: Product, status?: ProductStatus) => {
  switch (status) {
    case 'archived':
      return product.isArchived;
    case 'active':
      return !product.isArchived && product.isAvailable;
    case 'unavailable':
      return !product.isArchived && !product.isAvailable;
    default:
      return !product.isArchived;
  }
};

export class InMemoryProductRepository implements ProductRepository {
  private readonly products = new Map<string, Product>();

  readonly priceChanges: Array<{
    productId: string;
    oldPriceCents: number;
    newPriceCents: number;
    changedById: string;
  }> = [];

  /** Igual que el índice único parcial: los archivados no bloquean el nombre. */
  private readonly isNameDuplicated = (product: Product) =>
    !product.isArchived &&
    isNameTaken(
      [...this.products.values()].filter(
        (p) => p.categoryId === product.categoryId && !p.isArchived,
      ),
      product.name,
      product.id,
    );

  create(product: Product): Promise<void> {
    if (this.isNameDuplicated(product))
      return Promise.reject(new DuplicatedProductNameError());

    this.products.set(product.id, clone(product));
    return Promise.resolve();
  }

  update(product: Product, priceChange?: ProductPriceChange): Promise<void> {
    if (!this.products.get(product.id))
      return Promise.reject(new ProductNotFoundError(product.id));

    if (this.isNameDuplicated(product))
      return Promise.reject(new DuplicatedProductNameError());

    this.products.set(product.id, clone(product));

    if (priceChange) {
      this.priceChanges.push({
        productId: product.id,
        oldPriceCents: priceChange.oldPriceCents,
        newPriceCents: product.priceCents,
        changedById: priceChange.changedById,
      });
    }
    return Promise.resolve();
  }

  findAll(filters?: ProductFilters): Promise<Product[]> {
    const search = filters?.search ? normalizeText(filters.search) : null;

    return Promise.resolve(
      [...this.products.values()]
        .filter((p) => matchesStatus(p, filters?.status))
        .filter(
          (p) => !filters?.categoryId || p.categoryId === filters.categoryId,
        )
        .filter((p) => !search || normalizeText(p.name).includes(search))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(clone),
    );
  }

  findById(id: string): Promise<Product | null> {
    const product = this.products.get(id);
    return Promise.resolve(product ? clone(product) : null);
  }
}
