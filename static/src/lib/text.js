
export const fill = (text, values) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

export const safeUrl = (url) => (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(String(url ?? '')) ? String(url) : '');

export const cssUrl = (src) => `url("${String(src ?? '').replace(/["\\\n]/g, '')}")`;

const capital = (letter) => (/[\u10D0-\u10FF]/.test(letter) ? letter : letter.toUpperCase());
export const initials = (name) => String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => capital([...word][0])).join('');

export const fileStem = (src) => String(src || '').split('/').pop().replace(/\.\w+$/, '');
