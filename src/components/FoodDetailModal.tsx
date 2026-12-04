import React, { useState } from 'react';
import { X, Utensils } from 'lucide-react';
import { FoodDefinition, MealType } from '../types/nutrition';

interface FoodDetailModalProps {
  food: FoodDefinition | null;
  defaultMeal: MealType;
  onClose: () => void;
  onAdd: (
    food: FoodDefinition,
    baseQty: number,
    servingLabel: string,
    meal: MealType
  ) => void;
}

const MEAL_OPTIONS: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export const FoodDetailModal: React.FC<FoodDetailModalProps> = ({
  food,
  defaultMeal,
  onClose,
  onAdd,
}) => {
  const [selectedServingIdx, setSelectedServingIdx] = useState(0);
  const [quantity, setQuantity] = useState<string>(() =>
    food
      ? food.servings[0]?.multiplierToBase === 1
        ? String(food.defaultQty)
        : '1'
      : '1'
  );
  const [meal, setMeal] = useState<MealType>(defaultMeal);
  const [imgFailed, setImgFailed] = useState(false);

  if (!food) return null;

  const activeServing = food.servings[selectedServingIdx] || food.servings[0];
  const numericQty = Math.max(0.1, Number(quantity) || 0);
  const totalBaseQty = numericQty * activeServing.multiplierToBase;

  const cal = Math.round(food.cal * totalBaseQty);
  const pro = Number((food.pro * totalBaseQty).toFixed(1));
  const carb = Number((food.carb * totalBaseQty).toFixed(1));
  const fat = Number((food.fat * totalBaseQty).toFixed(1));
  const fiber = Number((food.fiber * totalBaseQty).toFixed(1));

  const servingLabel =
    activeServing.multiplierToBase === 1
      ? `${numericQty}${food.baseUnit === 'g' || food.baseUnit === 'ml' ? food.baseUnit : ` ${food.baseUnit}`}`
      : `${numericQty} × ${activeServing.label}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#14241b]/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="food-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white border border-[#e2ebe3] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Image / Visual Header */}
        <div className="relative h-48 bg-[#e6f3d8] flex items-center justify-center shrink-0">
          {food.image && !imgFailed ? (
            <img
              src={food.image}
              alt={food.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-[#18794e]/80 gap-2">
              <div className="w-16 h-16 rounded-2xl bg-white/80 border border-[#cfe5d4] flex items-center justify-center">
                <Utensils className="w-7 h-7" />
              </div>
              <span className="text-xs font-medium text-[#355a45]">
                {food.category}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close food details"
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-white/90 text-[#14241b] border border-[#dce6de] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          <div>
            <p className="text-xs text-[#617168]">
              {food.category} <span aria-hidden="true">·</span> Per {servingLabel}
            </p>
            <h2
              id="food-detail-title"
              className="text-xl font-bold text-[#14241b] mt-1"
            >
              {food.name}
            </h2>
          </div>

          {/* 4-column macro highlight */}
          <div className="grid grid-cols-4 gap-2 text-center py-3 border-y border-[#e7efe8]">
            <div>
              <strong className="block text-base sm:text-lg font-bold text-[#14241b] tabular-nums">
                {cal}
              </strong>
              <span className="text-xs text-[#617168]">Calories</span>
            </div>
            <div>
              <strong className="block text-base sm:text-lg font-bold text-[#2b7bbb] tabular-nums">
                {carb}g
              </strong>
              <span className="text-xs text-[#617168]">Carbs</span>
            </div>
            <div>
              <strong className="block text-base sm:text-lg font-bold text-[#18794e] tabular-nums">
                {pro}g
              </strong>
              <span className="text-xs text-[#617168]">Protein</span>
            </div>
            <div>
              <strong className="block text-base sm:text-lg font-bold text-[#b85a12] tabular-nums">
                {fat}g
              </strong>
              <span className="text-xs text-[#617168]">Fat</span>
            </div>
          </div>

          {/* Quantity & Serving Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1.5">
                Quantity
              </span>
              <input
                type="number"
                min="0.25"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#dce7df] px-3.5 text-sm font-medium text-[#14241b] tabular-nums focus:outline-none focus:border-[#18794e]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1.5">
                Serving unit
              </span>
              <select
                value={selectedServingIdx}
                onChange={(e) => {
                  const nextIdx = Number(e.target.value);
                  setSelectedServingIdx(nextIdx);
                  const opt = food.servings[nextIdx];
                  if (opt && opt.multiplierToBase === 1) {
                    setQuantity(String(food.defaultQty));
                  } else {
                    setQuantity('1');
                  }
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#dce7df] bg-white px-3.5 text-sm font-medium text-[#14241b] focus:outline-none focus:border-[#18794e]"
              >
                {food.servings.map((s, idx) => (
                  <option key={s.label} value={idx}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Meal Selector */}
          <div>
            <span className="block text-xs font-medium text-[#617168] mb-1.5">
              Add to meal
            </span>
            <div className="grid grid-cols-4 gap-1.5 bg-[#f2f6f2] p-1 rounded-xl">
              {MEAL_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMeal(option)}
                  className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    meal === option
                      ? 'bg-white text-[#14241b] shadow-xs'
                      : 'text-[#617168] hover:text-[#14241b]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {/* Nutritional Facts Table */}
          <div className="pt-1">
            <h3 className="text-sm font-semibold text-[#14241b] mb-2">
              Nutritional Facts
            </h3>
            <dl className="divide-y divide-[#eef3ee] text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-[#617168]">Energy</dt>
                <dd className="font-medium text-[#14241b] tabular-nums">{cal} kcal</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#617168]">Protein</dt>
                <dd className="font-medium text-[#14241b] tabular-nums">{pro} g</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#617168]">Carbohydrates</dt>
                <dd className="font-medium text-[#14241b] tabular-nums">{carb} g</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#617168]">Total Fat</dt>
                <dd className="font-medium text-[#14241b] tabular-nums">{fat} g</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#617168]">Dietary Fiber</dt>
                <dd className="font-medium text-[#14241b] tabular-nums">{fiber} g</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 sm:px-6 border-t border-[#e7efe8] bg-white flex gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#dce7df] text-sm font-medium text-[#617168] hover:text-[#14241b] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onAdd(food, totalBaseQty, servingLabel, meal);
              onClose();
            }}
            className="flex-1 min-h-[44px] px-5 rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors cursor-pointer whitespace-nowrap"
          >
            Add to {meal} · {cal} kcal
          </button>
        </div>
      </div>
    </div>
  );
};
