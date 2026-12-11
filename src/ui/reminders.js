// TaskNotes-style reminder list editor, used on the person screen AND for the default reminders.
// reminderEditor(label, list, onChange) — onChange(newList) gets a cleaned, sorted copy.
import { h } from './dom.js';
import { cleanReminders } from '../core/person.js';
import { T } from '../texts.js';

const PRESETS = [0, 1, 2, 3, 7, 14, 30];

export function reminderEditor(label, list, onChange) {
  const daysSel = h('select', { 'aria-label': 'When' },
    PRESETS.map((d) => h('option', { value: d }, T.reminderLabel({ days: d, time: '' }).replace(' · ', ''))),
    h('option', { value: 'custom' }, 'Custom…'));
  const customIn = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, placeholder: 'days', 'aria-label': 'Days before', hidden: true });
  daysSel.addEventListener('change', () => { customIn.hidden = daysSel.value !== 'custom'; });
  const timeIn = h('input', { type: 'time', value: '09:00', 'aria-label': 'Time' });
  const adder = h('div', { class: 'adder', hidden: true },
    daysSel, customIn, timeIn,
    h('button', {
      class: 'btn primary small', type: 'button',
      onclick: () => {
        const days = daysSel.value === 'custom' ? Number(customIn.value) : Number(daysSel.value);
        onChange(cleanReminders([...list, { days, time: timeIn.value || '09:00' }]));
      },
    }, T.add),
  );
  return h('div', { class: 'rem-group' },
    h('span', { class: 'label' }, label),
    h('div', { class: 'chips wrap' },
      list.map((r, i) =>
        h('span', { class: 'chip on' }, '🔔 ', T.reminderLabel(r),
          h('button', { class: 'chip-x', type: 'button', 'aria-label': 'Remove reminder', onclick: () => onChange(list.filter((_, j) => j !== i)) }, '✕'))),
      h('button', { class: 'chip', type: 'button', onclick: () => { adder.hidden = !adder.hidden; } }, T.addReminder),
    ),
    adder,
  );
}
