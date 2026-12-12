import 'dotenv/config';
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MongoClient } from 'mongodb';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3001);
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB;
const initialOwnerEmail = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
const initialOwnerSetupToken = process.env.INITIAL_OWNER_SETUP_TOKEN;
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const passwordResetDurationMs = 60 * 60 * 1000;
const aiTutorRateWindowMs = 60 * 1000;
const aiTutorRequestsPerWindow = 10;
const scrypt = promisify(scryptCallback);
const authAttempts = new Map();
let database;

const collectionFields = {
  subjects: ['name', 'description', 'color', 'icon', 'pinned', 'archived', 'sort_order', 'created_at', 'updated_at'],
  topics: ['subject_id', 'name', 'description', 'needs_revision', 'sort_order', 'created_at', 'updated_at'],
  entries: ['subject_id', 'topic_id', 'title', 'notes', 'duration', 'mood', 'difficulty', 'confidence', 'needs_revision', 'tags', 'studied_at', 'created_at', 'updated_at'],
  goals: ['title', 'description', 'type', 'status', 'target_date', 'subject_id', 'topic_id', 'target_value', 'current_value', 'milestones', 'created_at', 'updated_at'],
  learning_entries: ['date', 'subject', 'topic', 'description', 'created_at', 'updated_at', 'tags', 'modified_at', 'difficulty', 'review_count', 'last_reviewed'],
  learning_goals: ['subject', 'goal_description', 'target_entries', 'current_entries', 'target_date', 'status', 'created_at', 'updated_at'],
  review_items: ['entry_id', 'review_due_date', 'interval_days', 'ease_factor', 'review_count', 'last_reviewed_at', 'created_at', 'updated_at'],
  psc_exams: ['exam_name', 'exam_code', 'description', 'exam_type', 'notification_date', 'exam_date', 'created_at'],
  psc_subjects: ['exam_id', 'subject_name', 'subject_code', 'marks', 'created_at'],
  psc_syllabus_topics: ['subject_id', 'topic_name', 'description', 'created_at'],
  achievements: ['key', 'title', 'description', 'icon_name', 'category', 'threshold', 'unlocked_at', 'progress', 'progress_target', 'created_at', 'updated_at'],
  study_schedules: ['day_of_week', 'subject', 'topic', 'start_time', 'duration_minutes', 'color', 'is_recurring', 'created_at', 'updated_at'],
  study_sessions: ['schedule_id', 'session_date', 'subject', 'topic', 'start_time', 'duration_minutes', 'notes', 'completed', 'created_at'],
  subject_mastery: ['subject', 'proficiency', 'total_study_time', 'total_sessions', 'avg_difficulty', 'last_studied', 'streak_days', 'created_at', 'updated_at'],
  focus_sessions: ['subject', 'topic', 'duration_minutes', 'started_at', 'completed', 'notes'],
  chat_messages: ['role', 'content', 'context_subject', 'context_topic', 'context_entry_ids', 'created_at'],
};
const subjectCollections = new Set([
  'learning_entries',
  'learning_goals',
  'study_schedules',
  'study_sessions',
  'subject_mastery',
  'focus_sessions',
]);

const seededAchievements = [
  ['first_entry', 'First Steps', 'Log your very first learning entry', 'Footprints', 'milestone', 1],
  ['entries_10', 'Getting Started', 'Log 10 learning entries', 'BookOpen', 'volume', 10],
  ['entries_50', 'Knowledge Seeker', 'Log 50 learning entries', 'GraduationCap', 'volume', 50],
  ['entries_100', 'Century Scholar', 'Log 100 learning entries', 'Award', 'volume', 100],
  ['streak_3', 'Building Momentum', 'Maintain a 3-day study streak', 'Flame', 'streak', 3],
  ['streak_7', 'Week Warrior', 'Maintain a 7-day study streak', 'Zap', 'streak', 7],
  ['streak_30', 'Monthly Master', 'Maintain a 30-day study streak', 'Crown', 'streak', 30],
  ['subjects_5', 'Polymath', 'Study 5 different subjects', 'Layers', 'mastery', 5],
  ['subjects_10', 'Renaissance Mind', 'Study 10 different subjects', 'Sparkles', 'mastery', 10],
  ['focus_session', 'Deep Work', 'Complete a focus session', 'Target', 'consistency', 1],
  ['focus_10', 'Focus Expert', 'Complete 10 focus sessions', 'Crosshair', 'consistency', 10],
  ['review_10', 'Active Reviewer', 'Complete 10 spaced reviews', 'RefreshCw', 'consistency', 10],
  ['goal_complete', 'Goal Achiever', 'Complete your first learning goal', 'Flag', 'milestone', 1],
  ['difficulty_5', 'Challenge Accepted', 'Study something rated difficulty 5', 'Sword', 'mastery', 1],
  ['week_full', 'Perfect Week', 'Study every day for a full week', 'CalendarCheck', 'consistency', 7],
].map(([key, title, description, icon_name, category, threshold]) => ({
  id: randomUUID(),
  key,
  title,
  description,
  icon_name,
  category,
  threshold,
  progress: 0,
  progress_target: threshold,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}));

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; " +
      "object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'",
    );
  }
  next();
});
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.path !== '/health' && !database) {
    return res.status(503).json({
      error: 'Database unavailable. Check MongoDB Atlas network access and server configuration.',
    });
  }
  next();
});
app.use(express.json({ limit: '1mb' }));

