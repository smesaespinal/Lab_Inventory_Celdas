import Fuse from "fuse.js";

export interface InventoryItem {
  id: number;
  name: string;
  quantity: number;
  unit: string;
  location: string;
  category: string;
  description: string;
}

/**
 * Realiza una búsqueda difusa (Fuzzy Matching) en el inventario.
 * No utiliza IA, es puramente programático y local.
 */
export async function searchInventory(query: string, inventory: InventoryItem[]) {
  if (!query.trim()) return inventory;

  const options = {
    // Umbral de sensibilidad (0.0 = coincidencia perfecta, 1.0 = coincide con todo)
    // 0.35 equivale aproximadamente a un 65-70% de similitud.
    threshold: 0.35,
    // Indica si la búsqueda debe ser sensible a mayúsculas
    isCaseSensitive: false,
    // Campos en los que buscar
    keys: [
      { name: "name", weight: 2 },        // El nombre tiene más peso
      { name: "category", weight: 1 },
      { name: "location", weight: 1 },
      { name: "description", weight: 0.5 }
    ],
    // Permite encontrar coincidencias en cualquier parte de la cadena
    findAllMatches: true
  };

  const fuse = new Fuse(inventory, options);
  const results = fuse.search(query);

  // Devolvemos solo los ítems encontrados
  return results.map(result => result.item);
}
