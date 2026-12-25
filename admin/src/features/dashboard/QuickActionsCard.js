import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { useConfirm } from '../../app/DialogProvider.js';
import { Icon } from '../../components/Icon.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { post } from '../../lib/api.js';
import { t, apiErrorText } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';
import { hashFor } from '../../lib/router.js';

// Shortcuts to the common tasks, each shown only to those who may do it, and at the bottom the
// button that stamps the whole directory as reviewed today.
export function QuickActionsCard({ d, onReviewed }) {
  const { schema } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const perms = schema.permissions.collections;
  const sched = d.defaultSchedule;

  const markReviewed = async () => {
    try {
      await post('/directory/reviewed');
      toast(t('saved'));
      onReviewed();
    } catch (err) {
      toast(apiErrorText(err), 'bad');
    }
  };

  return h('section', { className: 'card span-4' },
    h('div', { className: 'card-head' }, h(Icon, { name: 'bolt', size: 17 }), h('h3', null, t('quickActions'))),
    h('div', { className: 'card-body' }, h('div', { className: 'quick', style: { gridTemplateColumns: '1fr' } },
      perms.notices?.create ? h(Button, { href: '#/c/notices/new', icon: 'bell' }, t('newNotice')) : null,
      perms.tenants?.create ? h(Button, { href: '#/c/tenants/new', icon: 'store' }, t('newTenant')) : null,
      sched && perms.schedules?.update ? h(Button, { href: `#/c/schedules/${sched.id}`, icon: 'clock' }, t('editHours')) : null,
      perms.media?.create ? h(Button, { href: '#/c/media', icon: 'upload' }, t('uploadPhotos')) : null,
      d.newMessages ? h(Button, { href: hashFor('c/contacts', { 'f.state': 'new' }), kind: 'primary', icon: 'mail' }, t('newMessages', { n: d.newMessages })) : null)),
    schema.permissions.globals.settings?.update ? h('div', { className: 'card-foot' },
      h('div', { className: 'row' },
        h('div', { className: 'grow' },
          h('b', { style: { fontSize: '13px' } }, d.settings.directoryReviewedOn ? t('reviewedOn', { date: fmtDate(d.settings.directoryReviewedOn) }) : t('neverReviewed')),
          h('div', { className: 'muted', style: { fontSize: '12px' } }, t('markReviewedText'))),
        h(ActionButton, {
          small: true, kind: 'dark', icon: 'check',
          before: () => confirm({ title: t('markReviewed'), text: t('markReviewedText') }),
          action: markReviewed,
        }, t('markReviewed')))) : null);
}
