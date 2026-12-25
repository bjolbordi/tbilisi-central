import { createElement as h, memo } from 'react';
import { Button } from '../../components/Button.js';
import { t, L } from '../../lib/i18n.js';
import { mayRestructure } from './permissions.js';
import { FieldList } from './FieldList.js';

// A named box of fields that belong together (verification, contacts, SEO).
export const GroupField = memo(function GroupField({ field, value, path, roles, env, messages, reveal, refs }) {
  // "Confirmed today": the two fields a tenant check always fills in, in one press.
  const confirmToday = () => {
    env.set(null, `${path}.verified`, true);
    env.set(null, `${path}.verifiedOn`, env.today);
    env.remind();
  };
  return h('div', { className: 'group', 'data-path': path },
    h('div', { className: 'group-head' },
      h('span', { className: 'grow' }, L(field.label)),
      field.name === 'verification' && mayRestructure(env, roles)
        ? h(Button, { small: true, kind: 'dark', icon: 'shield', onClick: confirmToday }, t('markVerifiedToday')) : null),
    h('div', { className: 'group-body' },
      h('div', { className: 'form is-nested' },
        h(FieldList, { fields: field.fields, obj: value, base: path, roles, env, messages, reveal, refs }))));
});
