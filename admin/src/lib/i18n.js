// The admin's own wording: which language is on, and the sentence for a key, a schema label or an
// error. The words are in messages.js.
//
// The current language is kept here, outside React, so plain helpers (dates, error sentences) can
// read it. I18nProvider owns the changes and rebuilds the interface when it switches.

import { MESSAGES } from './messages.js';

let current = 'ka';

export const getLang = () => current;

export const storedLang = () => {
  try { return localStorage.getItem('tc.uiLang'); } catch { return null; }
};

// Switch the language, remember the choice in this browser and tell the page which language it is in.
export function setLang(l) {
  current = l === 'en' ? 'en' : 'ka';
  if (typeof document !== 'undefined') document.documentElement.lang = current;
  try { localStorage.setItem('tc.uiLang', current); } catch { /* private mode */ }
  return current;
}

export function t(key, vars = null) {
  const entry = MESSAGES[key];
  let s = entry ? entry[current === 'en' ? 1 : 0] : key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return s;
}

export const has = (key) => key in MESSAGES;

// A label object from the schema: { ka, en }.
export function L(obj) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[current] || obj.ka || obj.en || '';
}

// One validation error as a sentence.
export function errorText(e) {
  const key = `e.${e.code}`;
  return has(key) ? t(key, e) : e.code;
}

// A failed request as a sentence.
export function apiErrorText(err) {
  const code = err?.code || 'network';
  if (code === 'locked' && err.data?.until) {
    return t('err.locked', { min: Math.max(1, Math.ceil((new Date(err.data.until).getTime() - Date.now()) / 60000)) });
  }
  return has(`err.${code}`) ? t(`err.${code}`) : `${t('err.internal')} (${code})`;
}

// The first field error of a failed request if it has one, else the request's own sentence.
export function firstErrorText(err) {
  const first = err?.data?.errors?.[0];
  return first ? errorText(first) : apiErrorText(err);
}
