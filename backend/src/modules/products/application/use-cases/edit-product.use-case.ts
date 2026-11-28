import { Injectable } from '@nestjs/common';
import {
  Product,
  ProductUpdateProps,
} from '../../domain/entities/product.entity';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { ProductRepository } from '../../domain/ports/product.repository';

export interface EditProductCommand extends ProductUpdateProps {
  id: string;
  /** Usuario autenticado: queda en el historial si cambia el precio. */
  changedById: string;
}

@Injectable()
export class EditProductUseCase {
  constructor(private readonly productRepository: ProductRepository) {}

  async execute(command: EditProductCommand): Promise<Product> {
    const { id, changedById, ...changes } = command;

    const product = await this.productRepository.findById(id);
    if (!product) throw new ProductNotFoundError(id);

    const oldPriceCents = product.priceCents;
    product.update(changes);

    // AC-7.2: si el precio no cambia no se registra nada.
    const priceChange =
      product.priceCents === oldPriceCents
        ? undefined
        : { oldPriceCents, changedById };

    await this.productRepository.update(product, priceChange);

    return product;
  }
}
