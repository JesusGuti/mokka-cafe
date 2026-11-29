import { Prisma } from '@generated/prisma/client';
import {
  hasPrismaCode,
  isForeignKeyViolationOn,
  PRISMA_FOREIGN_KEY_VIOLATION,
  PRISMA_RECORD_NOT_FOUND,
  PRISMA_UNIQUE_VIOLATION,
} from './prisma-error';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: 'test',
  });

describe('hasPrismaCode', () => {
  it('es true cuando es un error conocido de Prisma con ese código', () => {
    expect(
      hasPrismaCode(
        prismaError(PRISMA_UNIQUE_VIOLATION),
        PRISMA_UNIQUE_VIOLATION,
      ),
    ).toBe(true);
  });

  it('es false cuando el código es distinto', () => {
    expect(
      hasPrismaCode(
        prismaError(PRISMA_RECORD_NOT_FOUND),
        PRISMA_FOREIGN_KEY_VIOLATION,
      ),
    ).toBe(false);
  });

  it.each([
    ['un Error común', new Error('P2002')],
    ['un objeto con code', { code: PRISMA_UNIQUE_VIOLATION }],
    ['null', null],
    ['undefined', undefined],
  ])('es false para %s', (_label, error) => {
    expect(hasPrismaCode(error, PRISMA_UNIQUE_VIOLATION)).toBe(false);
  });
});

describe('isForeignKeyViolationOn', () => {
  const foreignKeyError = (constraint: string) =>
    new Prisma.PrismaClientKnownRequestError('boom', {
      code: PRISMA_FOREIGN_KEY_VIOLATION,
      clientVersion: 'test',
      meta: {
        driverAdapterError: { cause: { constraint: { index: constraint } } },
      },
    });

  it('es true cuando falla esa constraint', () => {
    expect(isForeignKeyViolationOn(foreignKeyError('a_fkey'), 'a_fkey')).toBe(
      true,
    );
  });

  it('es false cuando falla otra constraint', () => {
    expect(isForeignKeyViolationOn(foreignKeyError('b_fkey'), 'a_fkey')).toBe(
      false,
    );
  });

  it('es false si el P2003 no trae información de la constraint', () => {
    expect(
      isForeignKeyViolationOn(
        prismaError(PRISMA_FOREIGN_KEY_VIOLATION),
        'a_fkey',
      ),
    ).toBe(false);
  });

  it('es false si no es un P2003', () => {
    expect(
      isForeignKeyViolationOn(prismaError(PRISMA_UNIQUE_VIOLATION), 'a_fkey'),
    ).toBe(false);
  });
});
