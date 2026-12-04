import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';

interface MacroTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface FriendProfile {
  id: string;
  name: string;
  role: 'owner' | 'friend';
  targets: MacroTargets;
  createdAt: string;
}

interface LoggedFood {
  id: string;
  foodId: string;
  name: string;
  qty: number;
  unit: string;
  servingLabel: string;
  meal: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  cal: number;
  pro: number;
  carb: number;
  fat: number;
  fiber: number;
  loggedAt: string;
}

interface CircleStore {
  circleName: string;
  lockEnabled: boolean;
  inviteCodeHash: string | null;
  inviteCodeSalt: string | null;
  sessionSecret: string;
  friends: FriendProfile[];
  // logs[friendId][dateKey] = LoggedFood[]
  logs: Record<string, Record<string, LoggedFood[]>>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'nutritrack-circle.json');
const DEFAULT_TARGETS: MacroTargets = {
  calories: 2000,
  protein: 112,
  carbs: 225,
  fat: 65,
};

function createDefaultStore(): CircleStore {
  return {
    circleName: 'NutriTrack Circle',
    lockEnabled: false,
    inviteCodeHash: null,
    inviteCodeSalt: null,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    friends: [
      {
        id: 'friend-owner',
        name: 'You',
        role: 'owner',
        targets: { ...DEFAULT_TARGETS },
        createdAt: new Date().toISOString(),
      },
    ],
    logs: {
      'friend-owner': {},
    },
  };
}

function loadStore(): CircleStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      const initial = createDefaultStore();
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CircleStore>;
    const fallback = createDefaultStore();
    return {
      circleName:
        typeof parsed.circleName === 'string' && parsed.circleName.trim()
          ? parsed.circleName.trim().slice(0, 60)
          : fallback.circleName,
      lockEnabled: Boolean(parsed.lockEnabled),
      inviteCodeHash: typeof parsed.inviteCodeHash === 'string' ? parsed.inviteCodeHash : null,
      inviteCodeSalt: typeof parsed.inviteCodeSalt === 'string' ? parsed.inviteCodeSalt : null,
      sessionSecret:
        typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
          ? parsed.sessionSecret
          : fallback.sessionSecret,
      friends:
        Array.isArray(parsed.friends) && parsed.friends.length > 0
          ? parsed.friends
          : fallback.friends,
      logs: parsed.logs && typeof parsed.logs === 'object' ? parsed.logs : {},
    };
  } catch {
    return createDefaultStore();
  }
}

let store: CircleStore = loadStore();

function saveStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function hashInviteCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function verifyInviteCode(code: string): boolean {
  if (!store.inviteCodeHash || !store.inviteCodeSalt) return false;
  const candidate = hashInviteCode(code, store.inviteCodeSalt);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(store.inviteCodeHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signToken(friendId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ friendId, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', store.sessionSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): { friendId: string } | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', store.sessionSecret)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      friendId?: string;
    };
    if (!decoded.friendId) return null;
    const exists = store.friends.some((f) => f.id === decoded.friendId);
    return exists ? { friendId: decoded.friendId } : null;
  } catch {
    return null;
  }
}

function getBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function computeStreak(friendLogs: Record<string, LoggedFood[]> | undefined, todayKey: string): number {
  if (!friendLogs) return 0;
  let streak = 0;
  const cursor = new Date(`${todayKey}T12:00:00`);
  if (Number.isNaN(cursor.getTime())) return 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(cursor);
    d.setDate(cursor.getDate() - i);
    const key = d.toLocaleDateString('en-CA');
    const entries = friendLogs[key];
    if (Array.isArray(entries) && entries.length > 0) {
      streak++;
    } else if (i > 0) {
      break;
    } else {
      // Allow streak to check yesterday if today isn't logged yet
      continue;
    }
  }
  return streak;
}