function getCollection(req, res, next) {
  if (!Object.hasOwn(collectionFields, req.params.collection)) {
    return res.status(404).json({ error: 'Unknown collection' });
  }
  req.collection = database.collection(req.params.collection);
  req.allowedFields = new Set(collectionFields[req.params.collection]);
  next();
}

function sanitizeDocument(input, allowedFields, { updating = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Request body must be an object');
  }
  const document = {};
  for (const [field, value] of Object.entries(input)) {
    if (!allowedFields.has(field) || field === 'id' || field === '_id') {
      throw new Error(`Unsupported field: ${field}`);
    }
    document[field] = value;
  }
  if (!updating && !Object.keys(document).length) throw new Error('Document cannot be empty');
  return document;
}

function buildFilter(rawFilters, allowedFields) {
  if (!rawFilters) return {};
  let filters;
  try {
    filters = JSON.parse(rawFilters);
  } catch {
    throw new Error('Invalid filters parameter');
  }
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) {
    throw new Error('Filters must be an object');
  }

  const query = {};
  for (const [field, rawRule] of Object.entries(filters)) {
    if (!allowedFields.has(field)) throw new Error(`Unsupported filter field: ${field}`);
    const rule = rawRule && typeof rawRule === 'object' && !Array.isArray(rawRule)
      ? rawRule
      : { equals: rawRule };
    const conditions = {};
    for (const [operator, value] of Object.entries(rule)) {
      if (operator === 'equals') conditions.$eq = value;
      else if (operator === 'gte') conditions.$gte = value;
      else if (operator === 'lte') conditions.$lte = value;
      else if (operator === 'contains' && typeof value === 'string') {
        conditions.$regex = escapeRegex(value);
        conditions.$options = 'i';
      } else {
        throw new Error(`Unsupported filter operator: ${operator}`);
      }
    }
    if (Object.keys(conditions).length === 1 && '$eq' in conditions) {
      query[field] = conditions.$eq;
    } else {
      query[field] = conditions;
    }
  }
  return query;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ensureSubject(name, userId, now = new Date().toISOString()) {
  const normalizedName = name?.trim();
  if (!normalizedName) return;

  await database.collection('subjects').updateOne(
    { user_id: userId, name: { $regex: `^${escapeRegex(normalizedName)}$`, $options: 'i' } },
    {
      $setOnInsert: {
        id: randomUUID(),
        user_id: userId,
        name: normalizedName,
        created_at: now,
        updated_at: now,
      },
    },
    { upsert: true },
  );
}

function parseSort(rawSort, allowedFields) {
  if (!rawSort) return { created_at: -1 };
  const sort = {};
  for (const part of rawSort.split(',')) {
    const [field, direction] = part.split(':');
    if (!allowedFields.has(field) || !['asc', 'desc'].includes(direction)) {
      throw new Error('Invalid sort parameter');
    }
    sort[field] = direction === 'asc' ? 1 : -1;
  }
  return sort;
}

