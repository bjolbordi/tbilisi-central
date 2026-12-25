import { createElement as h, Fragment, useCallback, useMemo } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { PageError } from '../../components/PageError.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { useHotkey } from '../../hooks/useHotkey.js';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { notFound } from '../../lib/api.js';
import { t, errorText } from '../../lib/i18n.js';
import { todayIn } from '../../lib/format.js';
import { hasLocalized, labelForPath } from '../../lib/schema.js';
import { anyDialogOpen } from '../../lib/overlays.js';
import { cx } from '../../lib/cx.js';
import { rowMessages } from './formState.js';
import { SHOWS_USAGE, routeOf, titleOf, slugSourceOf, problemText } from './editorModel.js';
import { useRecordEditor } from './useRecordEditor.js';
import { EditBar } from './EditBar.js';
import { LangBar } from './LangBar.js';
import { Notices } from './Notices.js';
import { ErrorSummary } from './ErrorSummary.js';
import { MediaPreview } from './MediaPreview.js';
import { RecordForm } from './RecordForm.js';
import { StatusPanel } from './panels/StatusPanel.js';
import { CheckPanel, WarningsPanel } from './panels/CheckPanel.js';
import { TranslationsPanel } from './panels/TranslationsPanel.js';
import { SeoPanel } from './panels/SeoPanel.js';
import { UsagePanel } from './panels/UsagePanel.js';
import { ScheduleDialog } from './ScheduleDialog.js';
import { VersionsDrawer } from './VersionsDrawer.js';
import { HistoryDrawer } from './HistoryDrawer.js';
import { ProblemDialog } from './ProblemDialog.js';

// One editor page for every collection and every single-record page ("global"): the form, the
// language bar, what stands between the record and the site, the state of the translations, the
// search-result preview, versions and history.
//   kind: 'c' (a record of a collection; id "new" for one not yet saved) | 'g' (a global)
export function EditorScreen({ kind, collection, id, query }) {
  const { schema } = useSession();
  const isGlobal = kind === 'g';
  const def = isGlobal ? schema.globals[collection] : schema.collections[collection];
  if (!def) return h(PageError, { error: notFound() });
  return h(Editor, { isGlobal, collection, id, query, def });
}

// Loads the record and holds the page-wide manners: the unsaved-changes guard and Cmd+S.
function Editor({ isGlobal, collection, id, query, def }) {
  const editor = useRecordEditor({ isGlobal, collection, id, query, def });
  useUnsavedGuard(editor.state.dirty);
  useHotkey('s', () => {
    if (!anyDialogOpen() && editor.canEdit && (editor.state.dirty || editor.isNew)) editor.save();
  }, { plain: true });

  if (editor.loadError) return h(PageError, { error: editor.loadError });
  if (!editor.state.doc) return h('div', { className: 'card' }, h(SkeletonRows, { n: 10 }));
  return h(EditorPage, { editor, isGlobal, collection, def });
}

