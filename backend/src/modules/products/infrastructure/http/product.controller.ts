import { UserRole } from '@generated/prisma/enums';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ArchiveProductUseCase } from '../../application/use-cases/archive-product.use-case';
import { CreateProductUseCase } from '../../application/use-cases/create-product.use-case';
import { EditProductUseCase } from '../../application/use-cases/edit-product.use-case';
import { GetProductUseCase } from '../../application/use-cases/get-product.use-case';
import { ListProductsUseCase } from '../../application/use-cases/list-products.use-case';
import { RestoreProductUseCase } from '../../application/use-cases/restore-product.use-case';
import type { AuthTokenPayload } from '../../../auth/domain/ports/token-generator';
import { CurrentUser } from '../../../auth/infrastructure/decorators/current-user.decorator';
import { Roles } from '../../../auth/infrastructure/decorators/roles.decorator';
import { ProductCategoryNotFoundError } from '../../../product-categories/domain/errors/product-category-not-found.error';
import { DuplicatedProductNameError } from '../../domain/errors/duplicated-product-name.error';
import { InvalidProductError } from '../../domain/errors/invalid-product.error';
import { ProductArchivedError } from '../../domain/errors/product-archived.error';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error';
import {
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto/product.dto';
import { ProductResponseDto } from './dto/product-response.dto';

@Controller('products')
export class ProductController {
  constructor(
    private readonly archiveProduct: ArchiveProductUseCase,
    private readonly createProduct: CreateProductUseCase,
    private readonly editProduct: EditProductUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly listProducts: ListProductsUseCase,
    private readonly restoreProduct: RestoreProductUseCase,
  ) {}

  @Roles(UserRole.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateProductDto): Promise<ProductResponseDto> {
    try {
      const product = await this.createProduct.execute(dto);
      return ProductResponseDto.fromDomain(product);
    } catch (error) {
      if (error instanceof ProductCategoryNotFoundError)
        throw new NotFoundException(error.message);
      if (error instanceof DuplicatedProductNameError)
        throw new ConflictException(error.message);
      if (error instanceof InvalidProductError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async edit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthTokenPayload,
  ): Promise<ProductResponseDto> {
    try {
      const updatedProduct = await this.editProduct.execute({
        ...dto,
        id,
        changedById: user.sub,
      });
      return ProductResponseDto.fromDomain(updatedProduct);
    } catch (error) {
      if (
        error instanceof ProductNotFoundError ||
        error instanceof ProductCategoryNotFoundError
      )
        throw new NotFoundException(error.message);
      if (
        error instanceof DuplicatedProductNameError ||
        error instanceof ProductArchivedError
      )
        throw new ConflictException(error.message);
      if (error instanceof InvalidProductError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id/archive')
  @HttpCode(HttpStatus.OK)
  async archive(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProductResponseDto> {
    try {
      const archivedProduct = await this.archiveProduct.execute(id);
      return ProductResponseDto.fromDomain(archivedProduct);
    } catch (error) {
      if (error instanceof ProductNotFoundError)
        throw new NotFoundException(error.message);
      throw error;
    }
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id/restore')
  @HttpCode(HttpStatus.OK)
  async restore(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProductResponseDto> {
    try {
      const restoredProduct = await this.restoreProduct.execute(id);
      return ProductResponseDto.fromDomain(restoredProduct);
    } catch (error) {
      if (error instanceof ProductNotFoundError)
        throw new NotFoundException(error.message);
      if (error instanceof DuplicatedProductNameError)
        throw new ConflictException(error.message);
      throw error;
    }
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query() query: ListProductsQueryDto,
  ): Promise<ProductResponseDto[]> {
    const products = await this.listProducts.execute(query);
    return products.map((product) => ProductResponseDto.fromDomain(product));
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProductResponseDto> {
    try {
      const product = await this.getProduct.execute(id);
      return ProductResponseDto.fromDomain(product);
    } catch (error) {
      if (error instanceof ProductNotFoundError) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }
}
