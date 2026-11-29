import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { InvalidProductError } from '../../domain/errors/invalid-product.error';
import { ProductArchivedError } from '../../domain/errors/product-archived.error';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { InMemoryProductRepository } from '../../domain/ports/product.repository.fake';
import { ArchiveProductUseCase } from './archive-product.use-case';
import {
  CreateProductCommand,
  CreateProductUseCase,
} from './create-product.use-case';
import { EditProductUseCase } from './edit-product.use-case';

const PRODUCT_BASE_PAYLOAD: CreateProductCommand = {
  name: 'Espresso',
  priceCents: 2500,
  categoryId: 'cat-bebidas',
};
const ADMIN_ID = 'admin-1';

describe('EditProductUseCase', () => {
  let repository: InMemoryProductRepository;
  let create: CreateProductUseCase;
  let archive: ArchiveProductUseCase;
  let edit: EditProductUseCase;

  beforeEach(() => {
    repository = new InMemoryProductRepository();
    create = new CreateProductUseCase(repository);
    archive = new ArchiveProductUseCase(repository);
    edit = new EditProductUseCase(repository);
  });

  it('edita nombre, descripción y categoría y persiste', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    await edit.execute({
      id,
      name: 'Doble espresso',
      description: 'Dos shots',
      categoryId: 'cat-calientes',
      changedById: ADMIN_ID,
    });

    const persisted = await repository.findById(id);
    expect(persisted).toMatchObject({
      name: 'Doble espresso',
      description: 'Dos shots',
      categoryId: 'cat-calientes',
    });
  });

  it('registra el cambio de precio con el anterior, el nuevo y quién lo hizo', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    await edit.execute({ id, priceCents: 3000, changedById: ADMIN_ID });

    expect(repository.priceChanges).toEqual([
      {
        productId: id,
        oldPriceCents: 2500,
        newPriceCents: 3000,
        changedById: ADMIN_ID,
      },
    ]);
  });

  it('no registra historial si el precio queda igual (AC-7.2)', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    await edit.execute({
      id,
      name: 'Espresso doble',
      priceCents: 2500,
      changedById: ADMIN_ID,
    });

    expect(repository.priceChanges).toHaveLength(0);
  });

  it('no deja historial ni cambios si el guardado falla (AC-2.21)', async () => {
    await create.execute(PRODUCT_BASE_PAYLOAD);
    const { id } = await create.execute({
      ...PRODUCT_BASE_PAYLOAD,
      name: 'Americano',
    });

    await expect(
      edit.execute({
        id,
        name: 'espresso',
        priceCents: 4000,
        changedById: ADMIN_ID,
      }),
    ).rejects.toThrow(DuplicatedProductNameError);

    expect(repository.priceChanges).toHaveLength(0);
    const persisted = await repository.findById(id);
    expect(persisted).toMatchObject({ name: 'Americano', priceCents: 2500 });
  });

  it('propaga el error de dominio si el dato es inválido y no persiste nada', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);

    await expect(
      edit.execute({ id, priceCents: 0, changedById: ADMIN_ID }),
    ).rejects.toThrow(InvalidProductError);

    expect(repository.priceChanges).toHaveLength(0);
    const persisted = await repository.findById(id);
    expect(persisted?.priceCents).toBe(2500);
  });

  it('lanza un error si el producto no existe', async () => {
    await expect(
      edit.execute({ id: 'false-id', name: 'X', changedById: ADMIN_ID }),
    ).rejects.toThrow(ProductNotFoundError);
  });

  it('lanza un error si el producto está archivado (AC-2.12)', async () => {
    const { id } = await create.execute(PRODUCT_BASE_PAYLOAD);
    await archive.execute(id);

    await expect(
      edit.execute({ id, name: 'Otro', changedById: ADMIN_ID }),
    ).rejects.toThrow(ProductArchivedError);
  });
});
