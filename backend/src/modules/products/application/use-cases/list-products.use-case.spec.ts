import { InMemoryProductRepository } from '../../domain/ports/product.repository.fake';
import { ProductFilters } from '../../domain/ports/product.repository';
import { ArchiveProductUseCase } from './archive-product.use-case';
import { CreateProductUseCase } from './create-product.use-case';
import { ListProductsUseCase } from './list-products.use-case';

describe('ListProductsUseCase', () => {
  let list: ListProductsUseCase;

  beforeEach(async () => {
    const repository = new InMemoryProductRepository();
    list = new ListProductsUseCase(repository);
    const create = new CreateProductUseCase(repository);
    const archive = new ArchiveProductUseCase(repository);

    await create.execute({
      name: 'Café americano',
      priceCents: 1500,
      categoryId: 'calientes',
    });
    await create.execute({
      name: 'Brownie',
      priceCents: 1800,
      categoryId: 'postres',
      isAvailable: false,
    });
    const { id } = await create.execute({
      name: 'Té verde',
      priceCents: 1200,
      categoryId: 'calientes',
    });
    await archive.execute(id);
  });

  const names = async (filters?: ProductFilters) =>
    (await list.execute(filters)).map((product) => product.name);

  it('por defecto lista los no archivados ordenados por nombre', async () => {
    await expect(names()).resolves.toEqual(['Brownie', 'Café americano']);
  });

  it.each([
    ['active', ['Café americano']],
    ['unavailable', ['Brownie']],
    ['archived', ['Té verde']],
  ] as const)('filtra por estado %s', async (status, expected) => {
    await expect(names({ status })).resolves.toEqual(expected);
  });

  it('filtra por categoría', async () => {
    await expect(names({ categoryId: 'postres' })).resolves.toEqual([
      'Brownie',
    ]);
  });

  it('busca sin distinguir mayúsculas ni acentos (AC-2.6)', async () => {
    await expect(names({ search: 'CAFE' })).resolves.toEqual([
      'Café americano',
    ]);
  });

  it('combina búsqueda y categoría', async () => {
    await expect(
      names({ search: 'cafe', categoryId: 'postres' }),
    ).resolves.toEqual([]);
  });
});
