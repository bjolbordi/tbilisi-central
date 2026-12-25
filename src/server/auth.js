// Staff accounts and sessions. Passwords are stored as scrypt hashes with a
// per-user salt; a session is a random token of which only the SHA-256 is kept.
// The CSRF token is derived from the session token, so it is not stored at all:
// a copy of the database holds nothing that can be replayed.

import crypto from 'node:crypto';
import { nowIso, newId } from '../db/db.js';
import { ROLES } from '../config.js';
import { canManageUser, canRead } from '../core/access.js';
import { HttpError } from './content.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const csrfFor = (token) => crypto.createHmac('sha256', token).update('tc-csrf').digest('base64url');
// Whatever a request body holds, only real text is ever treated as text.
const text = (v) => (typeof v === 'string' ? v : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SCRYPT = { N: 16384, r: 8, p: 1 };

// Passwords that are tried first by anyone guessing. Compared with digits and signs taken out,
// so "Password123!" and "admin-2026" are caught as well.
const COMMON_WORDS = new Set(['password', 'passwd', 'pass', 'parol', 'paroli', 'qwerty', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbn', 'zxcvbnm', 'iloveyou', 'iloveu',
  'admin', 'administrator', 'root', 'toor', 'user', 'guest', 'login', 'welcome', 'letmein', 'changeme', 'secret', 'default', 'test', 'testtest', 'testing', 'demo',
  'monkey', 'dragon', 'football', 'baseball', 'sunshine', 'princess', 'superman', 'batman', 'master', 'shadow', 'michael', 'starwars', 'whatever', 'trustno', 'freedom',
  'computer', 'internet', 'hello', 'abc', 'abcd', 'abcabc', 'qazwsx', 'qazwsxedc', 'tbilisi', 'tbilisicentral', 'tbilisicentrali', 'centraltbilisi', 'central', 'georgia', 'sakartvelo', 'gamarjoba']);
const RUNS = ['01234567890123456789', 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm', 'qwertyuiopqwertyuiop', 'asdfghjklasdfghjkl', 'zxcvbnmzxcvbnm'];
function tooCommon(password) {
  const p = password.toLowerCase();
  const letters = p.replace(/[^a-z]/g, '');
  if (COMMON_WORDS.has(letters) || (!letters && /^[\d\W_]+$/.test(p) && new Set(p).size < 6)) return true;
  // One run along the keyboard, the alphabet or the digits, forwards or backwards.
  const back = [...p].reverse().join('');
  return RUNS.some((r) => r.includes(p) || r.includes(back));
}

export class Auth {
  constructor(db, cfg, content) {
    this.db = db;
    this.cfg = cfg;
    this.content = content;
    // Compared against when the email is unknown, so both paths cost the same time.
    this.dummySalt = crypto.randomBytes(16).toString('hex');
    this.dummyHash = this.hash('x'.repeat(16), this.dummySalt);
    // Wrong sign-ins for addresses that have no account, counted the same way as for real ones,
    // so the answers never tell which addresses exist.
    this.ghosts = new Map();
    // Wrong "current password" answers per account, so a live session cannot be used to guess it.
    this.pwFails = new Map();
  }

  hash(password, salt) {
    return crypto.scryptSync(String(password).normalize('NFKC'), salt, 64, SCRYPT).toString('hex');
  }

  userCount() {
    return this.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  }

  toUser(row) {
    if (!row) return null;
    return {
      id: row.id, email: row.email, name: row.name, role: row.role,
      locales: JSON.parse(row.locales || '[]'), uiLang: row.ui_lang, active: !!row.active,
      createdAt: row.created_at, lastLoginAt: row.last_login_at,
      locked: !!(row.locked_until && row.locked_until > nowIso()),
    };
  }

  checkPassword(password, email = '') {
    const errors = [];
    if (typeof password !== 'string') return [{ path: 'password', code: 'required' }];
    const p = password;
    if ([...p].length < this.cfg.minPasswordLength) errors.push({ path: 'password', code: 'passwordTooShort', min: this.cfg.minPasswordLength });
    else if ([...p].length > 200) errors.push({ path: 'password', code: 'tooLong', max: 200 });
    else if (new Set(p).size < 4 || p.toLowerCase() === text(email).toLowerCase() || tooCommon(p)) errors.push({ path: 'password', code: 'passwordTooSimple' });
    return errors;
  }

  checkProfile(input, { needRole = true } = {}) {
    const errors = [];
    const email = text(input.email).trim();
    const name = text(input.name).trim();
    // Length first: the pattern is never run over a long text.
    if (email.length > 200 || !EMAIL.test(email)) errors.push({ path: 'email', code: 'invalidEmail' });
    if (!name) errors.push({ path: 'name', code: 'required' });
    else if ([...name].length > 80) errors.push({ path: 'name', code: 'tooLong', max: 80 });
    if (needRole && !ROLES.includes(input.role)) errors.push({ path: 'role', code: 'invalidOption' });
    const locales = Array.isArray(input.locales) ? input.locales.filter((l) => this.cfg.locales.includes(l)) : [];
    const uiLang = ['ka', 'en'].includes(input.uiLang) ? input.uiLang : 'ka';
    return { errors, email, name, locales, uiLang };
  }

  insertUser({ email, name, role, locales, uiLang, password }) {
    if (this.db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(422, 'invalid', { errors: [{ path: 'email', code: 'notUnique' }] });
    }
    const id = newId('us');
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.prepare(`INSERT INTO users (id, email, name, role, locales, ui_lang, pass_hash, pass_salt, active, failed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`)
      .run(id, email, name, role, JSON.stringify(locales), uiLang, this.hash(password, salt), salt, nowIso());
    return this.toUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(id));
  }

  // The very first account becomes the owner. Possible only while there are no users at all.
  setup(input) {
    if (this.userCount() > 0) throw new HttpError(409, 'alreadySetUp');
    const p = this.checkProfile(input, { needRole: false });
    const errors = [...p.errors, ...this.checkPassword(input.password, p.email)];
    if (errors.length) throw new HttpError(422, 'invalid', { errors });
    const user = this.insertUser({ ...p, role: 'owner', locales: [], password: input.password });
    this.content.audit(user, 'setup', `user:${user.id}`, user.name);
    return user;
  }

  login(emailInput, passwordInput) {
    const email = text(emailInput).trim().slice(0, 200);
    const password = text(passwordInput).slice(0, 400);
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const now = nowIso();
    if (!row) {
      // No such account: answer, count and lock exactly as for a real one.
      const key = email.toLowerCase();
      const g = this.ghosts.get(key) || { failed: 0, until: null };
      if (g.until && g.until > now) throw new HttpError(429, 'locked', { until: g.until });
      this.hash(password, this.dummySalt);
      g.failed += 1;
      g.until = null;
      if (g.failed >= this.cfg.maxLoginAttempts) { g.failed = 0; g.until = new Date(Date.now() + this.cfg.lockMinutes * 60000).toISOString(); }
      if (this.ghosts.size > 5000) this.ghosts.delete(this.ghosts.keys().next().value);
      this.ghosts.set(key, g);
      if (g.until) throw new HttpError(429, 'locked', { until: g.until });
      throw new HttpError(401, 'badCredentials');
    }
    if (row.locked_until && row.locked_until > now) throw new HttpError(429, 'locked', { until: row.locked_until });
    const given = Buffer.from(this.hash(password, row.pass_salt), 'hex');
    const ok = crypto.timingSafeEqual(given, Buffer.from(row.pass_hash, 'hex'));
    if (!ok || !row.active) {
      if (!ok) {
        const failed = row.failed + 1;
        const lock = failed >= this.cfg.maxLoginAttempts ? new Date(Date.now() + this.cfg.lockMinutes * 60000).toISOString() : null;
        this.db.prepare('UPDATE users SET failed = ?, locked_until = ? WHERE id = ?').run(lock ? 0 : failed, lock, row.id);
        if (lock) {
          this.content.audit({ id: row.id, name: row.name }, 'locked', `user:${row.id}`, row.name);
          throw new HttpError(429, 'locked', { until: lock });
        }
      }
      throw new HttpError(401, 'badCredentials');
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const csrf = csrfFor(token);
    const expires = new Date(Date.now() + this.cfg.sessionHours * 3600000).toISOString();
    // The csrf column keeps only a fingerprint (the column is from the first version of the table).
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, csrf, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').run(sha(token), row.id, sha(csrf), now, expires);
    this.db.prepare('UPDATE users SET failed = 0, locked_until = NULL, last_login_at = ? WHERE id = ?').run(now, row.id);
    const user = this.toUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(row.id));
    this.content.audit(user, 'login', `user:${user.id}`, user.name);
    return { token, csrf, user, expires };
  }

  session(token) {
    if (!token || typeof token !== 'string' || token.length > 200) return null;
    const s = this.db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha(token));
    if (!s || s.expires_at <= nowIso()) return null;
    const user = this.toUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id));
    if (!canRead(user)) return null;
    return { user, csrf: csrfFor(token), expires: s.expires_at };
  }

  logout(token) {
    if (token) this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  }

  sweep() {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
  }

  // ------------------------------------------------------------------ users

  listUsers(actor) {
    if (!['owner', 'admin'].includes(actor.role)) throw new HttpError(403, 'forbidden');
    return this.db.prepare('SELECT * FROM users ORDER BY active DESC, name COLLATE NOCASE').all().map((r) => ({
      ...this.toUser(r), canManage: canManageUser(actor, r.role) && r.id !== actor.id,
    }));
  }

  target(id) {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, 'notFound');
    return row;
  }

  activeOwners(exceptId = '') {
    return this.db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND active = 1 AND id != ?").get(exceptId).n;
  }

  createUser(actor, input) {
    // Who is asking comes first: someone who may not create accounts gets no work done on their text.
    if (!['owner', 'admin'].includes(actor.role)) throw new HttpError(403, 'forbidden');
    const p = this.checkProfile(input);
    const errors = [...p.errors, ...this.checkPassword(input.password, p.email)];
    if (errors.length) throw new HttpError(422, 'invalid', { errors });
    if (!canManageUser(actor, input.role)) throw new HttpError(403, 'forbidden');
    const user = this.insertUser({ ...p, role: input.role, password: input.password });
    this.content.audit(actor, 'userCreate', `user:${user.id}`, user.name, { role: user.role });
    return user;
  }

  updateUser(actor, id, input) {
    const row = this.target(id);
    const self = actor.id === id;
    if (!self && !canManageUser(actor, row.role)) throw new HttpError(403, 'forbidden');
    const p = this.checkProfile({ ...input, email: input.email ?? row.email, name: input.name ?? row.name, role: input.role ?? row.role,
      locales: input.locales ?? JSON.parse(row.locales), uiLang: input.uiLang ?? row.ui_lang });
    if (p.errors.length) throw new HttpError(422, 'invalid', { errors: p.errors });
    const role = input.role ?? row.role;
    const active = input.active === undefined ? !!row.active : !!input.active;
    if (self && (role !== row.role || active !== !!row.active || p.email.toLowerCase() !== row.email.toLowerCase())) throw new HttpError(403, 'cannotChangeSelf');
    if (!self && !canManageUser(actor, role)) throw new HttpError(403, 'forbidden');
    if (row.role === 'owner' && (role !== 'owner' || !active) && this.activeOwners(id) === 0) throw new HttpError(409, 'lastOwner');
    if (p.email.toLowerCase() !== row.email.toLowerCase() && this.db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(p.email, id)) {
      throw new HttpError(422, 'invalid', { errors: [{ path: 'email', code: 'notUnique' }] });
    }
    this.db.prepare('UPDATE users SET email = ?, name = ?, role = ?, locales = ?, ui_lang = ?, active = ? WHERE id = ?')
      .run(p.email, p.name, role, JSON.stringify(p.locales), p.uiLang, active ? 1 : 0, id);
    if (input.unlock) this.db.prepare('UPDATE users SET failed = 0, locked_until = NULL WHERE id = ?').run(id);
    if (!active || role !== row.role) this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    if (!self) this.content.audit(actor, 'userUpdate', `user:${id}`, p.name, { role, active });
    return this.toUser(this.target(id));
  }

  setPassword(actor, id, password, { current = null } = {}) {
    const row = this.target(id);
    const self = actor.id === id;
    if (self) {
      // Limited like sign-in: after a few wrong answers no more are checked for a while.
      const windowMs = this.cfg.lockMinutes * 60000;
      const fails = (this.pwFails.get(id) || []).filter((t) => Date.now() - t < windowMs);
      if (fails.length >= this.cfg.maxLoginAttempts) throw new HttpError(429, 'tooManyRequests');
      const given = Buffer.from(this.hash(text(current).slice(0, 400), row.pass_salt), 'hex');
      if (!crypto.timingSafeEqual(given, Buffer.from(row.pass_hash, 'hex'))) {
        fails.push(Date.now());
        this.pwFails.set(id, fails);
        while (this.pwFails.size > 5000) this.pwFails.delete(this.pwFails.keys().next().value);
        throw new HttpError(422, 'invalid', { errors: [{ path: 'current', code: 'wrongPassword' }] });
      }
      this.pwFails.delete(id);
    } else if (!canManageUser(actor, row.role)) {
      throw new HttpError(403, 'forbidden');
    }
    const errors = this.checkPassword(password, row.email);
    if (errors.length) throw new HttpError(422, 'invalid', { errors });
    const salt = crypto.randomBytes(16).toString('hex');
    this.db.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, failed = 0, locked_until = NULL WHERE id = ?').run(this.hash(password, salt), salt, id);
    return { id, self };
  }

  // Sign the account out everywhere, keeping one session if given.
  revokeSessions(userId, keepToken = null) {
    if (keepToken) this.db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, sha(keepToken));
    else this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}
