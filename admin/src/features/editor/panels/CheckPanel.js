import { createElement as h } from 'react';
import { Icon } from '../../../components/Icon.js';
import { useLoader } from '../../../hooks/useLoader.js';
import { get } from '../../../lib/api.js';
import { t } from '../../../lib/i18n.js';
import { Panel } from './Panel.js';
import { ProblemLine } from './ProblemLine.js';

// What stands between the record and the site: the server's own publish check, asked for when
// the panel appears. Nothing is shown for a published record with no changes and no remarks.
//   url: the address of the check    dirty: there are changes the check has not seen
//   labelFor(path): a field's name    onFocus(problem): go to the field
// The page gives this a new key after every answer from the server, so the check is asked again.
export function CheckPanel({ url, doc, dirty, labelFor, onFocus }) {
  const { data } = useLoader(() => get(url), [url]);
  if (!data) return h('div', null);
  const { errors, warnings } = data;
  const settled = doc.status === 'published' && !doc.dirty;
  if (settled && !errors.length && !warnings.length) return h('div', null);
  const first = errors.length || !settled;
  return h('div', null, h(Panel, null,
    first ? h('h4', null, errors.length ? t('blockers') : t('statusPanel')) : null,
    first ? h('ul', { className: 'checklist' }, errors.length
      ? errors.map((e, i) => h(ProblemLine, { key: i, kind: 'bad', problem: e, labelFor, onFocus }))
      : h('li', null, h('span', { className: 'ic-ok' }, h(Icon, { name: 'check', size: 15 })), h('span', null, t('readyToPublish')))) : null,
    warnings.length ? h('h4', { style: { marginTop: first ? '14px' : '0' } }, t('warnings')) : null,
    warnings.length ? h('ul', { className: 'checklist' }, warnings.map((e, i) => h(ProblemLine, { key: i, kind: 'warn', problem: e, labelFor, onFocus }))) : null,
    dirty ? h('p', { className: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, t('checkAfterSave')) : null));
}

// For records without drafts (and for the bin) there is no publish check; the remarks that came
// with the record are listed instead.
export function WarningsPanel({ warnings, labelFor, onFocus }) {
  return h(Panel, { title: t('warnings') },
    h('ul', { className: 'checklist' }, warnings.map((e, i) => h(ProblemLine, { key: i, kind: 'warn', problem: e, labelFor, onFocus }))));
}
