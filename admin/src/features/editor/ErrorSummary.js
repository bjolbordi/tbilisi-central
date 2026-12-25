import { createElement as h } from 'react';
import { NoticeBox } from '../../components/NoticeBox.js';
import { t, errorText } from '../../lib/i18n.js';
import { problemText } from './editorModel.js';

// The reasons the server refused a save or a publication, listed above the form. Each line leads
// to its field. The box keeps its place in the page while there is nothing in it.
//   errors: placed errors (see formState.js)    onFocus(rawError)
export function ErrorSummary({ errors, labelFor, onFocus }) {
  return h('div', { hidden: !errors.length },
    errors.length ? h(NoticeBox, { kind: 'bad', icon: 'alert', role: 'alert' }, h('div', null,
      h('b', null, t('errorsTitle', { n: errors.length })),
      h('ul', null, errors.map((e, i) => h('li', { key: i },
        h('button', { type: 'button', onClick: () => onFocus(e.raw) }, `${labelFor(e.raw.path)}: ${problemText(e.raw, errorText)}`)))))) : null);
}