function EditorPage({ editor, isGlobal, collection, def }) {
  const { schema, config, user } = useSession();
  const toast = useToast();
  const { state, dispatch, isNew, trashed, canEdit, perms, base, listHash } = editor;
  const { doc, data, view, refs } = state;
  const { locales, defaultLocale: dl } = config;
  const others = locales.filter((l) => l !== dl);
  const route = isGlobal ? null : routeOf(schema, collection);
  const hasSlug = def.fields.some((f) => f.type === 'slug');
  const hasSeo = def.fields.some((f) => f.name === 'seo') && !!route;
  const localized = hasLocalized(def.fields) && locales.length > 1;
  // The fixed start of the record's address, shown in front of the slug field.
  const slugPrefix = route && hasSlug ? route.replace('{locale}', view.compare ? dl : view.locale).replace('{slug}', '') : null;

  // The browser tab names the record as it was last loaded, not as it is being typed.
  useDocumentTitle(titleOf({ def, data: doc.data, isGlobal, isNew, defaultLocale: dl }));

  // What every field needs to know and do. It changes only when the record is loaded again or
  // the language view changes, so a keystroke in one field does not redraw the others.
  const env = useMemo(() => ({
    user, canEdit, fullWrite: !!perms.fullWrite, defaultLocale: dl, view, slugPrefix,
    translation: doc.translation || {},
    today: todayIn(config.timezone || 'Asia/Tbilisi'),
    set: (row, path, value) => dispatch({ type: 'set', row, path, value }),
    addRefs: (more) => dispatch({ type: 'refs', refs: more }),
    remind: () => dispatch({ type: 'remind' }),
  }), [user, canEdit, perms.fullWrite, dl, view, slugPrefix, doc, config.timezone, dispatch]);

  const messages = useMemo(() => rowMessages(state.errors, state.dismissed, (e) => problemText(e, errorText)), [state.errors, state.dismissed]);
  const labelFor = useCallback((path) => labelForPath(def, path), [def]);
  const setView = (next) => dispatch({ type: 'view', view: next });
  const compareWith = (locale) => setView({ locale, compare: locale });
  const openLayer = (name) => () => editor.setLayer(name);
  const closeLayer = () => editor.setLayer(null);

  // The "more" menu, made when it opens: what can be done depends on the record's state and on
  // this person's rights.
  const moreItems = () => {
    const items = [];
    if (trashed) {
      if (perms.trash) items.push({ label: t('restore'), ic: 'undo', onClick: editor.restore });
      if (perms.destroy) items.push({ label: t('destroy'), ic: 'trash', danger: true, onClick: editor.destroy });
      return items;
    }
    if (def.drafts && perms.publish) items.push({ label: t('schedule'), ic: 'calendar', on: !!doc.publishAt, onClick: openLayer('schedule') });
    if (def.drafts && perms.publish && doc.status === 'published') items.push({ label: t('unpublish'), ic: 'eye', onClick: editor.unpublish });
    if (!isGlobal && perms.create && collection !== 'media') items.push({ label: t('duplicate'), ic: 'copy', onClick: editor.duplicate });
    if (items.length) items.push({ sep: true });
    items.push({ label: t('versions'), ic: 'history', onClick: openLayer('versions') });
    if (!isGlobal) items.push({ label: t('history'), ic: 'clock', onClick: openLayer('history') });
    if (!isGlobal && perms.trash) items.push({ sep: true }, { label: t('toBin'), ic: 'trash', danger: true, onClick: editor.trash });
    return items;
  };

  const mayTranslate = (locale) => canEdit && (!!perms.fullWrite || (user.role === 'translator' && (user.locales || []).includes(locale)));
  const confirmTranslation = async (locale) => {
    if (await editor.save({ reviewed: { locale }, quiet: true })) toast(t('translationConfirmed'));
  };

  // The check and the usage list are asked for again after every answer from the server; the
  // count of answers in their keys is what makes them start over.
  const aside = [
    !isNew ? h(StatusPanel, { key: 'status', doc, def, trashed, perms, route, config, onSchedule: openLayer('schedule') }) : null,
    def.drafts && !isNew && !trashed
      ? h(CheckPanel, { key: `check:${state.loads}`, url: `${base}/${doc.id}/check`, doc, dirty: state.dirty, labelFor, onFocus: editor.focusError })
      : !isNew && (doc.warnings || []).length ? h(WarningsPanel, { key: 'warnings', warnings: doc.warnings, labelFor, onFocus: editor.focusError }) : null,
    localized && !isNew && others.length
      ? h(TranslationsPanel, {
        key: 'translations', locales: others, translation: doc.translation, mayTranslate, labelFor,
        onCompare: compareWith,
        onFocusField: (locale, path) => { compareWith(locale); dispatch({ type: 'reveal', path }); },
        onConfirm: confirmTranslation,
      }) : null,
    hasSeo ? h(SeoPanel, { key: 'seo', def, collection, data, doc, refs, locale: view.compare || view.locale, route, config }) : null,
    !isGlobal && !isNew && SHOWS_USAGE.has(collection) ? h(UsagePanel, { key: `usage:${state.loads}`, url: `${base}/${doc.id}/references` }) : null,
  ].filter(Boolean);

  return h(Fragment, null,
    h(EditBar, {
      def, doc, isGlobal, isNew, trashed, canEdit, perms, listHash, dirty: state.dirty, moreItems,
      title: titleOf({ def, data, isGlobal, isNew, defaultLocale: dl }),
      onSave: () => editor.save(), onPublish: editor.publish,
    }),
    h('div', { className: cx('edit-grid', !aside.length && 'is-wide') },
      h('div', { className: 'stack' },
        h(Notices, { def, doc, user, isGlobal, trashed, canEdit, perms, onRestore: editor.restore }),
        h(ErrorSummary, { errors: state.errors, labelFor, onFocus: editor.focusError }),
        collection === 'media' && data.url ? h(MediaPreview, { def, data, defaultLocale: dl }) : null,
        h('div', { className: 'card' },
          localized ? h(LangBar, { locales, defaultLocale: dl, view, translation: doc.translation, onView: setView }) : null,
          h(RecordForm, {
            def, data, env, messages, refs, tab: state.tab, errors: state.errors, reveal: state.reveal,
            slugSource: slugSourceOf(def, data, dl),
            onTab: (key) => dispatch({ type: 'tab', key }),
          }))),
      aside.length ? h('div', { className: 'edit-aside' }, aside) : null),
    editor.layer === 'schedule' ? h(ScheduleDialog, { publishAt: doc.publishAt, onSchedule: editor.setSchedule, onClose: closeLayer }) : null,
    editor.layer === 'versions' ? h(VersionsDrawer, {
      url: isGlobal ? `${base}/versions` : `${base}/${doc.id}/versions`,
      canRestore: !isGlobal && canEdit && !!perms.fullWrite, onRestore: editor.restoreVersion, onClose: closeLayer,
    }) : null,
    editor.layer === 'history' ? h(HistoryDrawer, { url: `${base}/${doc.id}/history`, locales, labelFor, onClose: closeLayer }) : null,
    editor.problem ? h(ProblemDialog, { problem: editor.problem, onReload: editor.reload, onClose: () => editor.setProblem(null) }) : null);
}
