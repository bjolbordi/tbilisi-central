import { useEffect, useReducer, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { useConfirm } from '../../app/DialogProvider.js';
import { useLatest } from '../../hooks/useLatest.js';
import { get, post, put, forbidden } from '../../lib/api.js';
import { t, apiErrorText, firstErrorText } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';
import { formReducer, initialForm, blankData } from './formState.js';

// The content language the editor opens in: the one the address asks for, else (for a translator)
// their own language beside Georgian, else Georgian alone.
function firstView(query, user, defaultLocale, others) {
  if (others.includes(query.lang)) return { locale: query.lang, compare: query.lang };
  if (user.role === 'translator') {
    const mine = (user.locales || []).find((l) => others.includes(l));
    if (mine) return { locale: mine, compare: mine };
  }
  return { locale: defaultLocale, compare: null };
}

function firstTab(def, asked) {
  const keys = def.tabs && def.tabs.length ? def.tabs.map((x) => x.key) : ['main'];
  return keys.includes(asked) ? asked : keys[0];
}

// A record that does not exist yet: the schema's defaults, and the rights of "create".
const blankDoc = (def, permissions) => ({ id: null, data: blankData(def), status: 'draft', dirty: false, translation: {}, warnings: [], attentionItems: [], refs: {}, permissions });

// Everything the editor page does with its record: loading it, the form's state, and each action
// with the server (save, publish, schedule, bin, restore a version ...). The page draws; this decides.
//
// Returns:
//   state        the form state (see formState.js); state.doc is null until the record is here
//   loadError    why the record could not be opened, if it could not
//   isNew, trashed, canEdit, perms
//   dispatch     for the form's own changes (a value, the tab, the language view)
//   focusError   bring the field a problem is about into view
//   layer        the drawer or dialog that is open: 'schedule' | 'versions' | 'history' | null
//   problem      a refusal that needs its own dialog: { type: 'conflict' | 'referenced', ... } | null
//   and the actions, each returning a promise.
export function useRecordEditor({ isGlobal, collection, id, query, def }) {
  const { schema, config, user } = useSession();
  const { navigate, replaceSilently } = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const base = isGlobal ? `/g/${collection}` : `/c/${collection}`;
  const listHash = `#/c/${collection}`;
  const dl = config.defaultLocale;

  const [state, dispatch] = useReducer(
    (s, action) => formReducer(def, s, action), null,
    () => initialForm({ view: firstView(query, user, dl, config.locales.filter((l) => l !== dl)), tab: firstTab(def, query.tab) }),
  );
  const [loadError, setLoadError] = useState(null);
  const [layer, setLayer] = useState(null);
  const [problem, setProblem] = useState(null);
  // The actions below run across several answers from the server. They read the state as it is
  // when they need it, not as it was when the button was drawn.
  const live = useLatest(state);

  const isNewDoc = (doc) => !isGlobal && !doc.id;
  const mayEditDoc = (doc) => !doc.deletedAt && !!(isNewDoc(doc) ? doc.permissions?.create : doc.permissions?.update);

  // Open the record. This page is made anew for every address, so this runs once.
  useEffect(() => {
    let wanted = true;
    (async () => {
      try {
        let doc;
        if (!isGlobal && id === 'new') {
          const permissions = schema.permissions.collections[collection];
          if (!permissions.create) throw forbidden();
          doc = blankDoc(def, permissions);
        } else {
          doc = await get(isGlobal ? base : `${base}/${id}`);
        }
        if (!wanted) return;
        dispatch({ type: 'load', doc });
        if (query.focus) dispatch({ type: 'reveal', path: query.focus });
      } catch (err) {
        if (wanted) setLoadError(err);
      }
    })();
    return () => { wanted = false; };
  }, [isGlobal, collection, id, base, def, schema, query.focus]);

  const loaded = (doc) => { dispatch({ type: 'load', doc }); return doc; };

  // A problem with one field: switch to its language if it is not on screen, then go to the field.
  const focusError = (e) => {
    const { view } = live.current;
    if (e.locale && e.locale !== dl && view.compare !== e.locale && view.locale !== e.locale) dispatch({ type: 'view', view: { locale: e.locale, compare: e.locale } });
    dispatch({ type: 'reveal', path: e.path });
  };

  // What to do with a refusal: put field problems on the form, ask about a conflict, list what
  // still points to the record, or simply say what went wrong.
  const failed = (err) => {
    if (err.code === 'invalid' && err.data.errors) {
      dispatch({ type: 'errors', errors: err.data.errors });
      toast(t('fixErrors'), 'bad');
      if (err.data.errors[0]) focusError(err.data.errors[0]);
    } else if (err.code === 'fieldForbidden' && err.data.denied) {
      dispatch({ type: 'errors', errors: err.data.denied });
      toast(t('err.fieldForbidden'), 'bad');
    } else if (err.code === 'conflict') {
      setProblem({ type: 'conflict', name: err.data.updatedBy || '?' });
    } else if (err.code === 'referenced') {
      setProblem({ type: 'referenced', references: err.data.references || [] });
    } else {
      toast(apiErrorText(err), 'bad');
    }
  };

  // Resolves with the saved record, or null when the save was refused.
  //   reviewed: { locale } confirms that a translation still matches its changed source
  //   quiet: no "saved" message, for a save that is a step of something else
  const save = async ({ reviewed = null, quiet = false } = {}) => {
    const { doc, data } = live.current;
    if (!mayEditDoc(doc)) return null;
    try {
      const created = isNewDoc(doc);
      const saved = isGlobal ? await put(base, { data, baseUpdatedAt: doc.updatedAt, reviewed })
        : created ? await post(base, { data })
          : await put(`${base}/${doc.id}`, { data, baseUpdatedAt: doc.updatedAt, reviewed });
      loaded(saved);
      // The page stays; only the address learns the new record's id.
      if (created) replaceSilently(`#/c/${collection}/${saved.id}`);
      if (!quiet) toast(created ? t('created') : def.drafts && saved.status === 'published' && saved.dirty ? t('savedNotPublished') : t('saved'));
      return saved;
    } catch (err) {
      failed(err);
      return null;
    }
  };

  // One of the record's own actions on the server. Resolves with the answer, or null if refused.
  const act = async (action, docId, body = {}) => {
    try {
      return await post(`${base}/${docId}/${action}`, body);
    } catch (err) {
      failed(err);
      return null;
    }
  };

  // The record as the server has it now, after saving first if there is anything to save.
  const savedFirst = async ({ alsoNew = false } = {}) => {
    const { doc, dirty } = live.current;
    return dirty || (alsoNew && isNewDoc(doc)) ? save({ quiet: true }) : doc;
  };

  const publish = async () => {
    const doc = await savedFirst({ alsoNew: true });
    if (!doc) return;
    const res = await act('publish', doc.id);
    if (res) { loaded(res); toast(t('published')); }
  };

  const unpublish = async () => {
    if (!(await confirm({ title: t('unpublish'), text: t('unpublishText'), confirm: t('unpublish') }))) return;
    const res = await act('unpublish', live.current.doc.id);
    if (res) { loaded(res); toast(t('unpublished')); }
  };

  const restore = async () => {
    const res = await act('restore', live.current.doc.id);
    if (res) { loaded(res); toast(t('restored')); }
  };

  const trash = async () => {
    if (!(await confirm({ title: t('toBin'), text: t('toBinText'), confirm: t('toBin'), danger: true }))) return;
    if (await act('trash', live.current.doc.id)) { toast(t('movedToBin')); navigate(listHash, { force: true }); }
  };

  const destroy = async () => {
    if (!(await confirm({ title: t('destroy'), text: t('destroyText'), confirm: t('destroy'), danger: true }))) return;
    if (await act('destroy', live.current.doc.id)) { toast(t('destroyed')); navigate(`${listHash}?trashed=1`, { force: true }); }
  };

  const duplicate = async () => {
    const doc = await savedFirst();
    if (!doc) return;
    const copy = await act('duplicate', doc.id);
    if (copy) { toast(t('duplicated')); navigate(`#/c/${collection}/${copy.id}`, { force: true }); }
  };

  // at: an ISO moment to publish at, or null to cancel the plan. Resolves true when it is done.
  const setSchedule = async (at) => {
    const doc = at ? await savedFirst() : live.current.doc;
    if (!doc) return false;
    try {
      loaded(await post(`${base}/${doc.id}/schedule`, { at }));
      toast(at ? t('scheduledFor', { date: fmtDate(at, true) }) : t('scheduleCancelled'));
      return true;
    } catch (err) {
      toast(firstErrorText(err), 'bad');
      return false;
    }
  };

  const restoreVersion = async (version) => {
    try {
      const doc = await post(`${base}/${live.current.doc.id}/versions/${version.id}/restore`);
      setLayer(null);
      loaded(doc);
      toast(t('versionRestored'));
    } catch (err) {
      setLayer(null);
      failed(err);
    }
  };

  // Take the record from the server again, dropping what was typed (after a conflict).
  const reload = async () => {
    try {
      loaded(await get(isGlobal ? base : `${base}/${live.current.doc.id}`));
    } catch (err) {
      toast(apiErrorText(err), 'bad');
    }
  };

  const doc = state.doc;
  const isNew = !!doc && isNewDoc(doc);
  return {
    state, dispatch, loadError, base, listHash,
    isNew, trashed: !!doc?.deletedAt, canEdit: !!doc && mayEditDoc(doc), perms: doc?.permissions || {},
    focusError, save, publish, unpublish, restore, trash, destroy, duplicate, setSchedule, restoreVersion, reload,
    layer, setLayer, problem, setProblem,
  };
}
