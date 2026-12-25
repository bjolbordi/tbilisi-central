import { createElement as h } from 'react';
import { Tabs } from '../../components/Tabs.js';
import { t, L } from '../../lib/i18n.js';
import { tabOfField } from './formState.js';
import { FieldList } from './FieldList.js';

// The form drawn from the schema. One renderer serves every collection and every single-record
// page: the tab strip (with a count of problems per tab) and one panel of fields per tab. All
// panels stay in the page, so a field on a tab that is not open keeps what was typed in it.
//   errors: the placed errors of the last refused save    messages: Map(row path -> text)
export function RecordForm({ def, data, tab, onTab, errors, env, messages, reveal, refs, slugSource }) {
  const tabs = def.tabs && def.tabs.length ? def.tabs : null;
  const keys = tabs ? tabs.map((x) => x.key) : ['main'];
  return h('div', null,
    tabs ? h(Tabs, {
      active: tab, onSelect: onTab,
      tabs: tabs.map((x) => ({ key: x.key, label: L(x.label), count: errors.filter((e) => e.tab === x.key).length })),
    }) : null,
    keys.map((key) => {
      const fields = def.fields.filter((f) => tabOfField(def, f) === key);
      return h('div', { key, className: 'form', 'data-tab': key, role: tabs ? 'tabpanel' : undefined, hidden: key !== tab },
        fields.length
          ? h(FieldList, { fields, obj: data, base: '', roles: null, env, messages, reveal, refs, slugSource })
          : h('div', { className: 'muted' }, t('noItems')));
    }));
}
