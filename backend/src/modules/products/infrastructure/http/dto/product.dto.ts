import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_MAX_PRICE_CENTS,
  PRODUCT_NAME_MAX_LENGTH,
} from '../../../domain/entities/product.entity';
import {
  PRODUCT_STATUSES,
  type ProductStatus,
} from '../../../domain/ports/product.repository';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateProductDto {
  /** Se recorta antes de validar: los espacios de los bordes no cuentan en el límite. */
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(PRODUCT_NAME_MAX_LENGTH)
  name!: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(PRODUCT_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @IsInt()
  @IsPositive()
  @Max(PRODUCT_MAX_PRICE_CENTS)
  priceCents!: number;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

/**
 * El id viaja en la ruta (`PATCH /products/:id`), no en el body. La
 * disponibilidad no se edita aquí: tiene su propio endpoint (E2.3), con otros roles.
 */
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['isAvailable'] as const),
) {}

export class ListProductsQueryDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(PRODUCT_NAME_MAX_LENGTH)
  search?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
}
