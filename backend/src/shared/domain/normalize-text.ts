/** Minúsculas y sin acentos, para comparar/buscar texto ("cafe" encuentra "Café"). */
export const normalizeText = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
