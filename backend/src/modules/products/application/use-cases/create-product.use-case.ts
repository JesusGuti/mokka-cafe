import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Product } from '../../domain/entities/product.entity';
import { ProductRepository } from '../../domain/ports/product.repository';

export interface CreateProductCommand {
  name: string;
  description?: string;
  priceCents: number;
  categoryId: string;
  isAvailable?: boolean;
}

@Injectable()
export class CreateProductUseCase {
  constructor(private readonly productRepository: ProductRepository) {}

  async execute(command: CreateProductCommand): Promise<Product> {
    const product = Product.create({
      ...command,
      id: randomUUID(),
    });

    await this.productRepository.create(product);

    return product;
  }
}
