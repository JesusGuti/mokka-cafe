import { Injectable } from '@nestjs/common';
import { ProductRepository } from '../../domain/ports/product.repository';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import { Product } from '../../domain/entities/product.entity';

@Injectable()
export class ArchiveProductUseCase {
  constructor(private readonly productRepository: ProductRepository) {}

  async execute(productId: string): Promise<Product> {
    const productToArchive = await this.productRepository.findById(productId);

    if (!productToArchive) throw new ProductNotFoundError(productId);

    productToArchive.archive();

    await this.productRepository.update(productToArchive);

    return productToArchive;
  }
}
