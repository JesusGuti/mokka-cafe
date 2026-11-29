import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { UserRole } from '@generated/prisma/enums';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '@shared/infrastructure/prisma/prisma.service';
import { resetDatabase } from '../utils/reset-database';
import { authHeader } from '../utils/auth-header';

interface ProductBody {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
  isAvailable: boolean;
  archivedAt: string | null;
}

interface ErrorBody {
  message: string | string[];
}

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  let module: TestingModule;
  let prisma: PrismaService;
  let adminId: string;
  let auth: string;
  let categoryId: string;

  const http = () => request(app.getHttpServer());

  const createProduct = async (
    body: { name: string; priceCents?: number; categoryId?: string } & Record<
      string,
      unknown
    >,
  ): Promise<ProductBody> => {
    const res = await http()
      .post('/products')
      .set('Authorization', auth)
      .send({ priceCents: 3000, categoryId, ...body })
      .expect(201);
    return res.body as ProductBody;
  };

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = module.createNestApplication();
    // Mismas opciones que main.ts.
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = module.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    // El historial de precios guarda quién cambió el precio (FK a users).
    const admin = await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin@mokka.test',
        passwordHash: 'x',
        role: UserRole.ADMIN,
      },
    });
    adminId = admin.id;
    auth = authHeader(module, { sub: adminId });

    const category = await prisma.productCategory.create({
      data: { name: 'bebidas' },
    });
    categoryId = category.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('crear y consultar', () => {
    it('crea un producto y lo puede recuperar por id', async () => {
      const created = await createProduct({ name: 'Cappuccino' });

      expect(created.archivedAt).toBeNull();

      const res = await http()
        .get(`/products/${created.id}`)
        .set('Authorization', auth)
        .expect(200);
      expect((res.body as ProductBody).name).toBe('Cappuccino');
    });

    it('devuelve 404 si el producto no existe', async () => {
      await http()
        .get(`/products/${NIL_UUID}`)
        .set('Authorization', auth)
        .expect(404);
    });

    it('devuelve 400 si el id no es un UUID', async () => {
      await http()
        .get('/products/no-es-uuid')
        .set('Authorization', auth)
        .expect(400);
    });

    it('rechaza payloads inválidos con 400', async () => {
      await http()
        .post('/products')
        .set('Authorization', auth)
        .send({ name: 'x', priceCents: -5, categoryId })
        .expect(400);
    });

    it('rechaza el mismo nombre en la misma categoría con 409, sin distinguir mayúsculas (AC-2.10)', async () => {
      await createProduct({ name: 'Latte' });

      const res = await http()
        .post('/products')
        .set('Authorization', auth)
        .send({ name: ' LATTE ', priceCents: 3000, categoryId })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'Ya existe un producto con ese nombre',
      );
    });

    it('permite el mismo nombre en otra categoría', async () => {
      const other = await prisma.productCategory.create({
        data: { name: 'postres' },
      });
      await createProduct({ name: 'Latte' });

      await createProduct({ name: 'Latte', categoryId: other.id });
    });

    it('crea un producto no disponible si se envía isAvailable: false', async () => {
      const created = await createProduct({
        name: 'Latte',
        isAvailable: false,
      });

      expect(created.isAvailable).toBe(false);
      const res = await http()
        .get('/products?status=unavailable')
        .set('Authorization', auth)
        .expect(200);
      expect((res.body as ProductBody[]).map((p) => p.id)).toEqual([
        created.id,
      ]);
    });

    it('responde 404 si la categoría ya no existe (AC-2.11)', async () => {
      const res = await http()
        .post('/products')
        .set('Authorization', auth)
        .send({ name: 'Latte', priceCents: 3000, categoryId: NIL_UUID })
        .expect(404);
      expect((res.body as ErrorBody).message).toBe(
        'Esta categoría ya no existe',
      );
    });
  });

  describe('listar', () => {
    it('excluye los archivados por defecto y los muestra con status=archived', async () => {
      await createProduct({ name: 'Latte' });
      const old = await createProduct({ name: 'Mocha' });
      await http()
        .post(`/products/${old.id}/archive`)
        .set('Authorization', auth)
        .expect(200);

      const active = await http().get('/products').set('Authorization', auth);
      const archived = await http()
        .get('/products?status=archived')
        .set('Authorization', auth);

      expect((active.body as ProductBody[]).map((p) => p.name)).toEqual([
        'Latte',
      ]);
      expect((archived.body as ProductBody[]).map((p) => p.name)).toEqual([
        'Mocha',
      ]);
    });

    it('busca sin distinguir mayúsculas ni acentos (AC-2.6)', async () => {
      await createProduct({ name: 'Café americano' });
      await createProduct({ name: 'Brownie' });

      const res = await http()
        .get('/products?search=CAFE')
        .set('Authorization', auth)
        .expect(200);

      expect((res.body as ProductBody[]).map((p) => p.name)).toEqual([
        'Café americano',
      ]);
    });

    it('rechaza un status desconocido con 400', async () => {
      await http()
        .get('/products?status=foo')
        .set('Authorization', auth)
        .expect(400);
    });

    it('rechaza requests sin token con 401', async () => {
      await http().get('/products').expect(401);
    });

    it.each([UserRole.MESERO, UserRole.CAJERO])(
      'permite listar y consultar a %s',
      async (role) => {
        const created = await createProduct({ name: 'Latte' });
        const header = authHeader(module, { role });

        await http().get('/products').set('Authorization', header).expect(200);
        await http()
          .get(`/products/${created.id}`)
          .set('Authorization', header)
          .expect(200);
      },
    );
  });

  describe('editar', () => {
    it('edita los campos y persiste', async () => {
      const created = await createProduct({ name: 'Latte' });

      const res = await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ name: 'Latte vainilla', description: 'Con vainilla' })
        .expect(200);

      expect(res.body).toMatchObject({
        name: 'Latte vainilla',
        description: 'Con vainilla',
        priceCents: 3000,
      });
    });

    it('registra el cambio de precio con quién lo hizo (AC-2.21)', async () => {
      const created = await createProduct({ name: 'Latte' });

      await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ priceCents: 3500 })
        .expect(200);

      const changes = await prisma.productPriceChange.findMany();
      expect(changes).toHaveLength(1);
      expect(changes[0]).toMatchObject({
        productId: created.id,
        oldPriceCents: 3000,
        newPriceCents: 3500,
        changedById: adminId,
      });
    });

    it('no registra historial si el precio no cambia (AC-7.2)', async () => {
      const created = await createProduct({ name: 'Latte' });

      await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ name: 'Latte grande', priceCents: 3000 })
        .expect(200);

      await expect(prisma.productPriceChange.count()).resolves.toBe(0);
    });

    it('responde 409 si el nombre ya existe y no deja historial', async () => {
      await createProduct({ name: 'Latte' });
      const mocha = await createProduct({ name: 'Mocha' });

      await http()
        .patch(`/products/${mocha.id}`)
        .set('Authorization', auth)
        .send({ name: 'latte', priceCents: 4000 })
        .expect(409);

      await expect(prisma.productPriceChange.count()).resolves.toBe(0);
      const persisted = await prisma.product.findUniqueOrThrow({
        where: { id: mocha.id },
      });
      expect(persisted).toMatchObject({ name: 'Mocha', priceCents: 3000 });
    });

    it('responde 404 si la categoría destino no existe', async () => {
      const created = await createProduct({ name: 'Latte' });

      await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ categoryId: NIL_UUID })
        .expect(404);
    });

    it('no permite cambiar la disponibilidad desde la edición', async () => {
      const created = await createProduct({ name: 'Latte' });

      await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ isAvailable: false })
        .expect(400);
    });

    it('responde 404 si el producto no existe', async () => {
      await http()
        .patch(`/products/${NIL_UUID}`)
        .set('Authorization', auth)
        .send({ name: 'Latte' })
        .expect(404);
    });

    it('responde 409 al editar un producto archivado (AC-2.12)', async () => {
      const created = await createProduct({ name: 'Latte' });
      await http()
        .post(`/products/${created.id}/archive`)
        .set('Authorization', auth)
        .expect(200);

      await http()
        .patch(`/products/${created.id}`)
        .set('Authorization', auth)
        .send({ name: 'Otro' })
        .expect(409);
    });

    it.each([UserRole.MESERO, UserRole.CAJERO])(
      'responde 403 a %s (AC-7.3)',
      async (role) => {
        const created = await createProduct({ name: 'Latte' });

        await http()
          .patch(`/products/${created.id}`)
          .set('Authorization', authHeader(module, { role }))
          .send({ priceCents: 100 })
          .expect(403);
      },
    );
  });

  describe('archivar y restaurar', () => {
    it('archiva, lo oculta de la lista y se puede restaurar (AC-2.5)', async () => {
      const created = await createProduct({ name: 'Latte' });

      const archived = await http()
        .post(`/products/${created.id}/archive`)
        .set('Authorization', auth)
        .expect(200);
      expect((archived.body as ProductBody).archivedAt).not.toBeNull();

      const restored = await http()
        .post(`/products/${created.id}/restore`)
        .set('Authorization', auth)
        .expect(200);
      expect((restored.body as ProductBody).archivedAt).toBeNull();

      const list = await http().get('/products').set('Authorization', auth);
      expect(list.body).toHaveLength(1);
    });

    it('archivar dos veces no falla', async () => {
      const created = await createProduct({ name: 'Latte' });

      await http()
        .post(`/products/${created.id}/archive`)
        .set('Authorization', auth)
        .expect(200);
      await http()
        .post(`/products/${created.id}/archive`)
        .set('Authorization', auth)
        .expect(200);
    });

    it('un archivado no bloquea el nombre: se puede crear otro igual', async () => {
      const old = await createProduct({ name: 'Latte' });
      await http()
        .post(`/products/${old.id}/archive`)
        .set('Authorization', auth)
        .expect(200);

      await createProduct({ name: 'Latte' });
    });

    it('responde 409 al restaurar si otro activo ya usa el nombre', async () => {
      const old = await createProduct({ name: 'Latte' });
      await http()
        .post(`/products/${old.id}/archive`)
        .set('Authorization', auth)
        .expect(200);
      await createProduct({ name: 'Latte' });

      await http()
        .post(`/products/${old.id}/restore`)
        .set('Authorization', auth)
        .expect(409);
    });

    it('responde 404 si el producto no existe', async () => {
      await http()
        .post(`/products/${NIL_UUID}/archive`)
        .set('Authorization', auth)
        .expect(404);
      await http()
        .post(`/products/${NIL_UUID}/restore`)
        .set('Authorization', auth)
        .expect(404);
    });

    it.each([UserRole.MESERO, UserRole.CAJERO])(
      'responde 403 a %s',
      async (role) => {
        const created = await createProduct({ name: 'Latte' });

        await http()
          .post(`/products/${created.id}/archive`)
          .set('Authorization', authHeader(module, { role }))
          .expect(403);
      },
    );
  });
});
