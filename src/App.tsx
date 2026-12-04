import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Plus,
  Search,
  TrendingUp,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { AccessGate } from './components/AccessGate';
import { CalorieGauge } from './components/CalorieGauge';
import { FoodDetailModal } from './components/FoodDetailModal';
import { FoodLibraryView } from './components/FoodLibraryView';
import { FriendsCircleView } from './components/FriendsCircleView';
import { ProgressView } from './components/ProgressView';
import { FOOD_DATABASE } from './data/foods';
import {
  CirclePublicState,
  FoodDefinition,
  LoggedFood,
  MacroTargets,
  MealType,
} from './types/nutrition';
import { buildLoggedFood, parseFoodEntry, ParseResult } from './utils/parseFood';

type ActiveTab = 'today' | 'foods' | 'progress' | 'friends';

const MEALS: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const QUICK_EXAMPLES = [
  '100g paneer',
  '2 eggs',
  '1 banana',
  '150g cooked rice',
  '1 bowl tur dal',
];
const QUICK_STAPLES_IDS = [
  'plain-cooked-rice',
  'tur-dal',
  'roti',
  'mixed-vegetables',
  'curd-rice',
  'grilled-chicken-salad',
];

const TOKEN_STORAGE_KEY = 'nutritrack-circle-token';
const ACTIVE_FRIEND_KEY = 'nutritrack-active-friend';
const LOCAL_LOGS_KEY = 'nutritrack-local-logs-v2';

function formatDateKey(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function buildWeekStrip(anchorDateKey: string) {
  const anchor = new Date(`${anchorDateKey}T12:00:00`);
  const dayOfWeek = anchor.getDay(); // 0 = Sun
  const sunday = new Date(anchor);
  sunday.setDate(anchor.getDate() - dayOfWeek);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return {
      key: formatDateKey(d),
      shortDay: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      weekday: d.toLocaleDateString(undefined, { weekday: 'short' }),
      dayNum: String(d.getDate()),
    };
  });
}

function readLocalLogs(friendId: string): Record<string, LoggedFood[]> {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Record<string, LoggedFood[]>>;
    return parsed[friendId] || {};
  } catch {
    return {};
  }
}

function writeLocalLogs(
  friendId: string,
  logs: Record<string, LoggedFood[]>
): void {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Record<string, Record<string, LoggedFood[]>>)
      : {};
    parsed[friendId] = logs;
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota issues
  }
}

