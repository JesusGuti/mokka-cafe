export class DuplicatedProductNameError extends Error {
  constructor() {
    super('Ya existe un producto con ese nombre');
    this.name = 'DuplicatedProductNameError';
  }
}
