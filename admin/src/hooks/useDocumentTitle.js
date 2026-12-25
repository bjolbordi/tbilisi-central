import { useEffect } from 'react';

// The browser tab's title while this page is shown.
export function useDocumentTitle(name) {
  useEffect(() => { if (name != null) document.title = `Tbilisi Central · ${name}`; }, [name]);
}
