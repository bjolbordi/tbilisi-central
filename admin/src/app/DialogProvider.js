import { createElement as h, createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from '../components/Modal.js';
import { Button } from '../components/Button.js';
import { t } from '../lib/i18n.js';

const ConfirmContext = createContext(async () => false);

// const confirm = useConfirm();
// if (!(await confirm({ title, text, confirm: 'Delete', danger: true }))) return;
// Answers true only when the confirming button is pressed; Cancel, Escape, the X and a click
// beside the dialog all answer false.
export const useConfirm = () => useContext(ConfirmContext);

function ConfirmDialog({ title, text, confirm = t('confirm'), danger = false, onAnswer }) {
  return h(Modal, {
    title,
    onClose: () => onAnswer(false),
    footer: [
      h(Button, { key: 'no', onClick: () => onAnswer(false) }, t('cancel')),
      h(Button, { key: 'yes', kind: danger ? 'danger' : 'primary', onClick: () => onAnswer(true) }, confirm),
    ],
  }, h('div', { className: 'stack' }, text ? h('p', { className: 'muted' }, text) : null));
}

// Yes-or-no questions asked from anywhere in the app. They are drawn here, at the top, so a
// question outlives the page that asked it (the "unsaved changes" question is answered while the
// page is on its way out).
export function DialogProvider({ children }) {
  const [questions, setQuestions] = useState([]);
  const nextId = useRef(1);
  const confirm = useCallback((options) => new Promise((resolve) => {
    const id = nextId.current++;
    setQuestions((list) => [...list, { id, options, resolve }]);
  }), []);
  const answer = (question, value) => {
    setQuestions((list) => list.filter((x) => x !== question));
    question.resolve(value);
  };
  return h(ConfirmContext.Provider, { value: confirm },
    children,
    questions.map((q) => h(ConfirmDialog, { key: q.id, ...q.options, onAnswer: (value) => answer(q, value) })));
}
