import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.entity';
import {
  ProductFilters,
  ProductRepository,
} from '../../domain/ports/product.repository';

@Injectable()
export class ListProductsUseCase {
  constructor(private readonly productRepository: ProductRepository) {}

  execute(filters?: ProductFilters): Promise<Product[]> {
    return this.productRepository.findAll(filters);
  }
}
