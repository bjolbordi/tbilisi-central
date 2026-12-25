import { useCallback, useState } from 'react';
import { errorText, apiErrorText } from '../lib/i18n.js';

const NONE = { general: '', byField: {}, first: null, seq: 0 };

// Where a refused request's errors go in a small form (a dialog, the account page): under the
// field each belongs to, or, when none belongs to a field of this form, in a line above them.
//
//   const errors = useFieldErrors(['name', 'email']);
//   try { await post(...) } catch (err) { errors.show(err) }
//   h('div', { className: 'form-error', hidden: !errors.general, role: 'alert' }, errors.general)
//   h(Field, { label, ...errors.of('name') }, input)      // the first field in error takes the cursor
export function useFieldErrors(names) {
  const [state, setState] = useState(NONE);
  const clear = useCallback(() => setState(NONE), []);
  const show = (err) => {
    const errors = err.data?.errors || [];
    const byField = {};
    let first = null;
    for (const e of errors) {
      if (!names.includes(e.path)) continue;
      byField[e.path] = errorText(e);
      first ||= e.path;
    }
    setState((old) => ({ byField, first, general: first ? '' : errors[0] ? errorText(errors[0]) : apiErrorText(err), seq: old.seq + 1 }));
  };
  // `focusOnError` changes with every refusal, so the cursor returns even for the same error twice.
  const of = (name) => ({ error: state.byField[name] || null, focusOnError: state.first === name ? state.seq : 0 });
  return { general: state.general, of, show, clear };
}
