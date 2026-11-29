import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { InMemoryProductRepository } from '../../domain/ports/product.repository.fake';
import { ArchiveProductUseCase } from './archive-product.use-case';
import {
  CreateProductCommand,
  CreateProductUseCase,
} from './create-product.use-case';

const PRODUCT_BASE_PAYLOAD: CreateProductCommand = {
  name: 'Espresso',
  priceCents: 2500,
  categoryId: 'cat-bebidas',
};

describe('ArchiveProductUseCase', () => {
  let repository: InMemoryProductRepository;
  let create: CreateProductUseCase;
  let archive: ArchiveProductUseCase;

  beforeEach(() => {
    repository = new InMemoryProductRepository();
    create = new CreateProductUseCase(repository);
    archive = new ArchiveProductUseCase(repository);
  });

  it('archiva un producto y persiste', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    const archived = await archive.execute(id);

    expect(archived.isArchived).toBe(true);
    const persisted = await repository.findById(id);
    expect(persisted?.isArchived).toBe(true);
  });

  it('lanza un error si el producto no existe', async () => {
    await expect(archive.execute('false-id')).rejects.toThrow(
      ProductNotFoundError,
    );
  });

  it('archivar dos veces es idempotente y conserva la fecha original', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    const first = await archive.execute(id);
    const second = await archive.execute(id);

    expect(second.isArchived).toBe(true);
    expect(second.archivedAt).toEqual(first.archivedAt);
  });
});