function sendError(res, error) {
  if (error.message.startsWith('Unsupported') || error.message.startsWith('Invalid') ||
      error.message.startsWith('Filters') || error.message.startsWith('Request body') ||
      error.message.startsWith('Document') || error.message.startsWith('Subject name')) {
    return res.status(400).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function hashPasswordResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function getPasswordResetConfiguration() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, APP_BASE_URL } = process.env;
  const port = Number(SMTP_PORT);
  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !SMTP_USER || !SMTP_PASSWORD || !MAIL_FROM || !APP_BASE_URL) {
    throw new Error('Password reset email is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, and APP_BASE_URL.');
  }

  const baseUrl = new URL(APP_BASE_URL);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);
  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash ||
      (process.env.NODE_ENV === 'production' ? baseUrl.protocol !== 'https:' :
        baseUrl.protocol !== 'https:' && !(baseUrl.protocol === 'http:' && localHost))) {
    throw new Error('APP_BASE_URL must be an HTTPS URL (HTTP is allowed only for localhost during development).');
  }

  return {
    host: SMTP_HOST,
    port,
    secure: port === 465,
    user: SMTP_USER,
    password: SMTP_PASSWORD,
    from: MAIL_FROM,
    baseUrl,
  };
}

async function sendPasswordResetEmail(email, token, config) {
  const resetUrl = new URL('/', config.baseUrl);
  resetUrl.hash = `reset=${token}`;
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    tls: { minVersion: 'TLSv1.2' },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  await transporter.sendMail({
    from: config.from,
    to: email,
    subject: 'Reset your Learning Tracker password',
    text: `Use this one-time link to reset your Learning Tracker password. It expires in one hour:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
  });
}

function getSessionToken(req) {
  const authorization = req.get('authorization') || '';
  const match = /^Bearer ([a-f0-9]{64})$/i.exec(authorization);
  return match?.[1] || null;
}

function clearLegacySessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `learning_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

function limitAuthAttempts(req, res, next) {
  const now = Date.now();
  const key = req.socket.remoteAddress || 'unknown';
  const recentAttempts = (authAttempts.get(key) || []).filter(time => now - time < 15 * 60 * 1000);
  if (recentAttempts.length >= 10) {
    return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  }
  recentAttempts.push(now);
  authAttempts.set(key, recentAttempts);
  next();
}

async function loadCurrentUser(req, _res, next) {
  try {
    const token = getSessionToken(req);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const session = await database.collection('auth_sessions').findOne({
        token_hash: hashSessionToken(token),
        expires_at: { $gt: new Date() },
      });
      if (session) {
        req.user = await database.collection('users').findOne(
          { id: session.user_id },
          { projection: { _id: 0, id: 1, email: 1, is_initial_owner: 1 } },
        );
      }
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  next();
}

function publicUser(user) {
  return { id: user.id, email: user.email };
}

async function createUserSession(user) {
  const token = randomBytes(32).toString('hex');
  await database.collection('auth_sessions').insertOne({
    token_hash: hashSessionToken(token),
    user_id: user.id,
    expires_at: new Date(Date.now() + sessionDurationMs),
  });
  return token;
}

async function consumeAiTutorQuota(userId) {
  const now = Date.now();
  const window = Math.floor(now / aiTutorRateWindowMs);
  const windowEndsAt = (window + 1) * aiTutorRateWindowMs;
  const id = `${userId}:${window}`;
  const rateLimits = database.collection('ai_tutor_rate_limits');
  const update = {
    $inc: { count: 1 },
    $setOnInsert: { expires_at: new Date(windowEndsAt + aiTutorRateWindowMs) },
  };
  let counter;
  try {
    counter = await rateLimits.findOneAndUpdate(
      { _id: id },
      update,
      { upsert: true, returnDocument: 'after' },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await rateLimits.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 } },
      { returnDocument: 'after' },
    );
  }
  if (!counter) throw new Error('Failed to record AI tutor rate limit');
  return {
    allowed: counter.count <= aiTutorRequestsPerWindow,
    retryAfterSeconds: Math.max(1, Math.ceil((windowEndsAt - now) / 1000)),
  };
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const [saltHex, hashHex] = storedHash.split(':');
  if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(hashHex)) {
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function seedAchievementsForUser(userId) {
  const collection = database.collection('achievements');
  const now = new Date().toISOString();
  for (const achievement of seededAchievements) {
    const { id, ...document } = achievement;
    await collection.updateOne(
      { user_id: userId, key: document.key },
      { $setOnInsert: { ...document, id, user_id: userId } },
      { upsert: true },
    );
  }
}

async function assignLegacyDataToInitialOwner(user) {
  if (!user?.is_initial_owner) return;
  for (const collectionName of Object.keys(collectionFields)) {
    await database.collection(collectionName).updateMany(
      { user_id: { $exists: false } },
      { $set: { user_id: user.id } },
    );
  }
  await seedAchievementsForUser(user.id);
}

app.get('/api/health', (_req, res) => res.json({
  status: database ? 'ok' : 'degraded',
  database: database ? 'connected' : 'disconnected',
}));

app.get('/api/auth/me', loadCurrentUser, (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user: publicUser(req.user) });
});

app.get('/api/auth/setup', async (_req, res) => {
  try {
    clearLegacySessionCookie(res);
    const requiresInitialSetup = await database.collection('users').countDocuments() === 0;
    res.json({ requiresInitialSetup });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/auth/forgot-password', limitAuthAttempts, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    const emailConfig = getPasswordResetConfiguration();
    const user = await database.collection('users').findOne({ email }, { projection: { id: 1, email: 1 } });
    if (user) {
      const resetTokens = database.collection('password_reset_tokens');
      const now = new Date();
      const recentRequest = await resetTokens.findOne({
        user_id: user.id,
        created_at: { $gt: new Date(now.getTime() - 60 * 1000) },
      });
      if (!recentRequest) {
        await resetTokens.deleteMany({ user_id: user.id });
        const token = randomBytes(32).toString('hex');
        await resetTokens.insertOne({
          token_hash: hashPasswordResetToken(token),
          user_id: user.id,
          created_at: now,
          expires_at: new Date(now.getTime() + passwordResetDurationMs),
        });
        try {
          await sendPasswordResetEmail(user.email, token, emailConfig);
        } catch (error) {
          await resetTokens.deleteOne({ token_hash: hashPasswordResetToken(token) });
          console.error('Password reset email delivery failed:', error);
        }
      }
    }

    res.json({ message: 'If an account exists for that email, a password reset link may be sent shortly.' });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/auth/reset-password', limitAuthAttempts, async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ error: 'This password reset link is invalid or expired.' });
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 12 and 128 characters.' });
    }

    const resetTokens = database.collection('password_reset_tokens');
    const reset = await resetTokens.findOneAndDelete({
      token_hash: hashPasswordResetToken(token),
      expires_at: { $gt: new Date() },
    });
    if (!reset) return res.status(400).json({ error: 'This password reset link is invalid or expired.' });

    const passwordHash = await hashPassword(password);
    await database.collection('auth_sessions').deleteMany({ user_id: reset.user_id });
    await resetTokens.deleteMany({ user_id: reset.user_id });
    const updatedUser = await database.collection('users').updateOne(
      { id: reset.user_id },
      { $set: { password_hash: passwordHash, password_updated_at: new Date().toISOString() } },
    );
    if (!updatedUser.matchedCount) {
      return res.status(400).json({ error: 'This password reset link is invalid or expired.' });
    }
    res.json({ message: 'Password updated. Sign in with your new password.' });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/auth/register', limitAuthAttempts, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body?.password;
    const setupToken = req.body?.setupToken;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 12 and 128 characters.' });
    }

    const users = database.collection('users');
    const isInitialOwner = await users.countDocuments() === 0;
    if (!isInitialOwner) {
      return res.status(403).json({ error: 'Account registration is disabled.' });
    }
    if (!initialOwnerEmail || !initialOwnerSetupToken || initialOwnerSetupToken.length < 32 ||
        initialOwnerSetupToken.length > 256) {
      return res.status(503).json({
        error: 'Initial account setup is not configured. Set INITIAL_OWNER_EMAIL and a 32-character INITIAL_OWNER_SETUP_TOKEN on the server.',
      });
    }
    const providedToken = typeof setupToken === 'string' && setupToken.length <= 256
      ? Buffer.from(setupToken)
      : Buffer.alloc(0);
    const expectedToken = Buffer.from(initialOwnerSetupToken);
    if (email !== initialOwnerEmail || providedToken.length !== expectedToken.length ||
        !timingSafeEqual(providedToken, expectedToken)) {
      return res.status(403).json({ error: 'Initial account setup details are incorrect.' });
    }

    const user = {
      id: randomUUID(),
      email,
      password_hash: await hashPassword(password),
      is_initial_owner: isInitialOwner,
      created_at: new Date().toISOString(),
    };
    try {
      await users.insertOne(user);
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'An account with that email already exists.' });
      throw error;
    }

    await assignLegacyDataToInitialOwner(user);
    const token = await createUserSession(user);
    res.status(201).json({ user: publicUser(user), token });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/auth/login', limitAuthAttempts, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body?.password;
    if (email.length > 254 || typeof password !== 'string' || password.length > 128) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = await database.collection('users').findOne({ email });
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.is_initial_owner) await assignLegacyDataToInitialOwner(user);
    const token = await createUserSession(user);
    res.json({ user: publicUser(user), token });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/auth/logout', loadCurrentUser, async (req, res) => {
  try {
    const token = getSessionToken(req);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      await database.collection('auth_sessions').deleteOne({ token_hash: hashSessionToken(token) });
    }
    res.json({ ok: true });
  } catch (error) {
    sendError(res, error);
  }
});

