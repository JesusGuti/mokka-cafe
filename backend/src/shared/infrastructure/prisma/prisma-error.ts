import { Prisma } from '@generated/prisma/client';

export const PRISMA_UNIQUE_VIOLATION = 'P2002';
export const PRISMA_RECORD_NOT_FOUND = 'P2025';
export const PRISMA_FOREIGN_KEY_VIOLATION = 'P2003';

export const hasPrismaCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/**
 * Una tabla con varias FK lanza el mismo P2003 para todas; el nombre de la
 * constraint (`<tabla>_<columna>_fkey`) dice cuál falló. Con el adapter `pg`
 * viaja en `meta.driverAdapterError.cause.constraint.index`.
 */
export const isForeignKeyViolationOn = (
  error: unknown,
  constraint: string,
): boolean => {
  if (!hasPrismaCode(error, PRISMA_FOREIGN_KEY_VIOLATION)) return false;

  const { meta } = error as Prisma.PrismaClientKnownRequestError;
  const driverError = meta?.driverAdapterError as
    { cause?: { constraint?: { index?: string } } } | undefined;

  return driverError?.cause?.constraint?.index === constraint;
};
