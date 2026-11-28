import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.entity';
import { ProductRepository } from '../../domain/ports/product.repository';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';

@Injectable()
export class RestoreProductUseCase {
  constructor(private readonly productRepository: ProductRepository) {}

  async execute(productId: string): Promise<Product> {
    const productToRestore = await this.productRepository.findById(productId);

    if (!productToRestore) throw new ProductNotFoundError(productId);

    productToRestore.restore();

    await this.productRepository.update(productToRestore);

    return productToRestore;
  }
}
