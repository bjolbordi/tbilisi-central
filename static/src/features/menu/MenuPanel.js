import { createElement as h, Fragment } from 'react';
import { useSite } from '../../lib/site.js';
import { useMenuEntries } from './entries.js';
import { MenuFoot } from './MenuFoot.js';
import { PanelForm } from './forms/PanelForm.js';
import { TowerForm } from './forms/TowerForm.js';
import { CanopyForm } from './forms/CanopyForm.js';
import { LineForm } from './forms/LineForm.js';

const FORMS = { tower: TowerForm, canopy: CanopyForm, line: LineForm, panel: PanelForm };

export function MenuPanel({ form, path, onOpen, onHistory }) {
  const site = useSite();
  const entries = useMenuEntries({ onOpen, onHistory });
  return h(Fragment, null,
    h(FORMS[form], { key: form, entries, tour: site.tour }),
    h(MenuFoot, { path, onOpen }));
}
