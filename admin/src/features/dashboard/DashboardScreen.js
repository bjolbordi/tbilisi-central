import { createElement as h, useEffect } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { NoticeBox } from '../../components/NoticeBox.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { PageError } from '../../components/PageError.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get } from '../../lib/api.js';
import { t } from '../../lib/i18n.js';
import { Hero } from './Hero.js';
import { Tiles } from './Tiles.js';
import { AttentionCard } from './AttentionCard.js';
import { QuickActionsCard } from './QuickActionsCard.js';
import { DraftsCard } from './DraftsCard.js';
import { TranslationCard } from './TranslationCard.js';
import { ActivityCard } from './ActivityCard.js';

// The first page: what the site says now, what needs a look, and the common tasks.
export function DashboardScreen() {
  const { config, setNewMessages } = useSession();
  const { data, error, reload } = useLoader(() => get('/dashboard'), []);
  useDocumentTitle(t('dashboard'));
  // The same answer carries the number for the sidebar's "new messages" badge.
  useEffect(() => { if (data) setNewMessages(data.newMessages); }, [data, setNewMessages]);

  if (error) return h(PageError, { error });
  if (!data) return h('div', { className: 'card' }, h(SkeletonRows, { n: 8 }));
  return h('div', { className: 'dash' },
    h(Hero, { d: data }),
    config.publicPreview ? h(NoticeBox, { kind: 'warn', icon: 'alert' }, h('span', null, t('previewOn'))) : null,
    h(Tiles, { counts: data.counts }),
    h(AttentionCard, { groups: data.attention }),
    h(QuickActionsCard, { d: data, onReviewed: reload }),
    h(DraftsCard, { drafts: data.drafts, scheduled: data.scheduled }),
    h(TranslationCard, { translation: data.translation }),
    h(ActivityCard, { activity: data.activity }));
}
