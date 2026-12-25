// Which form the menu takes: the one chosen in the admin. In preview mode another can be tried from
// the menu itself (features/menu/MenuFormPicker.js); that choice lasts as long as the browser tab,
// and ends when the admin's own setting changes.

import { useCallback, useState } from 'react';

const KEY = 'tc-menu-form';

export function useMenuForm({ menuForm, menuForms }) {
  const [form, setForm] = useState(() => {
    if (!menuForms) return menuForm;
    const [setting, tried] = read().split('>');
    return setting === menuForm && menuForms.some((f) => f.value === tried) ? tried : menuForm;
  });
  const pick = useCallback((value) => { setForm(value); write(`${menuForm}>${value}`); }, [menuForm]);
  return [form, pick];
}

// A browser may refuse storage altogether; the choice then lasts until the page is left.
function read() {
  try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; }
}
function write(value) {
  try { sessionStorage.setItem(KEY, value); } catch { /* not kept */ }
}