function buildPublicState(todayKey: string, sessionFriendId: string | null) {
  const requiresAuth = store.lockEnabled && Boolean(store.inviteCodeHash);
  const authenticated = !requiresAuth || Boolean(sessionFriendId);
  if (!authenticated) {
    return {
      circleName: store.circleName,
      lockEnabled: store.lockEnabled,
      hasInviteCode: Boolean(store.inviteCodeHash),
      requiresAuth: true,
      authenticated: false,
      activeFriendId: null,
      friends: [],
      summaries: [],
    };
  }

  const summaries = store.friends.map((f) => {
    const dayItems = store.logs[f.id]?.[todayKey] || [];
    const todayCalories = dayItems.reduce((acc, item) => acc + item.cal, 0);
    const todayProtein = Number(
      dayItems.reduce((acc, item) => acc + item.pro, 0).toFixed(1)
    );
    return {
      id: f.id,
      name: f.name,
      role: f.role,
      todayCalories,
      todayProtein,
      todayEntries: dayItems.length,
      calorieTarget: f.targets.calories,
      streak: computeStreak(store.logs[f.id], todayKey),
    };
  });

  return {
    circleName: store.circleName,
    lockEnabled: store.lockEnabled,
    hasInviteCode: Boolean(store.inviteCodeHash),
    requiresAuth,
    authenticated: true,
    activeFriendId: sessionFriendId || store.friends[0]?.id || null,
    friends: store.friends,
    summaries,
  };
}

function requireAccess(req: Request, res: Response, next: NextFunction) {
  const requiresAuth = store.lockEnabled && Boolean(store.inviteCodeHash);
  if (!requiresAuth) {
    next();
    return;
  }
  const verified = verifyToken(getBearerToken(req));
  if (!verified) {
    res.status(401).json({ error: 'Friends-only access code required.' });
    return;
  }
  next();
}

function isValidDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function sanitizeLoggedFood(raw: unknown): LoggedFood | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const meal = item.meal;
  if (
    meal !== 'Breakfast' &&
    meal !== 'Lunch' &&
    meal !== 'Dinner' &&
    meal !== 'Snacks'
  ) {
    return null;
  }
  const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
  const foodId = typeof item.foodId === 'string' ? item.foodId.trim().slice(0, 60) : '';
  const unit = typeof item.unit === 'string' ? item.unit.trim().slice(0, 20) : 'g';
  const servingLabel =
    typeof item.servingLabel === 'string' ? item.servingLabel.trim().slice(0, 40) : '';
  const id = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : crypto.randomUUID();
  const qty = Number(item.qty);
  const cal = Number(item.cal);
  const pro = Number(item.pro);
  const carb = Number(item.carb);
  const fat = Number(item.fat);
  const fiber = Number(item.fiber);

  if (
    !name ||
    !foodId ||
    !Number.isFinite(qty) ||
    qty <= 0 ||
    qty > 25000 ||
    !Number.isFinite(cal) ||
    cal < 0 ||
    cal > 25000
  ) {
    return null;
  }

  return {
    id,
    foodId,
    name,
    qty: Math.round(qty * 10) / 10,
    unit,
    servingLabel: servingLabel || `${qty}${unit}`,
    meal,
    cal: Math.round(cal),
    pro: Number.isFinite(pro) && pro >= 0 ? Number(pro.toFixed(1)) : 0,
    carb: Number.isFinite(carb) && carb >= 0 ? Number(carb.toFixed(1)) : 0,
    fat: Number.isFinite(fat) && fat >= 0 ? Number(fat.toFixed(1)) : 0,
    fiber: Number.isFinite(fiber) && fiber >= 0 ? Number(fiber.toFixed(1)) : 0,
    loggedAt:
      typeof item.loggedAt === 'string' ? item.loggedAt : new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/circle/status', (req, res) => {
    const todayKey =
      typeof req.query.today === 'string' && isValidDateKey(req.query.today)
        ? req.query.today
        : new Date().toLocaleDateString('en-CA');
    const verified = verifyToken(getBearerToken(req));
    res.json(buildPublicState(todayKey, verified?.friendId || null));
  });

  app.post('/api/circle/join', (req, res) => {
    const body = req.body as { name?: unknown; inviteCode?: unknown; today?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 40) : '';
    const inviteCode = typeof body?.inviteCode === 'string' ? body.inviteCode.trim() : '';
    const todayKey =
      typeof body?.today === 'string' && isValidDateKey(body.today)
        ? body.today
        : new Date().toLocaleDateString('en-CA');

    if (!name) {
      res.status(400).json({ error: 'Please enter your name from the Friends list.' });
      return;
    }

    if (store.lockEnabled && store.inviteCodeHash) {
      if (!inviteCode || !verifyInviteCode(inviteCode)) {
        res.status(403).json({ error: 'Incorrect friend invite code.' });
        return;
      }
    }

    const existing = store.friends.find(
      (f) => f.name.toLowerCase() === name.toLowerCase()
    );
    if (!existing) {
      res.status(403).json({
        error: `“${name}” is not on the approved friends list. Ask your circle owner to add your name.`,
      });
      return;
    }

    const token = signToken(existing.id);
    res.json({
      token,
      friend: existing,
      state: buildPublicState(todayKey, existing.id),
    });
  });

  app.post('/api/circle/settings', requireAccess, (req, res) => {
    const body = req.body as {
      circleName?: unknown;
      lockEnabled?: unknown;
      inviteCode?: unknown;
      today?: unknown;
    };
    const todayKey =
      typeof body?.today === 'string' && isValidDateKey(body.today)
        ? body.today
        : new Date().toLocaleDateString('en-CA');

    if (typeof body.circleName === 'string' && body.circleName.trim()) {
      store.circleName = body.circleName.trim().slice(0, 60);
    }

    if (typeof body.inviteCode === 'string' && body.inviteCode.trim().length > 0) {
      const code = body.inviteCode.trim();
      if (code.length < 4 || code.length > 40) {
        res
          .status(400)
          .json({ error: 'Invite code must be between 4 and 40 characters.' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      store.inviteCodeSalt = salt;
      store.inviteCodeHash = hashInviteCode(code, salt);
    }

    if (typeof body.lockEnabled === 'boolean') {
      if (body.lockEnabled && !store.inviteCodeHash) {
        res.status(400).json({
          error: 'Set a circle invite code before turning on the Friends-Only gate.',
        });
        return;
      }
      store.lockEnabled = body.lockEnabled;
    }

    saveStore();
    const verified = verifyToken(getBearerToken(req));
    const sessionFriendId = verified?.friendId || store.friends[0]?.id || null;
    const token = sessionFriendId ? signToken(sessionFriendId) : undefined;
    res.json({
      token,
      state: buildPublicState(todayKey, sessionFriendId),
    });
  });

  app.post('/api/circle/friends', requireAccess, (req, res) => {
    const body = req.body as { name?: unknown; today?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 40) : '';
    const todayKey =
      typeof body?.today === 'string' && isValidDateKey(body.today)
        ? body.today
        : new Date().toLocaleDateString('en-CA');

    if (!name) {
      res.status(400).json({ error: 'Enter a friend name to add.' });
      return;
    }
    if (store.friends.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: `${name} is already in your circle.` });
      return;
    }
    if (store.friends.length >= 25) {
      res.status(400).json({ error: 'Circle limit of 25 friends reached.' });
      return;
    }

    const newFriend: FriendProfile = {
      id: `friend-${crypto.randomBytes(5).toString('hex')}`,
      name,
      role: 'friend',
      targets: { ...DEFAULT_TARGETS },
      createdAt: new Date().toISOString(),
    };
    store.friends.push(newFriend);
    store.logs[newFriend.id] = {};
    saveStore();

    const verified = verifyToken(getBearerToken(req));
    res.json({
      friend: newFriend,
      state: buildPublicState(todayKey, verified?.friendId || store.friends[0]?.id || null),
    });
  });

  app.patch('/api/circle/friends/:friendId', requireAccess, (req, res) => {
    const { friendId } = req.params;
    const friend = store.friends.find((f) => f.id === friendId);
    if (!friend) {
      res.status(404).json({ error: 'Friend not found.' });
      return;
    }
    const body = req.body as {
      name?: unknown;
      targets?: Partial<MacroTargets>;
      today?: unknown;
    };
    const todayKey =
      typeof body?.today === 'string' && isValidDateKey(body.today)
        ? body.today
        : new Date().toLocaleDateString('en-CA');

    if (typeof body.name === 'string' && body.name.trim()) {
      const nextName = body.name.trim().slice(0, 40);
      const duplicate = store.friends.some(
        (f) => f.id !== friendId && f.name.toLowerCase() === nextName.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({ error: `${nextName} is already in your circle.` });
        return;
      }
      friend.name = nextName;
    }

    if (body.targets && typeof body.targets === 'object') {
      const calories = Number(body.targets.calories);
      const protein = Number(body.targets.protein);
      const carbs = Number(body.targets.carbs);
      const fat = Number(body.targets.fat);
      if (Number.isFinite(calories) && calories >= 800 && calories <= 8000) {
        friend.targets.calories = Math.round(calories);
      }
      if (Number.isFinite(protein) && protein >= 20 && protein <= 500) {
        friend.targets.protein = Math.round(protein);
      }
      if (Number.isFinite(carbs) && carbs >= 20 && carbs <= 900) {
        friend.targets.carbs = Math.round(carbs);
      }
      if (Number.isFinite(fat) && fat >= 15 && fat <= 350) {
        friend.targets.fat = Math.round(fat);
      }
    }

    saveStore();
    const verified = verifyToken(getBearerToken(req));
    res.json({
      friend,
      state: buildPublicState(todayKey, verified?.friendId || friendId),
    });
  });

  app.delete('/api/circle/friends/:friendId', requireAccess, (req, res) => {
    const { friendId } = req.params;
    const friend = store.friends.find((f) => f.id === friendId);
    if (!friend) {
      res.status(404).json({ error: 'Friend not found.' });
      return;
    }
    if (friend.role === 'owner' || store.friends.length <= 1) {
      res.status(400).json({ error: 'Cannot remove the circle owner profile.' });
      return;
    }
    store.friends = store.friends.filter((f) => f.id !== friendId);
    delete store.logs[friendId];
    saveStore();

    const todayKey =
      typeof req.query.today === 'string' && isValidDateKey(req.query.today)
        ? req.query.today
        : new Date().toLocaleDateString('en-CA');
    res.json({ state: buildPublicState(todayKey, store.friends[0]?.id || null) });
  });

  app.get('/api/logs/:friendId', requireAccess, (req, res) => {
    const { friendId } = req.params;
    if (!store.friends.some((f) => f.id === friendId)) {
      res.status(404).json({ error: 'Friend profile not found.' });
      return;
    }
    res.json({ logs: store.logs[friendId] || {} });
  });

  app.put('/api/logs/:friendId/:dateKey', requireAccess, (req, res) => {
    const { friendId, dateKey } = req.params;
    if (!store.friends.some((f) => f.id === friendId)) {
      res.status(404).json({ error: 'Friend profile not found.' });
      return;
    }
    if (!isValidDateKey(dateKey)) {
      res.status(400).json({ error: 'Invalid date key.' });
      return;
    }
    const rawItems = Array.isArray((req.body as { items?: unknown[] })?.items)
      ? (req.body as { items: unknown[] }).items
      : [];
    const sanitized = rawItems
      .slice(0, 100)
      .map(sanitizeLoggedFood)
      .filter((x): x is LoggedFood => x !== null);

    if (!store.logs[friendId]) {
      store.logs[friendId] = {};
    }
    store.logs[friendId][dateKey] = sanitized;
    saveStore();

    const todayKey =
      typeof req.query.today === 'string' && isValidDateKey(req.query.today)
        ? req.query.today
        : new Date().toLocaleDateString('en-CA');
    const verified = verifyToken(getBearerToken(req));
    res.json({
      items: sanitized,
      state: buildPublicState(todayKey, verified?.friendId || friendId),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NutriTrack server listening on port ${port}`);
  });
}

startServer();