app.use('/api', loadCurrentUser, requireUser);

app.get('/api/:collection', getCollection, async (req, res) => {
  try {
    const filter = buildFilter(req.query.filters, req.allowedFields);
    filter.user_id = req.user.id;
    if (req.query.search) {
      if (req.params.collection !== 'learning_entries') {
        return res.status(400).json({ error: 'Search is not available for this collection' });
      }
      const search = escapeRegex(String(req.query.search).slice(0, 100));
      filter.$or = ['subject', 'topic', 'description'].map(field => ({
        [field]: { $regex: search, $options: 'i' },
      }));
    }
    const sort = parseSort(req.query.sort, req.allowedFields);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 500, 1), 1000);
    const documents = await req.collection.find(filter).sort(sort).limit(limit).toArray();
    res.json(documents.map(({ _id, user_id, ...document }) => document));
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai-tutor', handleAiTutor);

app.post('/api/:collection', getCollection, async (req, res) => {
  try {
    const input = req.body;
    const isBulk = Array.isArray(input);
    const inputs = isBulk ? input : [input];
    if (inputs.length > 1000) return res.status(400).json({ error: 'Too many documents' });

    const now = new Date().toISOString();
    const documents = inputs.map(item => {
      const document = sanitizeDocument(item, req.allowedFields);
      document.id = randomUUID();
      document.user_id = req.user.id;
      if (req.allowedFields.has('created_at') && !document.created_at) document.created_at = now;
      if (req.allowedFields.has('updated_at') && !document.updated_at) document.updated_at = now;
      if (req.params.collection === 'focus_sessions' && !document.started_at) document.started_at = now;
      if (req.params.collection === 'learning_entries') {
        document.description ??= '';
        document.difficulty ??= 3;
        document.review_count ??= 0;
        document.last_reviewed ??= null;
        document.tags ??= [];
        document.modified_at ??= now;
      }
      if (req.params.collection === 'learning_goals') {
        document.current_entries ??= 0;
        document.status ??= 'active';
        document.target_date ??= null;
      }
      if (req.params.collection === 'chat_messages') {
        document.context_subject ??= null;
        document.context_topic ??= null;
        document.context_entry_ids ??= [];
      }
      if (req.params.collection === 'subjects') {
        if (typeof document.name !== 'string' || !document.name.trim() || document.name.length > 100) {
          throw new Error('Subject name is required and must be 100 characters or fewer');
        }
        document.name = document.name.trim();
      }
      return document;
    });

    if (req.params.collection === 'subjects') {
      const names = documents.map(document => document.name);
      if (new Set(names.map(name => name.toLowerCase())).size !== names.length) {
        return res.status(409).json({ error: 'A subject with that name already exists' });
      }
      const duplicate = await req.collection.findOne({
        user_id: req.user.id,
        name: { $in: names.map(name => new RegExp(`^${escapeRegex(name)}$`, 'i')) },
      });
      if (duplicate) return res.status(409).json({ error: 'A subject with that name already exists' });
    }

    if (subjectCollections.has(req.params.collection)) {
      await Promise.all([...new Set(documents.map(document => document.subject).filter(Boolean))]
        .map(subject => ensureSubject(subject, req.user.id, now)));
    }

    await req.collection.insertMany(documents);
    const publicDocuments = documents.map(({ user_id, ...document }) => document);
    res.status(201).json(isBulk ? publicDocuments : publicDocuments[0]);
  } catch (error) {
    sendError(res, error);
  }
});

app.patch('/api/:collection/:id', getCollection, async (req, res) => {
  try {
    const changes = sanitizeDocument(req.body, req.allowedFields, { updating: true });
    if (!Object.keys(changes).length) return res.status(400).json({ error: 'No changes provided' });
    if (req.allowedFields.has('updated_at')) changes.updated_at = new Date().toISOString();
    if (req.params.collection === 'learning_entries') changes.modified_at = new Date().toISOString();

    const result = await req.collection.findOneAndUpdate(
      { id: req.params.id, user_id: req.user.id },
      { $set: changes },
      { returnDocument: 'after' },
    );
    if (!result) return res.status(404).json({ error: 'Document not found' });
    if (subjectCollections.has(req.params.collection) && changes.subject) {
      await ensureSubject(changes.subject, req.user.id);
    }
    const { _id, user_id, ...document } = result;
    res.json(document);
  } catch (error) {
    sendError(res, error);
  }
});

app.delete('/api/chat_messages', async (req, res) => {
  try {
    const result = await database.collection('chat_messages').deleteMany({ user_id: req.user.id });
    res.json({ deletedCount: result.deletedCount });
  } catch (error) {
    sendError(res, error);
  }
});

app.delete('/api/:collection/:id', getCollection, async (req, res) => {
  try {
    if (req.params.collection === 'subjects') {
      const subject = await req.collection.findOne({ id: req.params.id, user_id: req.user.id });
      if (!subject) return res.status(404).json({ error: 'Document not found' });

      const entry = await database.collection('learning_entries').findOne({
        user_id: req.user.id,
        subject: { $regex: `^\\s*${escapeRegex(subject.name.trim())}\\s*$`, $options: 'i' },
      });
      if (entry) {
        return res.status(409).json({ error: 'Cannot delete a subject that has learning entries' });
      }
    }

    const result = await req.collection.deleteOne({ id: req.params.id, user_id: req.user.id });
    if (!result.deletedCount) return res.status(404).json({ error: 'Document not found' });
    res.status(204).end();
  } catch (error) {
    sendError(res, error);
  }
});

async function handleAiTutor(req, res) {
  try {
    const { messages, contextSubject, contextTopic, contextEntryIds } = req.body;
    if (!Array.isArray(messages) || messages.length > 100 ||
        messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
          typeof message.content !== 'string' || message.content.length > 10000)) {
      return res.status(400).json({ error: 'Invalid conversation messages' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) return res.status(503).json({ error: 'AI service is not configured. Set GEMINI_API_KEY on the server.' });

    const quota = await consumeAiTutorQuota(req.user.id);
    if (!quota.allowed) {
      res.setHeader('Retry-After', String(quota.retryAfterSeconds));
      return res.status(429).json({ error: 'AI tutor limit reached. Wait a minute before sending another request.' });
    }

    let notes = [];
    const entries = database.collection('learning_entries');
    if (Array.isArray(contextEntryIds) && contextEntryIds.length) {
      const ids = contextEntryIds.filter(id => typeof id === 'string').slice(0, 10);
      notes = await entries.find({ user_id: req.user.id, id: { $in: ids } }).limit(10).toArray();
    } else if (contextSubject || contextTopic) {
      const filter = {};
      filter.user_id = req.user.id;
      if (typeof contextSubject === 'string' && contextSubject) {
        filter.subject = { $regex: `^${escapeRegex(contextSubject)}$`, $options: 'i' };
      }
      if (typeof contextTopic === 'string' && contextTopic) {
        filter.topic = { $regex: escapeRegex(contextTopic.slice(0, 100)), $options: 'i' };
      }
      notes = await entries.find(filter).sort({ date: -1 }).limit(8).toArray();
    }

    const noteContext = notes.length
      ? `\n\nHere are the student's relevant notes:\n\n${notes.map((entry, index) =>
        `${index + 1}. [${entry.subject}${entry.topic ? ` / ${entry.topic}` : ''}] (difficulty ${entry.difficulty}/5, ${entry.date})\n   ${entry.description || '(no notes)'}${entry.tags?.length ? `\n   Tags: ${entry.tags.join(', ')}` : ''}`
      ).join('\n\n')}`
      : '';
    const systemPrompt = `You are an expert AI study tutor integrated into a personal learning tracker app. Your role is to help the student understand their notes, clarify doubts about topics, and support active studying.

Guidelines:
- Be encouraging, clear, and concise. Use simple language unless the student asks for depth.
- When the student asks about a specific topic or subject, use the provided note context to ground your answer. Quote or reference their notes when relevant.
- If the student asks a question unrelated to their notes, still help them — you are a general study tutor too.
- When explaining concepts, use analogies, examples, and step-by-step breakdowns.
- If the student seems confused, ask a clarifying question before diving deep.
- Suggest study techniques (active recall, spaced repetition, Feynman technique) when appropriate.
- Format responses with short paragraphs and bullet points for readability. Use markdown sparingly.
- Never fabricate facts. If you don't know something, say so and suggest how to find out.
- Keep responses focused — aim for clarity over length.${noteContext}`;

    const geminiResponse = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: messages.map(message => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        })),
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 800,
        },
      }),
    });
    if (!geminiResponse.ok) {
      console.error('Gemini request failed:', geminiResponse.status);
      if ([400, 401, 403].includes(geminiResponse.status)) {
        return res.status(502).json({ error: 'Google Gemini rejected the API key. Check GEMINI_API_KEY and Gemini API access.' });
      }
      if (geminiResponse.status === 429) {
        return res.status(502).json({ error: 'Google Gemini rate limit or quota reached. Check your API plan and try again later.' });
      }
      return res.status(502).json({ error: `Google Gemini service error (${geminiResponse.status})` });
    }

    const responseData = await geminiResponse.json().catch(() => null);
    if (!responseData || typeof responseData !== 'object') {
      console.error('Gemini returned invalid JSON.');
      return res.status(502).json({ error: 'Google Gemini returned an invalid response.' });
    }
    const parts = responseData.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts.map(part => typeof part.text === 'string' ? part.text : '').join('\n').trim()
      : '';
    if (!reply) {
      const reason = responseData.promptFeedback?.blockReason ||
        responseData.candidates?.[0]?.finishReason;
      console.error('Gemini returned no text:', reason || 'unknown response shape');
      return res.status(502).json({
        error: reason ? `Google Gemini could not provide a response (${reason}). Try rephrasing.` : 'Google Gemini returned no response.',
      });
    }
    res.json({ reply });
  } catch (error) {
    sendError(res, error);
  }
}

