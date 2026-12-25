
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

function read() {
  try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; }
}
function write(value) {
  try { sessionStorage.setItem(KEY, value); } catch { /* not kept */ }
}
