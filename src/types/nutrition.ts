export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';

export type FoodCategory =
  | 'All'
  | 'Meals & Bowls'
  | 'Protein'
  | 'Grains & Breads'
  | 'Dairy'
  | 'Fruits & Veg'
  | 'Nuts & Extras';

export interface ServingOption {
  label: string;
  unit: string;
  multiplierToBase: number;
}

export interface FoodDefinition {
  id: string;
  name: string;
  aliases: string[];
  category: Exclude<FoodCategory, 'All'>;
  baseUnit: 'g' | 'ml' | 'piece' | 'slice' | 'scoop' | 'bowl';
  defaultQty: number;
  // Values per 1 baseUnit
  cal: number;
  pro: number;
  carb: number;
  fat: number;
  fiber: number;
  servings: ServingOption[];
  image?: string;
}

export interface LoggedFood {
  id: string;
  foodId: string;
  name: string;
  qty: number;
  unit: string;
  servingLabel: string;
  meal: MealType;
  cal: number;
  pro: number;
  carb: number;
  fat: number;
  fiber: number;
  loggedAt: string;
}

export interface MacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FriendProfile {
  id: string;
  name: string;
  role: 'owner' | 'friend';
  targets: MacroTargets;
  createdAt: string;
}

export interface FriendDailySummary {
  id: string;
  name: string;
  role: 'owner' | 'friend';
  todayCalories: number;
  todayProtein: number;
  todayEntries: number;
  calorieTarget: number;
  streak: number;
}

export interface CirclePublicState {
  circleName: string;
  lockEnabled: boolean;
  hasInviteCode: boolean;
  requiresAuth: boolean;
  authenticated: boolean;
  activeFriendId: string | null;
  friends: FriendProfile[];
  summaries: FriendDailySummary[];
}