export default function App() {
  const todayKey = formatDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [overviewMode, setOverviewMode] = useState<'today' | 'weekly'>('today');

  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [circle, setCircle] = useState<CirclePublicState | null>(null);
  const [loadingCircle, setLoadingCircle] = useState(true);
  const [activeFriendId, setActiveFriendId] = useState<string>(
    () => localStorage.getItem(ACTIVE_FRIEND_KEY) || 'friend-owner'
  );
  const [logsByDate, setLogsByDate] = useState<Record<string, LoggedFood[]>>({});

  // Quick Calculator state
  const [foodInput, setFoodInput] = useState('');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('Lunch');
  const [pendingParse, setPendingParse] = useState<ParseResult | null>(null);
  const [inspectFood, setInspectFood] = useState<FoodDefinition | null>(null);
  const [confirmClearDay, setConfirmClearDay] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const calculatorInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const authHeaders = useCallback(
    (overrideToken?: string | null): Record<string, string> => {
      const t = overrideToken !== undefined ? overrideToken : token;
      return t ? { Authorization: `Bearer ${t}` } : {};
    },
    [token]
  );

  const loadFriendLogs = useCallback(
    async (friendId: string, overrideToken?: string | null) => {
      const localFallback = readLocalLogs(friendId);
      setLogsByDate(localFallback);
      try {
        const res = await fetch(`/api/logs/${encodeURIComponent(friendId)}`, {
          headers: authHeaders(overrideToken),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            logs: Record<string, LoggedFood[]>;
          };
          setLogsByDate(data.logs || {});
          writeLocalLogs(friendId, data.logs || {});
        }
      } catch {
        // Keep local fallback if offline
      }
    },
    [authHeaders]
  );

  const fetchCircleStatus = useCallback(
    async (overrideToken?: string | null) => {
      setLoadingCircle(true);
      try {
        const res = await fetch(
          `/api/circle/status?today=${encodeURIComponent(todayKey)}`,
          { headers: authHeaders(overrideToken) }
        );
        if (res.ok) {
          const data = (await res.json()) as CirclePublicState;
          setCircle(data);
          if (data.authenticated) {
            const preferredId =
              data.friends.some((f) => f.id === activeFriendId)
                ? activeFriendId
                : data.activeFriendId || data.friends[0]?.id || 'friend-owner';
            setActiveFriendId(preferredId);
            localStorage.setItem(ACTIVE_FRIEND_KEY, preferredId);
            await loadFriendLogs(preferredId, overrideToken);
          }
        }
      } catch {
        // Offline / fallback state
        setCircle({
          circleName: 'NutriTrack Circle',
          lockEnabled: false,
          hasInviteCode: false,
          requiresAuth: false,
          authenticated: true,
          activeFriendId: 'friend-owner',
          friends: [
            {
              id: 'friend-owner',
              name: 'You',
              role: 'owner',
              targets: { calories: 2000, protein: 112, carbs: 225, fat: 65 },
              createdAt: new Date().toISOString(),
            },
          ],
          summaries: [],
        });
        setLogsByDate(readLocalLogs('friend-owner'));
      } finally {
        setLoadingCircle(false);
      }
    },
    [activeFriendId, authHeaders, loadFriendLogs, todayKey]
  );

  useEffect(() => {
    fetchCircleStatus();
  }, [fetchCircleStatus]);

  async function handleUnlock(name: string, inviteCode: string) {
    const res = await fetch('/api/circle/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, inviteCode, today: todayKey }),
    });
    const data = (await res.json()) as {
      error?: string;
      token?: string;
      friend?: { id: string };
      state?: CirclePublicState;
    };
    if (!res.ok || !data.token || !data.state) {
      throw new Error(data.error || 'Could not verify invite code.');
    }
    sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setToken(data.token);
    setCircle(data.state);
    const friendId = data.friend?.id || data.state.activeFriendId || 'friend-owner';
    setActiveFriendId(friendId);
    localStorage.setItem(ACTIVE_FRIEND_KEY, friendId);
    await loadFriendLogs(friendId, data.token);
  }

  async function persistDayItems(dateKey: string, nextItems: LoggedFood[]) {
    const nextLogs = { ...logsByDate, [dateKey]: nextItems };
    setLogsByDate(nextLogs);
    writeLocalLogs(activeFriendId, nextLogs);
    try {
      const res = await fetch(
        `/api/logs/${encodeURIComponent(activeFriendId)}/${encodeURIComponent(dateKey)}?today=${encodeURIComponent(todayKey)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({ items: nextItems }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { state?: CirclePublicState };
        if (data.state) setCircle(data.state);
      }
    } catch {
      // Saved locally
    }
  }

  async function handleLogFoodItem(
    food: FoodDefinition,
    baseQty: number,
    servingLabel: string,
    meal: MealType
  ) {
    const item = buildLoggedFood(food, baseQty, servingLabel, meal);
    const current = logsByDate[selectedDateKey] || [];
    await persistDayItems(selectedDateKey, [...current, item]);
    showToast(`Added ${food.name} to ${meal}`);
  }

  function handleCalculate(overrideText?: string) {
    const text = overrideText !== undefined ? overrideText : foodInput;
    const res = parseFoodEntry(text);
    if (res.error) {
      setPendingParse(null);
      showToast(res.error);
      return;
    }
    setPendingParse(res);
  }

  async function handleConfirmPending() {
    if (!pendingParse?.food || !pendingParse.qty || !pendingParse.servingLabel) {
      return;
    }
    await handleLogFoodItem(
      pendingParse.food,
      pendingParse.qty,
      pendingParse.servingLabel,
      selectedMeal
    );
    setPendingParse(null);
    setFoodInput('');
  }

  async function handleRemoveItem(itemId: string) {
    const current = logsByDate[selectedDateKey] || [];
    await persistDayItems(
      selectedDateKey,
      current.filter((x) => x.id !== itemId)
    );
    showToast('Removed food entry');
  }

  async function handleClearDay() {
    await persistDayItems(selectedDateKey, []);
    setConfirmClearDay(false);
    showToast('Cleared entries for selected day');
  }

  async function handleSelectFriend(friendId: string) {
    setActiveFriendId(friendId);
    localStorage.setItem(ACTIVE_FRIEND_KEY, friendId);
    await loadFriendLogs(friendId);
  }

  async function handleAddFriend(name: string) {
    const res = await fetch('/api/circle/friends', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ name, today: todayKey }),
    });
    const data = (await res.json()) as {
      error?: string;
      state?: CirclePublicState;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Could not add friend.');
    }
    setCircle(data.state);
  }

  async function handleRemoveFriend(friendId: string) {
    const res = await fetch(
      `/api/circle/friends/${encodeURIComponent(friendId)}?today=${encodeURIComponent(todayKey)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    const data = (await res.json()) as {
      error?: string;
      state?: CirclePublicState;
    };
    if (!res.ok || !data.state) {
      showToast(data.error || 'Could not remove friend.');
      return;
    }
    setCircle(data.state);
    if (activeFriendId === friendId && data.state.friends[0]) {
      await handleSelectFriend(data.state.friends[0].id);
    }
  }

  async function handleRenameFriend(friendId: string, name: string) {
    const res = await fetch(
      `/api/circle/friends/${encodeURIComponent(friendId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ name, today: todayKey }),
      }
    );
    const data = (await res.json()) as {
      error?: string;
      state?: CirclePublicState;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Could not update name.');
    }
    setCircle(data.state);
  }

  async function handleUpdateTargets(targets: MacroTargets) {
    const res = await fetch(
      `/api/circle/friends/${encodeURIComponent(activeFriendId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ targets, today: todayKey }),
      }
    );
    const data = (await res.json()) as {
      error?: string;
      state?: CirclePublicState;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Could not save targets.');
    }
    setCircle(data.state);
  }

  async function handleSaveCircleSettings(payload: {
    circleName?: string;
    inviteCode?: string;
    lockEnabled?: boolean;
  }) {
    const res = await fetch('/api/circle/settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ ...payload, today: todayKey }),
    });
    const data = (await res.json()) as {
      error?: string;
      token?: string;
      state?: CirclePublicState;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Could not update circle settings.');
    }
    if (data.token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setToken(data.token);
    }
    setCircle(data.state);
  }

  function handleLockNow() {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    fetchCircleStatus(null);
  }

  const weekDates = useMemo(() => buildWeekStrip(selectedDateKey), [selectedDateKey]);

  const activeFriend = useMemo(
    () =>
      circle?.friends.find((f) => f.id === activeFriendId) ||
      circle?.friends[0] || {
        id: 'friend-owner',
        name: 'You',
        role: 'owner' as const,
        targets: { calories: 2000, protein: 112, carbs: 225, fat: 65 },
        createdAt: '',
      },
    [activeFriendId, circle]
  );

  const dayItems = logsByDate[selectedDateKey] || [];
  const totalCal = dayItems.reduce((s, x) => s + x.cal, 0);
  const totalPro = Number(dayItems.reduce((s, x) => s + x.pro, 0).toFixed(1));
  const totalCarb = Number(dayItems.reduce((s, x) => s + x.carb, 0).toFixed(1));
  const totalFat = Number(dayItems.reduce((s, x) => s + x.fat, 0).toFixed(1));

  const selectedDateFormatted = useMemo(() => {
    const d = new Date(`${selectedDateKey}T12:00:00`);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [selectedDateKey]);

  const quickStaples = useMemo(
    () =>
      QUICK_STAPLES_IDS.map((id) =>
        FOOD_DATABASE.find((f) => f.id === id)
      ).filter((f): f is FoodDefinition => Boolean(f)),
    []
  );

  if (loadingCircle && !circle) {
    return (
      <div className="min-h-screen bg-[#f4f7f4] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-[#617168]">
          Loading NutriTrack...
        </div>
      </div>
    );
  }

  if (circle && circle.requiresAuth && !circle.authenticated) {
    return (
      <AccessGate circleName={circle.circleName} onUnlock={handleUnlock} />
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7f4] text-[#14241b] pb-24 md:pb-14">
      {/* Desktop & Mobile Top Navigation (Strict 3-Zone Contract on Desktop) */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#e2ebe3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="text-lg sm:text-xl font-extrabold tracking-tight text-[#14241b] whitespace-nowrap shrink-0 cursor-pointer"
          >
            NutriTrack
          </button>

          {/* Zone 2: 4 single-line nav links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'today'
                  ? 'border-[#18794e] text-[#14241b] font-semibold'
                  : 'border-transparent text-[#617168] hover:text-[#14241b]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('foods')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'foods'
                  ? 'border-[#18794e] text-[#14241b] font-semibold'
                  : 'border-transparent text-[#617168] hover:text-[#14241b]'
              }`}
            >
              Food Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'progress'
                  ? 'border-[#18794e] text-[#14241b] font-semibold'
                  : 'border-transparent text-[#617168] hover:text-[#14241b]'
              }`}
            >
              Progress
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('friends')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'friends'
                  ? 'border-[#18794e] text-[#14241b] font-semibold'
                  : 'border-transparent text-[#617168] hover:text-[#14241b]'
              }`}
            >
              Friends
            </button>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('today');
                setTimeout(() => calculatorInputRef.current?.focus(), 60);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#18794e] text-white text-xs sm:text-sm font-semibold hover:bg-[#146541] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log Food
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {activeTab === 'today' && (
          <>
            {/* Greeting + Date + Today/Weekly Segmented Control */}
            <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[#617168]">
                  {selectedDateKey === todayKey ? 'Today' : 'Selected Day'}{' '}
                  <span aria-hidden="true">·</span> {selectedDateFormatted}{' '}
                  <span aria-hidden="true">·</span> {activeFriend.name}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14241b] mt-1 [text-wrap:balance]">
                  {getGreeting()}. Know your food.
                </h1>
              </div>

              <div className="flex items-center gap-1 bg-[#e8efe8] p-1 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setOverviewMode('today')}
                  className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    overviewMode === 'today'
                      ? 'bg-[#14241b] text-white'
                      : 'text-[#4e6156] hover:text-[#14241b]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOverviewMode('weekly');
                    setActiveTab('progress');
                  }}
                  className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    overviewMode === 'weekly'
                      ? 'bg-[#14241b] text-white'
                      : 'text-[#4e6156] hover:text-[#14241b]'
                  }`}
                >
                  Weekly
                </button>
              </div>
            </section>

            {/* 7-Day Interactive Calendar Strip */}
            <section
              aria-label="Week calendar selector"
              className="bg-white border border-[#e2ebe3] rounded-2xl p-2 sm:p-3 grid grid-cols-7 gap-1 sm:gap-2"
            >
              {weekDates.map((d) => {
                const isSelected = d.key === selectedDateKey;
                const hasItems = (logsByDate[d.key] || []).length > 0;
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setSelectedDateKey(d.key)}
                    className={`min-h-[56px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#14241b] text-white'
                        : 'text-[#4e6156] hover:bg-[#f2f6f2]'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-medium ${
                        isSelected ? 'text-[#d4e8d9]' : 'text-[#73847a]'
                      }`}
                    >
                      {d.shortDay}
                    </span>
                    <span className="text-sm font-bold tabular-nums">
                      {d.dayNum}
                    </span>
                    <span
                      className={`text-[10px] leading-none ${
                        isSelected
                          ? 'text-[#dff4b3]'
                          : hasItems
                            ? 'text-[#18794e]'
                            : 'text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      •
                    </span>
                  </button>
                );
              })}
            </section>

            {/* Hero Overview: Semicircular Calorie Gauge + 3 Macro Cards + Editorial Visual */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-8 bg-[#eff7e5] border border-[#d9ebc5] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 bg-white rounded-2xl p-4 sm:p-5 border border-[#e1ecdc]">
                    <CalorieGauge
                      eaten={totalCal}
                      target={activeFriend.targets.calories}
                    />
                  </div>

                  {/* 3 Macro Breakdown Cards */}
                  <div className="md:col-span-7 grid grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="bg-[#e8f3fb] border border-[#d2e6f5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
                      <span className="text-xs font-medium text-[#245985]">
                        Carbs
                      </span>
                      <div className="my-2.5">
                        <strong className="text-lg sm:text-xl font-bold text-[#14241b] tabular-nums block">
                          {totalCarb}g
                        </strong>
                        <span className="text-[11px] text-[#4c6f8c] tabular-nums">
                          / {activeFriend.targets.carbs}g
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/80 overflow-hidden">
                        <div
                          className="h-full bg-[#2b7bbb] rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min((totalCarb / Math.max(activeFriend.targets.carbs, 1)) * 100, 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="bg-[#dff4b3] border border-[#cde699] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
                      <span className="text-xs font-medium text-[#2c471b]">
                        Protein
                      </span>
                      <div className="my-2.5">
                        <strong className="text-lg sm:text-xl font-bold text-[#14241b] tabular-nums block">
                          {totalPro}g
                        </strong>
                        <span className="text-[11px] text-[#3a5c24] tabular-nums">
                          / {activeFriend.targets.protein}g
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/70 overflow-hidden">
                        <div
                          className="h-full bg-[#18794e] rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min((totalPro / Math.max(activeFriend.targets.protein, 1)) * 100, 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="bg-[#fdf0e0] border border-[#f5dfc1] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
                      <span className="text-xs font-medium text-[#8a4a12]">
                        Fats
                      </span>
                      <div className="my-2.5">
                        <strong className="text-lg sm:text-xl font-bold text-[#14241b] tabular-nums block">
                          {totalFat}g
                        </strong>
                        <span className="text-[11px] text-[#966130] tabular-nums">
                          / {activeFriend.targets.fat}g
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/80 overflow-hidden">
                        <div
                          className="h-full bg-[#d97724] rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min((totalFat / Math.max(activeFriend.targets.fat, 1)) * 100, 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Editorial Bowl Feature Card */}
              <div className="lg:col-span-4 relative rounded-2xl overflow-hidden border border-[#e2ebe3] bg-[#145d3d] min-h-[210px] flex flex-col justify-end">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_bowl_fresh_1796397679708.jpg"
                    alt="Fresh balanced nourish bowl with seared paneer and greens"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#145d3d] to-[#21875b]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d2217]/85 via-[#0d2217]/35 to-transparent" />
                <div className="relative z-10 p-5 text-white">
                  <p className="text-xs text-[#d8eee1]">
                    {dayItems.length}{' '}
                    {dayItems.length === 1 ? 'item logged' : 'items logged'}{' '}
                    <span aria-hidden="true">·</span> {circle?.circleName || 'Circle'}
                  </p>
                  <h2 className="text-lg font-bold mt-1 [text-wrap:balance]">
                    Eat well. Track simply.
                  </h2>
                </div>
              </div>
            </section>

            {/* Two-Column Core Workspace: Calculator & Quick Add + Today's Meals */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Natural-Language Calculator + Quick Add List */}
              <div className="lg:col-span-6 space-y-5">
                <div className="bg-white border border-[#e2ebe3] rounded-2xl p-5 sm:p-6">
                  <h2 className="text-base font-bold text-[#14241b]">
                    Add what you ate
                  </h2>
                  <p className="text-xs text-[#617168] mt-1">
                    Type a food and quantity, for example “100g paneer”, “2 eggs”, or “1 bowl tur dal”.
                  </p>

                  {/* Meal Slot Selector */}
                  <div className="grid grid-cols-4 gap-1 bg-[#f2f6f2] p-1 rounded-xl mt-4">
                    {MEALS.map((meal) => (
                      <button
                        key={meal}
                        type="button"
                        onClick={() => setSelectedMeal(meal)}
                        className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          selectedMeal === meal
                            ? 'bg-white text-[#14241b] shadow-xs'
                            : 'text-[#617168] hover:text-[#14241b]'
                        }`}
                      >
                        {meal}
                      </button>
                    ))}
                  </div>

                  {/* Input & Calculate */}
                  <div className="flex flex-col sm:flex-row gap-2.5 mt-3.5">
                    <input
                      ref={calculatorInputRef}
                      type="text"
                      value={foodInput}
                      onChange={(e) => setFoodInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCalculate();
                      }}
                      placeholder="e.g. 100g paneer, 1 banana, 2 roti"
                      autoComplete="off"
                      className="flex-1 min-w-0 min-h-[46px] rounded-xl border border-[#dce7df] px-3.5 text-sm text-[#14241b] placeholder:text-[#829087] focus:outline-none focus:border-[#18794e]"
                    />
                    <button
                      type="button"
                      onClick={() => handleCalculate()}
                      className="min-h-[46px] px-5 rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Calculate
                    </button>
                  </div>

                  {/* Quick-fill example buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {QUICK_EXAMPLES.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => {
                          setFoodInput(example);
                          handleCalculate(example);
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-[#f2f7f3] border border-[#e0ece3] text-xs font-medium text-[#2f5b42] hover:bg-[#e4f2e8] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {example}
                      </button>
                    ))}
                  </div>

                  {/* Calculated Result Preview */}
                  {pendingParse && pendingParse.food && (
                    <div className="mt-4 bg-[#f3faf5] border border-[#d6ebd9] rounded-xl p-4 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <strong className="text-sm font-bold text-[#14241b]">
                          {pendingParse.servingLabel} {pendingParse.food.name}
                        </strong>
                        <span className="text-xs text-[#617168]">
                          For {selectedMeal}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center bg-white rounded-lg p-2.5 border border-[#e5efe7]">
                        <div>
                          <strong className="block text-sm font-bold text-[#14241b] tabular-nums">
                            {pendingParse.cal}
                          </strong>
                          <span className="text-[11px] text-[#617168]">kcal</span>
                        </div>
                        <div>
                          <strong className="block text-sm font-bold text-[#18794e] tabular-nums">
                            {pendingParse.pro}g
                          </strong>
                          <span className="text-[11px] text-[#617168]">Protein</span>
                        </div>
                        <div>
                          <strong className="block text-sm font-bold text-[#2b7bbb] tabular-nums">
                            {pendingParse.carb}g
                          </strong>
                          <span className="text-[11px] text-[#617168]">Carbs</span>
                        </div>
                        <div>
                          <strong className="block text-sm font-bold text-[#b85a12] tabular-nums">
                            {pendingParse.fat}g
                          </strong>
                          <span className="text-[11px] text-[#617168]">Fat</span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleConfirmPending}
                          className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#18794e] text-white text-xs sm:text-sm font-semibold hover:bg-[#146541] transition-colors cursor-pointer"
                        >
                          Add to {selectedMeal}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingParse(null)}
                          className="min-h-[42px] px-4 rounded-xl bg-white border border-[#cfe4d5] text-xs sm:text-sm font-medium text-[#18794e] hover:bg-[#f7fbf8] transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Add Staples (Inspired by Screenshot 2 Product List) */}
                <div className="bg-white border border-[#e2ebe3] rounded-2xl p-5 sm:p-6">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-base font-bold text-[#14241b]">
                        Quick Add
                      </h3>
                      <p className="text-xs text-[#617168] mt-0.5">
                        Tap a food to customize serving or + to add to {selectedMeal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('foods')}
                      className="text-xs font-semibold text-[#18794e] hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" /> Browse all
                    </button>
                  </div>

                  <ul className="divide-y divide-[#eef3ee]">
                    {quickStaples.map((food) => {
                      const serving = food.servings[0];
                      const baseQty =
                        serving.multiplierToBase === 1
                          ? food.defaultQty
                          : serving.multiplierToBase;
                      const cal = Math.round(food.cal * baseQty);
                      const servingText =
                        serving.multiplierToBase === 1
                          ? `${food.defaultQty} ${food.baseUnit}${food.defaultQty === 1 ? '' : 's'}`
                          : serving.label;

                      return (
                        <li
                          key={food.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => setInspectFood(food)}
                            className="flex-1 min-w-0 text-left cursor-pointer group"
                          >
                            <span className="text-sm font-semibold text-[#14241b] group-hover:text-[#18794e] transition-colors block truncate">
                              {food.name}
                            </span>
                            <span className="text-xs text-[#617168] tabular-nums">
                              {servingText} <span aria-hidden="true">·</span>{' '}
                              Protein {(food.pro * baseQty).toFixed(1)}g
                            </span>
                          </button>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-xs sm:text-sm font-semibold text-[#14241b] tabular-nums">
                              {cal} cal
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleLogFoodItem(
                                  food,
                                  baseQty,
                                  servingText,
                                  selectedMeal
                                )
                              }
                              aria-label={`Add ${food.name} to ${selectedMeal}`}
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#e7f5ec] text-[#18794e] hover:bg-[#18794e] hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              {/* Right Column: Today's Meals Log Grouped by Meal */}
              <div className="lg:col-span-6 bg-white border border-[#e2ebe3] rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#eef3ee]">
                  <div>
                    <h2 className="text-base font-bold text-[#14241b]">
                      {selectedDateKey === todayKey
                        ? "Today's Meals"
                        : `Meals for ${selectedDateFormatted}`}
                    </h2>
                    <p className="text-xs text-[#617168] mt-0.5 tabular-nums">
                      {totalCal.toLocaleString()} kcal{' '}
                      <span aria-hidden="true">·</span> {totalPro}g protein{' '}
                      <span aria-hidden="true">·</span> {dayItems.length}{' '}
                      {dayItems.length === 1 ? 'entry' : 'entries'}
                    </p>
                  </div>

                  {dayItems.length > 0 && (
                    <div>
                      {confirmClearDay ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleClearDay}
                            className="min-h-[36px] px-3 rounded-lg bg-[#b85a12] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearDay(false)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-[#dce7df] text-xs text-[#617168] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearDay(true)}
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#9a6250] hover:bg-[#fdf1ea] transition-colors cursor-pointer"
                        >
                          Clear day
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {dayItems.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#eff7e5] text-[#18794e] mx-auto flex items-center justify-center">
                      <Utensils className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#14241b]">
                        No meals logged for this day yet
                      </p>
                      <p className="text-xs text-[#617168] mt-1 max-w-xs mx-auto">
                        Calculate a food item on the left or pick from Quick Add to start tracking your macros.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => calculatorInputRef.current?.focus()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#e7f5ec] text-[#18794e] text-xs font-semibold hover:bg-[#d8eedf] transition-colors cursor-pointer"
                    >
                      Log First Entry
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#eef3ee]">
                    {MEALS.map((meal) => {
                      const items = dayItems.filter((x) => x.meal === meal);
                      const mealCal = items.reduce((s, x) => s + x.cal, 0);
                      const suggestedShare = Math.round(
                        activeFriend.targets.calories *
                          (meal === 'Breakfast'
                            ? 0.28
                            : meal === 'Lunch'
                              ? 0.34
                              : meal === 'Dinner'
                                ? 0.28
                                : 0.1)
                      );

                      return (
                        <div key={meal} className="py-4 first:pt-4 last:pb-0">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-baseline gap-2">
                              <h3 className="text-sm font-bold text-[#14241b]">
                                {meal}
                              </h3>
                              <span className="text-xs text-[#617168] tabular-nums">
                                {mealCal} of {suggestedShare} kcal
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMeal(meal);
                                calculatorInputRef.current?.focus();
                              }}
                              aria-label={`Add food to ${meal}`}
                              className="min-h-[36px] min-w-[36px] rounded-lg text-[#18794e] hover:bg-[#e7f5ec] transition-colors flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>

                          {items.length === 0 ? (
                            <p className="text-xs text-[#829087] py-1">
                              Nothing logged for {meal.toLowerCase()} yet.
                            </p>
                          ) : (
                            <ul className="space-y-2 mt-2">
                              {items.map((item) => (
                                <li
                                  key={item.id}
                                  className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-[#f8fbf8]"
                                >
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[#14241b] truncate">
                                      {item.name}{' '}
                                      <span className="font-normal text-[#617168]">
                                        · {item.servingLabel}
                                      </span>
                                    </div>
                                    <div className="text-xs text-[#617168] tabular-nums mt-0.5">
                                      Protein {item.pro}g{' '}
                                      <span aria-hidden="true">·</span> Carbs{' '}
                                      {item.carb}g{' '}
                                      <span aria-hidden="true">·</span> Fat{' '}
                                      {item.fat}g
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-sm font-semibold text-[#14241b] tabular-nums">
                                      {item.cal} kcal
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveItem(item.id)}
                                      aria-label={`Remove ${item.name}`}
                                      className="min-h-[36px] min-w-[36px] rounded-lg text-[#829087] hover:text-[#b85a12] hover:bg-[#fdf1ea] transition-colors flex items-center justify-center cursor-pointer"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'foods' && (
          <FoodLibraryView
            selectedMeal={selectedMeal}
            onSelectMeal={setSelectedMeal}
            onQuickAdd={(food, meal) => {
              const serving = food.servings[0];
              const baseQty =
                serving.multiplierToBase === 1
                  ? food.defaultQty
                  : serving.multiplierToBase;
              const label =
                serving.multiplierToBase === 1
                  ? `${food.defaultQty} ${food.baseUnit}${food.defaultQty === 1 ? '' : 's'}`
                  : serving.label;
              handleLogFoodItem(food, baseQty, label, meal);
            }}
            onInspectFood={(food) => setInspectFood(food)}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            activeFriendName={activeFriend.name}
            targets={activeFriend.targets}
            logsByDate={logsByDate}
            weekDates={weekDates}
            selectedDateKey={selectedDateKey}
            onUpdateTargets={handleUpdateTargets}
          />
        )}

        {activeTab === 'friends' && circle && (
          <FriendsCircleView
            circle={circle}
            activeFriendId={activeFriendId}
            onSelectFriend={handleSelectFriend}
            onAddFriend={handleAddFriend}
            onRemoveFriend={handleRemoveFriend}
            onRenameFriend={handleRenameFriend}
            onSaveCircleSettings={handleSaveCircleSettings}
            onLockNow={handleLockNow}
          />
        )}

        <footer className="pt-4 border-t border-[#e2ebe3] text-xs text-[#617168] leading-relaxed">
          Nutrition values are estimates and can vary by brand, recipe, cooking method, and portion size. NutriTrack is for general food awareness, not medical advice.
        </footer>
      </main>

      {/* Mobile Bottom Thumb-Zone Tab Bar (aggregate sticky height well below 15%) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#e2ebe3] grid grid-cols-4 h-16"
      >
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'today' ? 'text-[#18794e]' : 'text-[#617168]'
          }`}
        >
          <Calendar className="w-5 h-5" />
          <span>Today</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('foods')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'foods' ? 'text-[#18794e]' : 'text-[#617168]'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>Foods</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('progress')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'progress' ? 'text-[#18794e]' : 'text-[#617168]'
          }`}
        >
          <TrendingUp className="w-5 h-5" />
          <span>Progress</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('friends')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'friends' ? 'text-[#18794e]' : 'text-[#617168]'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Friends</span>
        </button>
      </nav>

      {/* Food Detail Modal */}
      {inspectFood && (
        <FoodDetailModal
          food={inspectFood}
          defaultMeal={selectedMeal}
          onClose={() => setInspectFood(null)}
          onAdd={handleLogFoodItem}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#14241b] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
