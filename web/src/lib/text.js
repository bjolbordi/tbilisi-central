// Small text helpers. Nothing here touches the page, so Node can test it.

// "{count} shops" with { count: 3 } gives "3 shops"; an unknown name is left as written.
export const fill = (text, values) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

// Content is typed by staff: only ordinary links are followed (http, https, mailto, tel, a path on this site).
export const safeUrl = (url) => (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(String(url ?? '')) ? String(url) : '');

// A picture address as a CSS url(): the characters that could end the value are dropped.
export const cssUrl = (src) => `url("${String(src ?? '').replace(/["\\\n]/g, '')}")`;

// The first letters of a name, for a shop that has no logo on record yet. Latin letters are
// capitalised; Georgian letters are left as written, because their capital forms (Mtavruli) are
// missing from many fonts and are not how a name is normally written.
const capital = (letter) => (/[\u10D0-\u10FF]/.test(letter) ? letter : letter.toUpperCase());
export const initials = (name) => String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => capital([...word][0])).join('');

// "logos/zoommer.jpg" gives "zoommer": the design styles a few logo tiles by file name.
export const fileStem = (src) => String(src || '').split('/').pop().replace(/\.\w+$/, '');
