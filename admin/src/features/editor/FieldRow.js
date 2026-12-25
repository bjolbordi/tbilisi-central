import { createElement as h, memo, useRef } from 'react';
import { Icon } from '../../components/Icon.js';
import { Switch } from '../../components/Switch.js';
import { FieldError } from '../../components/Field.js';
import { t, L } from '../../lib/i18n.js';
import { cx } from '../../lib/cx.js';
import { mayEdit } from './permissions.js';
import { useReveal } from './useReveal.js';
import { TextControl, Counter } from './fields/TextControl.js';
import { LocalizedControl } from './fields/LocalizedControl.js';
import { SlugInput } from './fields/SlugInput.js';
import { TagsInput } from './fields/TagsInput.js';
import { RelationPicker } from './fields/RelationPicker.js';
import { MediaPicker } from './fields/MediaPicker.js';
import { HoursEditor } from './fields/HoursEditor.js';
import { IntervalsEditor } from './fields/IntervalsEditor.js';

// Short controls that sit two to a line on a wide screen.
const HALF = new Set(['select', 'date', 'number', 'boolean', 'email']);

// The control for a field with one value (not a text per language, a group or a list).
function control(field, value, set, editable, { env, refs, slugSource }) {
  switch (field.type) {
    case 'text': case 'textarea': case 'url': case 'email':
      return h(TextControl, { field, value, editable, onChange: set });
    case 'number':
      return h('input', { className: 'input', type: 'number', value: value ?? '', disabled: !editable, min: field.min ?? undefined, max: field.max ?? undefined, step: 'any', onChange: (e) => set(e.target.value === '' ? null : Number(e.target.value)) });
    case 'date':
      return h('input', { className: 'input', type: 'date', value: value || '', disabled: !editable, onChange: (e) => set(e.target.value || null) });
    case 'boolean':
      return h(Switch, { checked: !!value, disabled: !editable, onChange: set }, L(field.label));
    case 'select':
      return h('select', { className: 'select', disabled: !editable, value: value ?? '', onChange: (e) => set(e.target.value || null) },
        // A required choice, once made, cannot be unmade: the empty option goes away.
        field.required && value ? null : h('option', { value: '' }, '·'),
        field.options.map((o) => h('option', { key: o.value, value: o.value }, L(o.label))));
    case 'multiselect': {
      const chosen = new Set(value || []);
      const toggle = (v, on) => { if (on) chosen.add(v); else chosen.delete(v); set(field.options.map((o) => o.value).filter((x) => chosen.has(x))); };
      return h('div', { className: 'checks' }, field.options.map((o) => h('label', { key: o.value },
        h('input', { type: 'checkbox', checked: chosen.has(o.value), disabled: !editable, onChange: (e) => toggle(o.value, e.target.checked) }), L(o.label))));
    }
    case 'slug':
      return h(SlugInput, { value, editable, prefix: env.slugPrefix, source: slugSource, onChange: set });
    case 'tags':
      return h(TagsInput, { value, editable, onChange: set });
    case 'relation':
      return h(RelationPicker, { collection: field.relationTo, value, many: !!field.many, editable, refs, onRefs: env.addRefs, onChange: set });
    case 'media':
      return h(MediaPicker, { value, many: !!field.many, editable, refs, onRefs: env.addRefs, onChange: set });
    case 'weekly':
      return h(HoursEditor, { value, disabled: !editable, locale: env.view.locale, onChange: set });
    case 'intervals':
      return h(IntervalsEditor, { value, disabled: !editable, onChange: set });
    default:
      return h('div', { className: 'muted' }, `(${field.type})`);
  }
}

// One field of the form: its label, its control, the help line and the message of a refused save.
//   value: the field's value    path: where it lives in the record ("verification.basis")
//   shown: false when the field's "show if" rule hides it    message: the problem to show under it
//   reveal: set when this row was asked to come into view (see useReveal)
// Only the rows whose own props change are drawn again, so typing in one field leaves the rest alone.
export const FieldRow = memo(function FieldRow({ field, value, path, roles, shown, env, message, reveal, refs, slugSource }) {
  const ref = useRef(null);
  useReveal(ref, reveal);

  const editable = mayEdit(env, field, null, roles);
  const set = (v) => env.set(path, path, v);
  const hasCounter = !field.localized && !!field.max && ['text', 'textarea', 'url', 'email'].includes(field.type);
  const inlineLabel = !field.localized && field.type === 'boolean';   // a switch carries its own label
  // A field this person may not change, on a record they may otherwise edit, gets a small lock.
  const locked = !field.localized && !editable && env.canEdit;

  return h('div', { ref, className: cx('field', !field.localized && HALF.has(field.type) && 'is-half', message && 'has-error'), 'data-path': path, hidden: !shown && !reveal },
    inlineLabel ? null : h('div', { className: 'field-label' },
      h('span', null, L(field.label)),
      field.required ? h('span', { className: 'req', title: t('e.required') }, '*') : null,
      locked ? h('span', { className: 'field-lock', title: t('e.fieldForbidden') }, h(Icon, { name: 'lock', size: 13 })) : null,
      hasCounter ? h(Counter, { value, max: field.max }) : null),
    field.localized
      ? h(LocalizedControl, { field, value, path, roles, env, onChange: (locale, text) => env.set(path, `${path}.${locale}`, text) })
      : control(field, value, set, editable, { env, refs, slugSource }),
    field.help ? h('div', { className: 'field-help' }, L(field.help)) : null,
    h(FieldError, { message }));
});
