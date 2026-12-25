import { useEffect, useState } from 'react';
import { get, qs } from '../../lib/api.js';
import { t, L, getLang } from '../../lib/i18n.js';
import { fieldByPath } from '../../lib/schema.js';

// Filters that are not a field of the record but something the server works out.
const COMPUTED = ['status', 'translation', 'noLogo', 'noAlt'];

// The records a relation filter offers are asked for once per collection and interface language,
// and kept while the page is open.
const relationChoices = new Map();

function loadRelationChoices(collection) {
  const key = `${collection}:${getLang()}`;
  if (!relationChoices.has(key)) {
    const asked = get(`/c/${collection}${qs({ limit: 200, sort: 'title', locale: getLang() })}`)
      .then((res) => res.items.map((i) => ({ value: i.id, label: i.title })));
    asked.catch(() => relationChoices.delete(key));   // a failed answer is not kept
    relationChoices.set(key, asked);
  }
  return relationChoices.get(key);
}

export const filterLabel = (def, key) => (COMPUTED.includes(key) ? t(`f.${key}`) : L(fieldByPath(def, key)?.label) || key);

// The choices of one filter: [{ value, label }]. Empty when the filter has nothing to offer.
async function choicesFor(def, key, config) {
  if (key === 'status') return ['draft', 'published', 'changed'].map((v) => ({ value: v, label: t(`status.${v === 'changed' ? 'changedShort' : v}`) }));
  if (key === 'translation') {
    return config.locales.filter((l) => l !== config.defaultLocale)
      .flatMap((l) => ['missing', 'outdated', 'ok'].map((s) => ({ value: `${l}:${s}`, label: t(`tr.${s}`, { lang: t(l) }) })));
  }
  if (key === 'noLogo') return [{ value: '1', label: t('f.noLogo.1') }, { value: '0', label: t('f.noLogo.0') }];
  if (key === 'noAlt') return [{ value: '1', label: t('f.noAlt.1') }];
  const f = fieldByPath(def, key);
  if (!f) return [];
  if (f.type === 'boolean') return [{ value: '1', label: t('yes') }, { value: '0', label: t('no') }];
  if (f.options) return f.options.map((o) => ({ value: o.value, label: L(o.label) }));
  if (f.type === 'relation') return loadRelationChoices(f.relationTo);
  return [];
}

// The filters of a collection, ready to draw: [{ key, label, options }], in the schema's order.
// Null until every filter's choices are known, so the row of chips appears whole.
export function useFilters(def, config) {
  const [filters, setFilters] = useState(null);
  useEffect(() => {
    let wanted = true;
    Promise.all((def.filters || []).map(async (key) => {
      let options = [];
      try { options = await choicesFor(def, key, config); } catch { /* this chip is left out */ }
      return { key, label: filterLabel(def, key), options };
    })).then((all) => { if (wanted) setFilters(all.filter((f) => f.options.length)); });
    return () => { wanted = false; };
  }, [def, config]);
  return filters;
}
