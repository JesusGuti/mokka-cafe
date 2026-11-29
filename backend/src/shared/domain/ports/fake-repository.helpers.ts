interface Named {
  id: string;
  name: string;
}

export const sameName = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

export const isNameTaken = (
  items: Iterable<Named>,
  name: string,
  exceptId?: string,
) =>
  [...items].some((item) => item.id !== exceptId && sameName(item.name, name));