const distPath = path.resolve(__dirname, '..', 'dist');
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

if (!mongoUri || !databaseName) {
  throw new Error('Set MONGODB_URI and MONGODB_DB in the environment before starting the API.');
}

const client = new MongoClient(mongoUri, {
  serverSelectionTimeoutMS: 15_000,
  connectTimeoutMS: 15_000,
});

async function initializeDatabase() {
  await client.connect();
  database = client.db(databaseName);

  const achievementCollection = database.collection('achievements');
  await achievementCollection.createIndex({ user_id: 1, key: 1 }, { unique: true });
  const existingAchievementIndexes = await achievementCollection.indexes();
  if (existingAchievementIndexes.some(index => index.name === 'key_1')) {
    await achievementCollection.dropIndex('key_1');
  }
  await database.collection('users').createIndex({ email: 1 }, { unique: true });
  await database.collection('auth_sessions').createIndex({ token_hash: 1 }, { unique: true });
  await database.collection('auth_sessions').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  await database.collection('password_reset_tokens').createIndex({ token_hash: 1 }, { unique: true });
  await database.collection('password_reset_tokens').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  await database.collection('password_reset_tokens').createIndex({ user_id: 1, created_at: -1 });
  await database.collection('ai_tutor_rate_limits').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });

  const initialOwner = await database.collection('users').findOne({ is_initial_owner: true });
  if (initialOwner) await assignLegacyDataToInitialOwner(initialOwner);
}

const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Stop the other process or set a different PORT.`);
  } else {
    console.error('API server failed to start:', error.message);
  }
  process.exitCode = 1;
});

initializeDatabase()
  .then(() => console.log(`MongoDB connected to database "${databaseName}"`))
  .catch(async (error) => {
    console.error('MongoDB initialization failed:', error.message);
    console.error('Check the Atlas cluster status, Network Access IP allowlist, DNS, firewall/VPN, and credentials.');
  });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await client.close();
    process.exit(0);
  });
}
