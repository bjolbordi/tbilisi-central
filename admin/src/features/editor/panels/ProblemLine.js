import { createElement as h } from 'react';
import { Icon } from '../../../components/Icon.js';
import { errorText } from '../../../lib/i18n.js';
import { problemText } from '../editorModel.js';

// One problem in a checklist: a mark, and a button that leads to the field it is about.
//   kind: 'bad' (stands in the way of publishing) | 'warn' (worth a look)
export function ProblemLine({ kind, problem, labelFor, onFocus }) {
  return h('li', null,
    h('span', { className: `ic-${kind}` }, h(Icon, { name: kind === 'bad' ? 'x' : 'alert', size: 15 })),
    h('button', { type: 'button', onClick: () => onFocus(problem) }, `${labelFor(problem.path)}: ${problemText(problem, errorText)}`));
}
