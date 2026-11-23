import {
  isNameTaken,
  sameName,
} from '@shared/domain/ports/fake-repository.helpers';
import { Ingredient } from '../entities/ingredient.entity';
import { DuplicatedIngredientNameError } from '../errors/duplicated-ingredient.error';
import { IngredientRepository } from './ingredient.repository';

export class InMemoryIngredientRepository implements IngredientRepository {
  private readonly ingredients = new Map<string, Ingredient>();

  create(ingredient: Ingredient): Promise<void> {
    if (isNameTaken(this.ingredients.values(), ingredient.name)) {
      return Promise.reject(new DuplicatedIngredientNameError());
    }
    this.ingredients.set(ingredient.id, ingredient);
    return Promise.resolve();
  }

  findAll(): Promise<Ingredient[]> {
    return Promise.resolve([...this.ingredients.values()]);
  }

  findById(id: string): Promise<Ingredient | null> {
    return Promise.resolve(this.ingredients.get(id) ?? null);
  }

  findByName(name: string): Promise<Ingredient | null> {
    const ingredient = [...this.ingredients.values()].find((ingredient) =>
      sameName(ingredient.name, name),
    );
    return Promise.resolve(ingredient ?? null);
  }
}
