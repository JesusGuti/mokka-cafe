import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { InMemoryProductRepository } from '../../domain/ports/product.repository.fake';
import { CreateProductUseCase } from './create-product.use-case';

describe('CreateProductUseCase', () => {
  it('crea y persiste un producto sin depender de infraestructura real', async () => {
    const repository = new InMemoryProductRepository();
    const useCase = new CreateProductUseCase(repository);

    const product = await useCase.execute({
      name: 'Espresso',
      priceCents: 2500,
      categoryId: 'cat-bebidas',
    });

    expect(product.name).toBe('Espresso');
    await expect(repository.findById(product.id)).resolves.toStrictEqual(
      product,
    );
  });

  it('crea, persiste e inactiva un producto sin depender de infraestructura real', async () => {
    const repository = new InMemoryProductRepository();
    const useCase = new CreateProductUseCase(repository);

    const archivedProduct = await useCase.execute({
      name: 'Cafe archivado',
      priceCents: 1000,
      categoryId: 'cat-bebidas',
      isAvailable: false,
    });

    expect(archivedProduct.isAvailable).toBe(false);
    await expect(
      repository.findById(archivedProduct.id),
    ).resolves.toStrictEqual(archivedProduct);
  });

  it('rechaza un nombre repetido en la misma categoría, sin importar mayúsculas (AC-2.10)', async () => {
    const repository = new InMemoryProductRepository();
    const useCase = new CreateProductUseCase(repository);
    await useCase.execute({
      name: 'Espresso',
      priceCents: 2500,
      categoryId: 'cat-bebidas',
    });

    await expect(
      useCase.execute({
        name: ' espresso ',
        priceCents: 2000,
        categoryId: 'cat-bebidas',
      }),
    ).rejects.toThrow(DuplicatedProductNameError);
  });

  it('permite el mismo nombre en otra categoría', async () => {
    const repository = new InMemoryProductRepository();
    const useCase = new CreateProductUseCase(repository);
    await useCase.execute({
      name: 'Espresso',
      priceCents: 2500,
      categoryId: 'cat-bebidas',
    });

    await expect(
      useCase.execute({
        name: 'Espresso',
        priceCents: 2500,
        categoryId: 'cat-promos',
      }),
    ).resolves.toBeDefined();
  });

  it('propaga el error de dominio si los datos son inválidos', async () => {
    const repository = new InMemoryProductRepository();
    const useCase = new CreateProductUseCase(repository);

    await expect(
      useCase.execute({ name: '', priceCents: 100, categoryId: 'bebidas' }),
    ).rejects.toThrow('El nombre del producto es obligatorio');
  });
});
