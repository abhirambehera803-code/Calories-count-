import { FOOD_DATABASE } from '../data/foods';
import { FoodDefinition, LoggedFood, MealType } from '../types/nutrition';

export interface ParseResult {
  food?: FoodDefinition;
  qty?: number;
  unit?: string;
  servingLabel?: string;
  cal?: number;
  pro?: number;
  carb?: number;
  fat?: number;
  fiber?: number;
  error?: string;
}

const COUNT_UNITS = new Set([
  'piece',
  'pieces',
  'pc',
  'pcs',
  'egg',
  'eggs',
  'slice',
  'slices',
  'scoop',
  'scoops',
  'roti',
  'rotis',
  'idli',
  'idlis',
]);

export function parseFoodEntry(raw: string): ParseResult {
  const cleaned = raw.toLowerCase().trim().replace(/,/g, '');
  if (!cleaned) {
    return { error: 'Type a food and quantity, like “100g paneer” or “2 eggs”.' };
  }

  const match = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(kg|g|ml|l|bowls?|pcs?|pieces?|eggs?|slices?|scoops?|rotis?|idlis?)?\s+(.+)$/
  );

  if (!match) {
    return {
      error: 'Please enter quantity first, like “100g paneer” or “2 eggs”.',
    };
  }

  let qty = Number(match[1]);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { error: 'Please enter a valid positive quantity.' };
  }

  let unit = (match[2] || '').toLowerCase();
  const nameQuery = match[3].trim();

  if (unit === 'kg') {
    qty *= 1000;
    unit = 'g';
  } else if (unit === 'l') {
    qty *= 1000;
    unit = 'ml';
  }

  // Match food by exact alias first, then prefix/substring
  let found: FoodDefinition | undefined = FOOD_DATABASE.find((f) =>
    f.aliases.some((alias) => alias === nameQuery)
  );

  if (!found) {
    const sorted = [...FOOD_DATABASE].sort(
      (a, b) =>
        Math.max(...b.aliases.map((x) => x.length)) -
        Math.max(...a.aliases.map((x) => x.length))
    );
    found = sorted.find((f) =>
      f.aliases.some(
        (alias) => nameQuery.startsWith(alias + ' ') || nameQuery.includes(alias)
      )
    );
  }

  if (!found) {
    return {
      error: `“${nameQuery}” isn't in the quick list yet. Try paneer, eggs, rice, tur dal, roti, chicken, banana, oats, or curd.`,
    };
  }

  let factor = qty;
  let displayUnit: string = found.baseUnit;
  let servingLabel = `${qty}${found.baseUnit}`;

  if (unit === 'bowl' || unit === 'bowls') {
    const bowlServing = found.servings.find((s) =>
      s.label.toLowerCase().includes('bowl')
    );
    if (bowlServing) {
      factor = qty * bowlServing.multiplierToBase;
      displayUnit = found.baseUnit;
      servingLabel = `${qty} bowl (${Math.round(factor)}${found.baseUnit})`;
    } else if (found.baseUnit === 'g' || found.baseUnit === 'ml') {
      factor = qty * 150;
      displayUnit = found.baseUnit;
      servingLabel = `${qty} bowl (${Math.round(factor)}${found.baseUnit})`;
    } else {
      return {
        error: `Please enter a count for ${found.name}, for example “2 ${found.aliases[0]}”.`,
      };
    }
  } else if (found.baseUnit === 'g' || found.baseUnit === 'ml') {
    if (COUNT_UNITS.has(unit)) {
      return {
        error: `For ${found.name}, enter the quantity in ${found.baseUnit} (e.g. “100${found.baseUnit} ${found.aliases[0]}”).`,
      };
    }
    if (unit && unit !== found.baseUnit) {
      return { error: `Please use ${found.baseUnit} for ${found.name}.` };
    }
    servingLabel = `${qty}${found.baseUnit}`;
  } else {
    if (unit === 'g' || unit === 'ml') {
      return {
        error: `Please enter a count for ${found.name}, for example “2 ${found.aliases[0]}”.`,
      };
    }
    servingLabel = `${qty} ${found.baseUnit}${qty === 1 ? '' : 's'}`;
  }

  return {
    food: found,
    qty: Math.round(factor * 10) / 10,
    unit: displayUnit,
    servingLabel,
    cal: Math.round(found.cal * factor),
    pro: Number((found.pro * factor).toFixed(1)),
    carb: Number((found.carb * factor).toFixed(1)),
    fat: Number((found.fat * factor).toFixed(1)),
    fiber: Number((found.fiber * factor).toFixed(1)),
  };
}

export function buildLoggedFood(
  food: FoodDefinition,
  baseQty: number,
  servingLabel: string,
  meal: MealType
): LoggedFood {
  return {
    id: `${food.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    foodId: food.id,
    name: food.name,
    qty: Math.round(baseQty * 10) / 10,
    unit: food.baseUnit,
    servingLabel,
    meal,
    cal: Math.round(food.cal * baseQty),
    pro: Number((food.pro * baseQty).toFixed(1)),
    carb: Number((food.carb * baseQty).toFixed(1)),
    fat: Number((food.fat * baseQty).toFixed(1)),
    fiber: Number((food.fiber * baseQty).toFixed(1)),
    loggedAt: new Date().toISOString(),
  };
}
