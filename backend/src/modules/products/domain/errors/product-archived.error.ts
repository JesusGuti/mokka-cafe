export class ProductArchivedError extends Error {
  constructor(id: string) {
    super(`El producto con id "${id}" está archivado`);
    this.name = 'ProductArchivedError';
  }
}
