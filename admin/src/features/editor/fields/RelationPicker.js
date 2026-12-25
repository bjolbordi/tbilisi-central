import { createElement as h } from 'react';
import { useSession } from '../../../app/SessionProvider.js';
import { Button } from '../../../components/Button.js';
import { Dropdown } from '../../../components/Menu.js';
import { Icon } from '../../../components/Icon.js';
import { useLatest } from '../../../hooks/useLatest.js';
import { get, qs } from '../../../lib/api.js';
import { t, getLang } from '../../../lib/i18n.js';

// A record, or several, from another collection: a tenant's category, a page's related tenants.
// The choices come from the server as the person searches.
//   value: an id, or a list of ids when `many`    refs: what is known about the chosen records
//   onRefs({ id: { title, collection } }): a chosen record's name, so it can be shown
export function RelationPicker({ collection, value, many = false, onChange, editable, refs, onRefs }) {
  const { schema } = useSession();
  const def = schema.collections[collection];
  const ids = many ? value || [] : value ? [value] : [];
  const latest = useLatest(ids);   // the menu may still be open when the choice has changed
  const titleOf = (id) => refs[id]?.title || id;

  const choose = (it) => {
    onRefs({ [it.id]: { title: it.title, collection } });
    const now = latest.current;
    if (many) onChange(now.includes(it.id) ? now.filter((x) => x !== it.id) : [...now, it.id]);
    else onChange(it.id);
  };
  const search = async (q) => {
    const res = await get(`/c/${collection}${qs({ q, limit: 40, sort: 'title', locale: getLang() })}`);
    return res.items.map((it) => ({ label: it.title || t('untitled'), on: latest.current.includes(it.id), onClick: () => choose(it) }));
  };
  const withMenu = (button) => h(Dropdown, { items: () => search(''), search, width: 260 }, button);

  if (many) {
    return h('div', { className: 'picker' },
      ids.map((id) => h('span', { key: id, className: 'tag' }, titleOf(id),
        editable ? h('button', { type: 'button', 'aria-label': `${t('remove')}: ${titleOf(id)}`, onClick: () => onChange(ids.filter((x) => x !== id)) }, h(Icon, { name: 'x', size: 13 })) : null)),
      editable ? withMenu((open) => h(Button, { small: true, icon: 'plus', onClick: open }, t('add'))) : null,
      !editable && !ids.length ? h('span', { className: 'muted' }, t('notChosen')) : null);
  }
  return h('div', { className: 'picker' },
    withMenu((open) => h('button', { className: 'picker-btn', type: 'button', disabled: !editable, onClick: open },
      h(Icon, { name: def?.icon || 'file', size: 16 }),
      h('span', { className: 'truncate' }, ids[0] ? titleOf(ids[0]) : h('span', { className: 'muted' }, t('notChosen'))),
      h(Icon, { name: 'chevDown', size: 15 }))),
    ids[0] && editable ? h(Button, { kind: 'ghost', icon: 'x', small: true, title: t('clear'), onClick: () => onChange(null) }) : null,
    ids[0] ? h(Button, { kind: 'ghost', icon: 'external', small: true, href: `#/c/${collection}/${ids[0]}`, title: t('open') }) : null);
}
