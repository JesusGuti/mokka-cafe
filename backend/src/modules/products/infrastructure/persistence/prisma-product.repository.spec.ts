import { randomUUID } from 'node:crypto';
import { Prisma } from '@generated/prisma/client';
import { PrismaService } from '@shared/infrastructure/prisma/prisma.service';
import { ProductCategoryNotFoundError } from '../../../product-categories/domain/errors/product-category-not-found.error';
import { Product } from '../../domain/entities/product.entity';
import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { PrismaProductRepository } from './prisma-product.repository';

interface PrismaMock {
  product: {
    create?: jest.Mock;
    update?: jest.Mock;
    findMany?: jest.Mock;
  };
  productPriceChange: { create?: jest.Mock };
  $transaction?: jest.Mock;
}

const buildRepository = (mock: Partial<PrismaMock>) => {
  const prisma = {
    product: {},
    productPriceChange: {},
    $transaction: jest.fn((operations: unknown[]) => Promise.all(operations)),
    ...mock,
  } as unknown as PrismaService;
  return new PrismaProductRepository(prisma);
};

const buildProduct = () =>
  Product.create({
    id: randomUUID(),
    name: 'Espresso',
    priceCents: 2500,
    categoryId: 'cat-1',
  });

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: 'test',
    meta,
  });

/** Misma forma que entrega Prisma con el adapter `pg` (ver prisma-error.ts). */
const foreignKeyError = (constraint: string) =>
  prismaError('P2003', {
    driverAdapterError: { cause: { constraint: { index: constraint } } },
  });

const CATEGORY_FK = 'products_categoryId_fkey';
const USER_FK = 'product_price_changes_changedById_fkey';

describe('PrismaProductRepository', () => {
  describe('create', () => {
    it('traduce P2002 a DuplicatedProductNameError', async () => {
      const repository = buildRepository({
        product: { create: jest.fn().mockRejectedValue(prismaError('P2002')) },
      });

      await expect(repository.create(buildProduct())).rejects.toThrow(
        DuplicatedProductNameError,
      );
    });

    it('traduce la FK de categoría (P2003) a ProductCategoryNotFoundError (AC-2.11)', async () => {
      const repository = buildRepository({
        product: {
          create: jest.fn().mockRejectedValue(foreignKeyError(CATEGORY_FK)),
        },
      });

      await expect(repository.create(buildProduct())).rejects.toThrow(
        ProductCategoryNotFoundError,
      );
    });

    it('relanza cualquier otro error sin traducirlo', async () => {
      const error = prismaError('P2000');
      const repository = buildRepository({
        product: { create: jest.fn().mockRejectedValue(error) },
      });

      await expect(repository.create(buildProduct())).rejects.toBe(error);
    });
  });

  describe('update', () => {
    it.each([
      ['P2025', () => prismaError('P2025'), ProductNotFoundError],
      ['P2002', () => prismaError('P2002'), DuplicatedProductNameError],
      [
        'P2003 de categoría',
        () => foreignKeyError(CATEGORY_FK),
        ProductCategoryNotFoundError,
      ],
    ])(
      'traduce %s a su error de dominio',
      async (_label, buildError, DomainError) => {
        const repository = buildRepository({
          product: { update: jest.fn().mockRejectedValue(buildError()) },
        });

        await expect(repository.update(buildProduct())).rejects.toThrow(
          DomainError,
        );
      },
    );

    it('no confunde la FK del usuario del historial con la de categoría', async () => {
      const error = foreignKeyError(USER_FK);
      const repository = buildRepository({
        product: { update: jest.fn().mockResolvedValue({}) },
        productPriceChange: { create: jest.fn().mockRejectedValue(error) },
      });

      await expect(
        repository.update(buildProduct(), {
          oldPriceCents: 1000,
          changedById: 'usuario-inexistente',
        }),
      ).rejects.toBe(error);
    });

    it('sin cambio de precio solo actualiza el producto', async () => {
      const update = jest.fn().mockResolvedValue({});
      const createChange = jest.fn();
      const repository = buildRepository({
        product: { update },
        productPriceChange: { create: createChange },
      });
      const product = buildProduct();

      await repository.update(product);

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: product.id } }),
      );
      expect(createChange).not.toHaveBeenCalled();
    });

    it('con cambio de precio guarda producto e historial en la misma transacción', async () => {
      const update = jest.fn().mockResolvedValue({});
      const createChange = jest.fn().mockResolvedValue({});
      const transaction = jest.fn((operations: unknown[]) =>
        Promise.all(operations),
      );
      const repository = buildRepository({
        product: { update },
        productPriceChange: { create: createChange },
        $transaction: transaction,
      });
      const product = buildProduct();

      await repository.update(product, {
        oldPriceCents: 2000,
        changedById: 'admin-1',
      });

      expect(transaction).toHaveBeenCalledTimes(1);
      expect(createChange).toHaveBeenCalledWith({
        data: {
          productId: product.id,
          oldPriceCents: 2000,
          newPriceCents: 2500,
          changedById: 'admin-1',
        },
      });
    });

    it('no envía id ni createdAt en los datos a actualizar', async () => {
      const update = jest.fn<Promise<unknown>, [{ data: object }]>();
      update.mockResolvedValue({});
      const repository = buildRepository({ product: { update } });

      await repository.update(buildProduct());

      const [{ data }] = update.mock.calls[0];
      expect(data).not.toHaveProperty('id');
      expect(data).not.toHaveProperty('createdAt');
    });
  });

  describe('findAll', () => {
    const row = (name: string) => ({
      ...buildProduct().toPrimitives(),
      name,
    });

    it('por defecto excluye los archivados', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const repository = buildRepository({ product: { findMany } });

      await repository.findAll();

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ archivedAt: null }) as unknown,
        }),
      );
    });

    it('con status archived pide solo los archivados', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const repository = buildRepository({ product: { findMany } });

      await repository.findAll({ status: 'archived' });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            archivedAt: { not: null },
          }) as unknown,
        }),
      );
    });

    it('busca sin distinguir mayúsculas ni acentos', async () => {
      const repository = buildRepository({
        product: {
          findMany: jest
            .fn()
            .mockResolvedValue([row('Café americano'), row('Brownie')]),
        },
      });

      const found = await repository.findAll({ search: 'CAFE' });

      expect(found.map((product) => product.name)).toEqual(['Café americano']);
    });
  });
});
