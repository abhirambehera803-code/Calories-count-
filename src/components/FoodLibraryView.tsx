import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { FOOD_DATABASE } from '../data/foods';
import { FoodCategory, FoodDefinition, MealType } from '../types/nutrition';

interface FoodLibraryViewProps {
  selectedMeal: MealType;
  onSelectMeal: (meal: MealType) => void;
  onQuickAdd: (food: FoodDefinition, meal: MealType) => void;
  onInspectFood: (food: FoodDefinition) => void;
}

const CATEGORIES: FoodCategory[] = [
  'All',
  'Meals & Bowls',
  'Protein',
  'Grains & Breads',
  'Dairy',
  'Fruits & Veg',
  'Nuts & Extras',
];

const MEALS: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export const FoodLibraryView: React.FC<FoodLibraryViewProps> = ({
  selectedMeal,
  onSelectMeal,
  onQuickAdd,
  onInspectFood,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FoodCategory>('All');

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return FOOD_DATABASE.filter((food) => {
      if (category !== 'All' && food.category !== category) return false;
      if (!q) return true;
      return (
        food.name.toLowerCase().includes(q) ||
        food.aliases.some((a) => a.includes(q)) ||
        food.category.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#e2ebe3] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#14241b]">Food Library</h2>
            <p className="text-sm text-[#617168] mt-1">
              Search everyday meals, Indian staples, and protein sources to inspect macros or log in one click.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-[#f2f6f2] p-1 rounded-xl self-start md:self-auto">
            {MEALS.map((meal) => (
              <button
                key={meal}
                type="button"
                onClick={() => onSelectMeal(meal)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selectedMeal === meal
                    ? 'bg-white text-[#14241b] shadow-xs'
                    : 'text-[#617168] hover:text-[#14241b]'
                }`}
              >
                {meal}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Category Filters */}
        <div className="mt-5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#617168] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search paneer, tur dal, roti, chicken salad, oats..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#dce7df] text-sm text-[#14241b] placeholder:text-[#829087] focus:outline-none focus:border-[#18794e]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat
                    ? 'bg-[#18794e] text-white'
                    : 'bg-[#f2f6f2] text-[#455a4e] hover:bg-[#e5efe7]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product List */}
      <div className="bg-white border border-[#e2ebe3] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e7efe8] flex items-center justify-between">
          <span className="text-sm font-semibold text-[#14241b]">
            {filtered.length} food {filtered.length === 1 ? 'item' : 'items'}
          </span>
          <span className="text-xs text-[#617168]">
            Quick add logs to {selectedMeal}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-[#14241b]">
              No foods match “{search}”.
            </p>
            <p className="text-xs text-[#617168] mt-1">
              Clear your search or try a different category.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#eef3ee]">
            {filtered.map((food) => {
              const serving = food.servings[0];
              const baseQty =
                serving.multiplierToBase === 1
                  ? food.defaultQty
                  : serving.multiplierToBase;
              const cal = Math.round(food.cal * baseQty);
              const pro = (food.pro * baseQty).toFixed(1);
              const carb = (food.carb * baseQty).toFixed(1);
              const fat = (food.fat * baseQty).toFixed(1);
              const label =
                serving.multiplierToBase === 1
                  ? `${food.defaultQty} ${food.baseUnit}${food.defaultQty === 1 ? '' : 's'}`
                  : serving.label;

              return (
                <li
                  key={food.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#f8fbf8] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectFood(food)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-semibold text-[#14241b]">
                        {food.name}
                      </span>
                      <span className="text-xs text-[#617168]">{label}</span>
                    </div>
                    <p className="text-xs text-[#617168] mt-0.5 tabular-nums">
                      {food.category} <span aria-hidden="true">·</span> Protein {pro}g{' '}
                      <span aria-hidden="true">·</span> Carbs {carb}g{' '}
                      <span aria-hidden="true">·</span> Fat {fat}g
                    </p>
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-[#14241b] tabular-nums">
                      {cal} kcal
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickAdd(food, selectedMeal)}
                      aria-label={`Quick add ${food.name} to ${selectedMeal}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-[#e7f5ec] text-[#18794e] hover:bg-[#18794e] hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
