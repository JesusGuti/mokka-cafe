import { InvalidProductError } from '../errors/invalid-product.error';
import { ProductArchivedError } from '../errors/product-archived.error';
import {
  Product,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_MAX_PRICE_CENTS,
  PRODUCT_NAME_MAX_LENGTH,
} from './product.entity';

const buildProduct = (
  overrides: Partial<Parameters<typeof Product.create>[0]> = {},
) =>
  Product.create({
    id: '1',
    name: 'Latte',
    priceCents: 3500,
    categoryId: 'cat-bebidas',
    ...overrides,
  });

describe('Product.create', () => {
  it('crea un producto válido y recorta espacios del nombre', () => {
    const product = buildProduct({ name: '  Latte  ' });

    expect(product.name).toBe('Latte');
    expect(product.isAvailable).toBe(true);
    expect(product.isArchived).toBe(false);
    expect(product.availabilityChangedAt).toBeNull();
    expect(product.availabilityChangedById).toBeNull();
  });

  it('rechaza nombre vacío o solo espacios', () => {
    expect(() => buildProduct({ name: '   ' })).toThrow(InvalidProductError);
  });

  it('acepta un nombre de exactamente el máximo y rechaza uno más largo', () => {
    expect(() =>
      buildProduct({ name: 'a'.repeat(PRODUCT_NAME_MAX_LENGTH) }),
    ).not.toThrow();
    expect(() =>
      buildProduct({ name: 'a'.repeat(PRODUCT_NAME_MAX_LENGTH + 1) }),
    ).toThrow(InvalidProductError);
  });

  it.each([
    ['negativo', -1],
    ['cero', 0],
    ['decimal', 4.5],
    ['NaN', Number.NaN],
    ['sobre el tope', PRODUCT_MAX_PRICE_CENTS + 1],
  ])('rechaza un precio %s', (_label, priceCents) => {
    expect(() => buildProduct({ priceCents })).toThrow(InvalidProductError);
  });

  it('acepta el precio mínimo (1) y el tope exacto', () => {
    expect(buildProduct({ priceCents: 1 }).priceCents).toBe(1);
    expect(
      buildProduct({ priceCents: PRODUCT_MAX_PRICE_CENTS }).priceCents,
    ).toBe(PRODUCT_MAX_PRICE_CENTS);
  });

  it('rechaza una categoría vacía', () => {
    expect(() => buildProduct({ categoryId: '  ' })).toThrow(
      InvalidProductError,
    );
  });

  it('normaliza la descripción: sin espacios sobrantes y vacía → null', () => {
    expect(buildProduct({ description: '  Con leche  ' }).description).toBe(
      'Con leche',
    );
    expect(buildProduct({ description: '   ' }).description).toBeNull();
    expect(buildProduct().description).toBeNull();
  });

  it('rechaza una descripción que supera el máximo', () => {
    expect(() =>
      buildProduct({
        description: 'a'.repeat(PRODUCT_DESCRIPTION_MAX_LENGTH + 1),
      }),
    ).toThrow(InvalidProductError);
  });
});

describe('Product.update', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('cambia solo los campos enviados y actualiza updatedAt', () => {
    const product = buildProduct({ description: 'Original' });
    jest.setSystemTime(new Date('2026-01-01T11:00:00Z'));

    product.update({ name: '  Capuchino ', priceCents: 4000 });

    expect(product.name).toBe('Capuchino');
    expect(product.priceCents).toBe(4000);
    expect(product.description).toBe('Original');
    expect(product.categoryId).toBe('cat-bebidas');
    expect(product.updatedAt).toEqual(new Date('2026-01-01T11:00:00Z'));
  });

  it('permite borrar la descripción enviando null', () => {
    const product = buildProduct({ description: 'Original' });

    product.update({ description: null });

    expect(product.description).toBeNull();
  });

  it('no deja el producto a medias si un campo es inválido', () => {
    const product = buildProduct();

    expect(() => product.update({ name: 'Nuevo', priceCents: 0 })).toThrow(
      InvalidProductError,
    );

    expect(product.name).toBe('Latte');
    expect(product.priceCents).toBe(3500);
  });

  it('rechaza editar un producto archivado', () => {
    const product = buildProduct();
    product.archive();

    expect(() => product.update({ name: 'Nuevo' })).toThrow(
      ProductArchivedError,
    );
  });
});

describe('Product.archive / restore', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('archiva y restaura, actualizando updatedAt', () => {
    const product = buildProduct();

    jest.setSystemTime(new Date('2026-01-01T11:00:00Z'));
    product.archive();
    expect(product.isArchived).toBe(true);
    expect(product.archivedAt).toEqual(new Date('2026-01-01T11:00:00Z'));
    expect(product.updatedAt).toEqual(new Date('2026-01-01T11:00:00Z'));

    jest.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    product.restore();
    expect(product.isArchived).toBe(false);
    expect(product.archivedAt).toBeNull();
    expect(product.updatedAt).toEqual(new Date('2026-01-01T12:00:00Z'));
  });

  it('archivar dos veces conserva la fecha original', () => {
    const product = buildProduct();
    product.archive();
    const archivedAt = product.archivedAt;

    jest.setSystemTime(new Date('2026-01-01T11:00:00Z'));
    product.archive();

    expect(product.archivedAt).toBe(archivedAt);
  });

  it('restaurar un producto no archivado no cambia nada', () => {
    const product = buildProduct();
    const updatedAt = product.updatedAt;

    jest.setSystemTime(new Date('2026-01-01T11:00:00Z'));
    product.restore();

    expect(product.updatedAt).toBe(updatedAt);
  });
});

describe('Product disponibilidad', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('markUnavailable registra quién y cuándo, y actualiza updatedAt', () => {
    const product = buildProduct();
    jest.setSystemTime(new Date('2026-01-01T11:00:00Z'));

    product.markUnavailable('user-ana');

    expect(product.isAvailable).toBe(false);
    expect(product.availabilityChangedById).toBe('user-ana');
    expect(product.availabilityChangedAt).toEqual(
      new Date('2026-01-01T11:00:00Z'),
    );
    expect(product.updatedAt).toEqual(new Date('2026-01-01T11:00:00Z'));
  });

  it('markAvailable vuelve a disponible y registra el nuevo autor', () => {
    const product = buildProduct();
    product.markUnavailable('user-ana');

    jest.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    product.markAvailable('user-luis');

    expect(product.isAvailable).toBe(true);
    expect(product.availabilityChangedById).toBe('user-luis');
    expect(product.availabilityChangedAt).toEqual(
      new Date('2026-01-01T12:00:00Z'),
    );
  });

  it('es idempotente: repetir el mismo estado no pisa el autor ni la fecha', () => {
    const product = buildProduct();
    product.markUnavailable('user-ana');
    const changedAt = product.availabilityChangedAt;
    const updatedAt = product.updatedAt;

    jest.setSystemTime(new Date('2026-01-01T13:00:00Z'));
    product.markUnavailable('user-luis');

    expect(product.availabilityChangedById).toBe('user-ana');
    expect(product.availabilityChangedAt).toBe(changedAt);
    expect(product.updatedAt).toBe(updatedAt);
  });
});
