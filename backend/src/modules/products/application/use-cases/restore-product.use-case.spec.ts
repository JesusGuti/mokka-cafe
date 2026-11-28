import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { InMemoryProductRepository } from '../../domain/ports/product.repository.fake';
import { ArchiveProductUseCase } from './archive-product.use-case';
import {
  CreateProductCommand,
  CreateProductUseCase,
} from './create-product.use-case';
import { RestoreProductUseCase } from './restore-product.use-case';

const PRODUCT_BASE_PAYLOAD: CreateProductCommand = {
  name: 'Espresso',
  priceCents: 2500,
  categoryId: 'cat-bebidas',
};

describe('RestoreProductUseCase', () => {
  let repository: InMemoryProductRepository;
  let create: CreateProductUseCase;
  let archive: ArchiveProductUseCase;
  let restore: RestoreProductUseCase;

  beforeEach(() => {
    repository = new InMemoryProductRepository();
    create = new CreateProductUseCase(repository);
    archive = new ArchiveProductUseCase(repository);
    restore = new RestoreProductUseCase(repository);
  });

  it('restaura un producto archivado y persiste', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);
    await archive.execute(id);

    const restored = await restore.execute(id);

    expect(restored.isArchived).toBe(false);
    const persisted = await repository.findById(id);
    expect(persisted?.isArchived).toBe(false);
  });

  it('restaurar un producto que no está archivado no falla', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    const restored = await restore.execute(id);

    expect(restored.isArchived).toBe(false);
  });

  it('lanza un error si el producto no existe', async () => {
    await expect(restore.execute('false-id')).rejects.toThrow(
      ProductNotFoundError,
    );
  });

  it('no restaura si otro producto activo ya usa el nombre en la categoría', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);
    await archive.execute(id);
    await create.execute(PRODUCT_BASE_PAYLOAD);

    await expect(restore.execute(id)).rejects.toThrow(
      DuplicatedProductNameError,
    );
    const persisted = await repository.findById(id);
    expect(persisted?.isArchived).toBe(true);
  });
});
