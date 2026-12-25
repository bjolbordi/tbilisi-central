import { createElement as h, useRef, useState } from 'react';
import { Modal } from '../../components/Modal.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { t } from '../../lib/i18n.js';
import { toLocalInput } from './editorModel.js';

// Choose the moment a record will publish itself, or cancel a moment chosen before.
//   publishAt: the moment planned now, if any    onSchedule(isoOrNull): resolves true when done
export function ScheduleDialog({ publishAt, onSchedule, onClose }) {
  const [value, setValue] = useState(publishAt ? toLocalInput(publishAt) : '');
  const [earliest] = useState(() => toLocalInput(new Date().toISOString()));
  const inputRef = useRef(null);

  const schedule = async () => {
    const when = value ? new Date(value) : null;
    if (!when || Number.isNaN(when.getTime())) { inputRef.current?.focus(); return; }
    if (await onSchedule(when.toISOString())) onClose();
  };
  const cancelPlan = async () => { if (await onSchedule(null)) onClose(); };

  return h(Modal, {
    title: t('schedule'), onClose,
    footer: [
      h(Button, { key: 'cancel', onClick: onClose }, t('cancel')),
      publishAt ? h(ActionButton, { key: 'off', kind: 'danger', action: cancelPlan }, t('unschedule')) : null,
      h(ActionButton, { key: 'on', kind: 'primary', action: schedule }, t('schedule')),
    ],
  },
  h('label', { className: 'field' },
    h('div', { className: 'field-label' }, t('scheduleAt')),
    h('input', { ref: inputRef, className: 'input', type: 'datetime-local', value, min: earliest, onChange: (e) => setValue(e.target.value) }),
    h('div', { className: 'field-help' }, t('scheduleHelp'))));
}
