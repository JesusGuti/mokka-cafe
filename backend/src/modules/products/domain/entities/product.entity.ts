import { InvalidProductError } from '../errors/invalid-product.error';
import { ProductArchivedError } from '../errors/product-archived.error';

export const PRODUCT_NAME_MAX_LENGTH = 80;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 200;
/** Tope de precio: Bs 100.000,00 (D-11). */
export const PRODUCT_MAX_PRICE_CENTS = 10_000_000;

export interface ProductProps {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  availabilityChangedAt: Date | null;
  availabilityChangedById: string | null;
}

export interface ProductUpdateProps {
  name?: string;
  description?: string | null;
  priceCents?: number;
  categoryId?: string;
}

/**
 * Entidad de dominio. No conoce Prisma, HTTP, ni Nest.
 * Encapsula las reglas de negocio e invariantes de un producto.
 */
export class Product {
  private constructor(private readonly props: ProductProps) {}

  static create(props: {
    id: string;
    name: string;
    description?: string | null;
    priceCents: number;
    categoryId: string;
    isAvailable?: boolean;
  }): Product {
    const now = new Date();
    return new Product({
      id: props.id,
      name: Product.validateName(props.name),
      description: Product.validateDescription(props.description),
      priceCents: Product.validatePrice(props.priceCents),
      categoryId: Product.validateCategoryId(props.categoryId),
      isAvailable: props.isAvailable ?? true,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      availabilityChangedAt: null,
      availabilityChangedById: null,
    });
  }

  /** Reconstruye la entidad desde persistencia, sin re-validar invariantes de creación. */
  static reconstitute(props: ProductProps): Product {
    return new Product(props);
  }

  private static validateName(rawName: string): string {
    const name = rawName?.trim();

    if (!name) {
      throw new InvalidProductError('El nombre del producto es obligatorio');
    }

    if (name.length > PRODUCT_NAME_MAX_LENGTH) {
      throw new InvalidProductError(
        `El nombre del producto no puede superar ${PRODUCT_NAME_MAX_LENGTH} caracteres`,
      );
    }

    return name;
  }

  private static validateDescription(
    rawDescription: string | null | undefined,
  ): string | null {
    const description = rawDescription?.trim();

    if (!description) return null;

    if (description.length > PRODUCT_DESCRIPTION_MAX_LENGTH) {
      throw new InvalidProductError(
        `La descripción no puede superar ${PRODUCT_DESCRIPTION_MAX_LENGTH} caracteres`,
      );
    }

    return description;
  }

  private static validatePrice(priceCents: number): number {
    if (!Number.isInteger(priceCents) || priceCents < 1) {
      throw new InvalidProductError(
        'El precio debe ser un entero positivo expresado en centavos',
      );
    }

    if (priceCents > PRODUCT_MAX_PRICE_CENTS) {
      throw new InvalidProductError(
        `El precio no puede superar ${PRODUCT_MAX_PRICE_CENTS} centavos`,
      );
    }

    return priceCents;
  }

  private static validateCategoryId(rawCategoryId: string): string {
    const categoryId = rawCategoryId?.trim();

    if (!categoryId) {
      throw new InvalidProductError('La categoría del producto es obligatoria');
    }

    return categoryId;
  }

  /**
   * Edición parcial: solo se tocan los campos presentes. Valida todo antes de
   * mutar, así un campo inválido no deja el producto a medias.
   */
  update(changes: ProductUpdateProps): void {
    this.assertNotArchived();

    const name =
      changes.name === undefined
        ? undefined
        : Product.validateName(changes.name);
    const description =
      changes.description === undefined
        ? undefined
        : Product.validateDescription(changes.description);
    const priceCents =
      changes.priceCents === undefined
        ? undefined
        : Product.validatePrice(changes.priceCents);
    const categoryId =
      changes.categoryId === undefined
        ? undefined
        : Product.validateCategoryId(changes.categoryId);

    if (name !== undefined) this.props.name = name;
    if (description !== undefined) this.props.description = description;
    if (priceCents !== undefined) this.props.priceCents = priceCents;
    if (categoryId !== undefined) this.props.categoryId = categoryId;
    this.props.updatedAt = new Date();
  }

  /** Idempotente: si ya está archivado no cambia nada (conserva la fecha original). */
  archive(): void {
    if (this.props.archivedAt) return;

    const now = new Date();
    this.props.archivedAt = now;
    this.props.updatedAt = now;
  }

  /** Idempotente: si no está archivado no cambia nada. */
  restore(): void {
    if (!this.props.archivedAt) return;

    this.props.archivedAt = null;
    this.props.updatedAt = new Date();
  }

  /** Idempotente: si ya estaba disponible no pisa quién y cuándo hizo el último cambio. */
  markAvailable(changedById: string): void {
    this.changeAvailability(true, changedById);
  }

  /** Idempotente: si ya estaba no disponible no pisa quién y cuándo hizo el último cambio. */
  markUnavailable(changedById: string): void {
    this.changeAvailability(false, changedById);
  }

  private changeAvailability(isAvailable: boolean, changedById: string): void {
    if (this.props.isAvailable === isAvailable) return;

    const now = new Date();
    this.props.isAvailable = isAvailable;
    this.props.availabilityChangedById = changedById;
    this.props.availabilityChangedAt = now;
    this.props.updatedAt = now;
  }

  private assertNotArchived(): void {
    if (this.props.archivedAt) {
      throw new ProductArchivedError(this.props.id);
    }
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description;
  }
  get priceCents(): number {
    return this.props.priceCents;
  }
  get categoryId(): string {
    return this.props.categoryId;
  }
  get isAvailable(): boolean {
    return this.props.isAvailable;
  }
  get isArchived(): boolean {
    return this.props.archivedAt !== null;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get archivedAt(): Date | null {
    return this.props.archivedAt;
  }
  get availabilityChangedAt(): Date | null {
    return this.props.availabilityChangedAt;
  }
  get availabilityChangedById(): string | null {
    return this.props.availabilityChangedById;
  }

  toPrimitives(): ProductProps {
    return { ...this.props };
  }
}
