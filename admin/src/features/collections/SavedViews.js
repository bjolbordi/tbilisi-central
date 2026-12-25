import { createElement as h, Fragment, useRef, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { Dropdown } from '../../components/Menu.js';
import { Modal } from '../../components/Modal.js';
import { get, post, del, qs } from '../../lib/api.js';
import { t, apiErrorText } from '../../lib/i18n.js';
import { hashFor } from '../../lib/router.js';

function SaveViewDialog({ collection, query, onClose }) {
  const { schema } = useSession();
  const toast = useToast();
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const nameRef = useRef(null);

  const save = async () => {
    if (!name.trim()) { nameRef.current?.focus(); return; }
    try {
      // A view is the search, the filters and the sorting; it always opens on its first page.
      const { page, ...kept } = query;
      await post('/views', { collection, name: name.trim(), query: kept, shared });
      toast(t('saved'));
      onClose();
    } catch (err) {
      toast(apiErrorText(err), 'bad');
    }
  };

  return h(Modal, {
    title: t('saveView'), onClose,
    footer: [h(Button, { key: 'cancel', onClick: onClose }, t('cancel')), h(ActionButton, { key: 'save', kind: 'primary', action: save }, t('save'))],
  },
  h('div', { className: 'stack' },
    h('label', { className: 'field' }, h('div', { className: 'field-label' }, t('viewName')),
      h('input', { ref: nameRef, className: 'input', type: 'text', maxLength: 60, autoFocus: true, value: name, onChange: (e) => setName(e.target.value) })),
    // Only those who manage accounts may save a view for everyone.
    schema.permissions.users ? h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: shared, onChange: (e) => setShared(e.target.checked) }), t('shareView')) : null));
}

// "Saved views": the search, filters and sorting of a list kept under a name. The menu lists the
// person's own views and the shared ones, saves the current one, and deletes.
//   query: the list's current search, filters and sorting, as they stand in the address
export function SavedViews({ collection, query }) {
  const { schema } = useSession();
  const { navigate } = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  const remove = async (view) => {
    try { await del(`/views/${view.id}`); toast(t('destroyed')); } catch (err) { toast(apiErrorText(err), 'bad'); }
  };

  // Asked for each time the menu opens, so a view saved a moment ago is in it.
  const items = async () => {
    let views = [];
    try { views = (await get(`/views${qs({ collection })}`)).items; } catch { /* shown as none */ }
    const list = [];
    if (!views.length) list.push({ title: t('noViews') });
    for (const v of views) list.push({ label: v.name, hint: v.shared ? t('shareView') : '', ic: 'star', onClick: () => navigate(hashFor(`c/${collection}`, v.query)) });
    list.push({ sep: true }, { label: t('saveView'), ic: 'save', onClick: () => setSaving(true) });
    const deletable = views.filter((v) => v.mine || schema.permissions.users);
    if (deletable.length) {
      list.push({ sep: true }, { title: t('delete') });
      for (const v of deletable) list.push({ label: v.name, ic: 'trash', danger: true, onClick: () => remove(v) });
    }
    return list;
  };

  return h(Fragment, null,
    h(Dropdown, { items, width: 240 }, (open) => h(Button, { icon: 'star', onClick: open }, t('views'))),
    saving ? h(SaveViewDialog, { collection, query, onClose: () => setSaving(false) }) : null);
}
