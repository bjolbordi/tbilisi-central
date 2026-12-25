import { createElement as h, createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getLang, setLang as applyLang } from '../lib/i18n.js';

const I18nContext = createContext({ lang: 'ka', setLang: () => {} });

// const { lang, setLang } = useI18n();
export const useI18n = () => useContext(I18nContext);

// The interface language (ka or en). The words themselves are read with t() from lib/i18n.js.
// The app draws everything under a key made of this language (see App), so a switch rebuilds the
// whole interface: no component can be left showing the old language, and every page loads its
// data again in the new one.
export function I18nProvider({ children }) {
  const [lang, setState] = useState(getLang);
  const setLang = useCallback((l) => setState(applyLang(l)), []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return h(I18nContext.Provider, { value }, children);
}
