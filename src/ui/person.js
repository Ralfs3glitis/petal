// ONE screen for adding and editing a person.
//   renderPersonScreen(view, id)
//   - id matches a saved person -> EDIT mode: prefilled, every change autosaves, Delete button
//   - anything else (null, unknown id) -> ADD mode: blank draft, nothing is saved until "Add"
import { h, fill, toast, confirmDialog } from './dom.js';
import { newPersonDraft, validatePerson, fullName, initials, hueIndex, newId } from '../core/person.js';
import { reminderEditor } from './reminders.js';
import { zodiacFor, glyphText } from '../core/zodiac.js';
import { resolveNameday } from '../core/namedays.js';
import { parseMmdd, mmdd, todayDn, isoFromDn, nextObservanceDn, daysInMonth } from '../core/dates.js';
import { getLookup } from '../calendars.js';
import { state, getPerson, savePerson, deletePerson } from '../store.js';
import { T, fmt, ageLine, zodiacText } from '../texts.js';


export function renderPersonScreen(view, id, { goHome }) {
  const P = T.person;
  const existing = id ? getPerson(id) : null;
  const mode = existing ? 'edit' : 'add';
  const draft = existing ? structuredClone(existing) : newPersonDraft(state.settings);
  let candidates = []; // name-day matches for the current first name
  let saveTimer = null;
  let closed = false; // after Delete/leave: never save again (app.js calls flush() on every route change)

  // ----- saving -----
  const errorsBox = h('p', { class: 'form-error', role: 'alert' });
  const valid = () => {
    const errors = Object.values(validatePerson(draft, new Date(), T.validation));
    errorsBox.textContent = errors[0] ?? '';
    return errors.length === 0;
  };
  const changed = () => {
    refreshSummary();
    if (mode === 'edit') {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => valid() && savePerson(structuredClone(draft)), 300);
    }
  };
  const flush = async () => {
    clearTimeout(saveTimer);
    if (closed || mode !== 'edit') return;
    if (valid()) await savePerson(structuredClone(draft));
  };
  const add = async () => {
    if (!valid()) return;
    await savePerson(structuredClone(draft));
    closed = true;
    toast(P.saved);
    goHome();
  };
  const leave = async () => {
    if (mode === 'edit') {
      if (!valid()) toast(P.notSaved(errorsBox.textContent));
      await flush();
    } else if (draft.firstName.trim() && !(await confirmDialog(P.discard, P.discardButton, true))) return;
    closed = true;
    goHome();
  };
  const remove = async () => {
    if (!(await confirmDialog(P.confirmDelete(fullName(draft)), T.delete, true))) return;
    closed = true;
    clearTimeout(saveTimer);
    await deletePerson(draft.id);
    toast(P.deleted);
    goHome();
  };

  // ----- summary card (live) -----
  const summary = h('section', { class: 'summary' });
  function refreshSummary() {
    const z = draft.birth ? zodiacText(zodiacFor(draft.birth.month, draft.birth.day)) : null;
    const nd = draft.nameday.mode !== 'none' && draft.nameday.month
      ? `🌸 ${fmt.dayMonth(draft.nameday.month, draft.nameday.day)} · ${fmt.inDays(nextObservanceDn(draft.nameday.month, draft.nameday.day, todayDn()) - todayDn())}`
      : null;
    fill(summary, h('span', { class: `avatar big a${hueIndex(draft.id)}`, 'aria-hidden': 'true' }, draft.firstName.trim() ? initials(draft) : '🎀'),
      h('div', { class: 'summary-text' },
        h('strong', { class: 'summary-name' }, fullName(draft) || P.newPerson),
        draft.birth ? h('span', {}, '🎂 ', ageLine(draft)) : null,
        nd ? h('span', {}, nd) : null,
        z ? h('span', { class: `zodiac ${z.element}` }, h('span', { class: 'zglyph' }, glyphText(z)), ` ${z.name}`) : null,
        z ? h('small', { class: 'muted' }, z.vibe) : null,
      ),
    );
  }

  // ----- name fields -----
  const nameField = (key, label, required) =>
    h('label', { class: 'field' },
      h('span', { class: 'label' }, label),
      h('input', {
        type: 'text', value: draft[key], required, maxlength: 60, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'next',
        oninput: (e) => {
          draft[key] = e.target.value;
          if (key === 'firstName') lookupNameday();
          changed();
        },
      }),
    );

  // ----- birthday: day + month selects, optional year -----
  // `birth` keeps half-finished input (day picked, month not yet); draft.birth is set only when both exist.
  const birth = { day: draft.birth?.day ?? null, month: draft.birth?.month ?? null, year: draft.birth?.year ?? null };
  const birthBox = h('div', { class: 'row3' });
  function syncBirth() {
    let clamped = false;
    if (birth.day && birth.month && birth.day > daysInMonth(2000, birth.month)) {
      birth.day = daysInMonth(2000, birth.month); // 31 + February -> 29
      clamped = true;
    }
    draft.birth = birth.day && birth.month ? { ...birth } : null;
    if (clamped) drawBirth();
    drawReminders();
    changed();
  }
  function drawBirth() {
    fill(birthBox, dayMonthSelects(birth.day, birth.month, (day, month) => {
        Object.assign(birth, { day, month });
        syncBirth();
      }),
      h('input', {
        type: 'text', inputmode: 'numeric', maxlength: 4, placeholder: P.yearOptional, 'aria-label': P.yearOptional, value: birth.year ?? '',
        oninput: (e) => {
          const y = e.target.value.trim();
          birth.year = /^\d{4}$/.test(y) ? Number(y) : null;
          syncBirth();
        },
      }),
    );
  }

  // ----- name day: auto from the first name, or a candidate, a picked date, or none -----
  const ndBox = h('div', { class: 'stack' });
  let lookupTimer = null;
  // Set when the user chooses "Pick a date…": keeps the day + month selects open even when that date is
  // also a candidate's. (mode 'manual' alone cannot tell: it also means "a non-default candidate".)
  let pickingDate = false;
  function lookupNameday() {
    clearTimeout(lookupTimer);
    lookupTimer = setTimeout(async () => {
      const lookup = await getLookup(draft.nameday.calendar);
      candidates = draft.firstName.trim() ? resolveNameday(draft.firstName, lookup) : [];
      const n = draft.nameday;
      if (n.mode === 'auto') {
        const best = candidates[0];
        const md = best ? parseMmdd(best.key) : null;
        const next = { month: md?.month ?? null, day: md?.day ?? null, name: best?.name ?? null, tier: best?.tier ?? null };
        const differs = next.month !== n.month || next.day !== n.day || next.name !== n.name || next.tier !== n.tier;
        Object.assign(n, next);
        if (differs) changed(); // opening a person must not trigger a save by itself
      }
      drawNameday();
      drawReminders();
    }, 200);
  }
  function drawNameday() {
    const n = draft.nameday;
    const key = n.month ? mmdd(n.month, n.day) : null;
    const current = n.mode === 'none' ? 'none'
      : n.mode === 'manual' && pickingDate ? 'manual'
      : key && candidates.some((c) => c.key === key) ? `c:${key}`
      : n.mode === 'manual' ? 'manual' : 'pending';
    const options = [
      current === 'pending' ? h('option', { value: 'pending', disabled: true }, draft.firstName.trim() ? P.lookingUp : P.typeFirstName) : null,
      ...candidates.map((c, i) => {
        const md = parseMmdd(c.key);
        return h('option', { value: `c:${c.key}` }, `${fmt.dayMonth(md.month, md.day)}${c.name ? ` · ${c.name}` : ''} (${P.tier[c.tier]})${i === 0 ? ' ✓' : ''}`);
      }),
      h('option', { value: 'manual' }, P.pickDate),
      h('option', { value: 'none' }, P.noNameday),
    ];
    const select = h('select', {
      'aria-label': T.nameday, value: current,
      onchange: (e) => {
        const v = e.target.value;
        pickingDate = v === 'manual';
        if (v === 'none') Object.assign(n, { mode: 'none' });
        else if (v === 'manual') Object.assign(n, { mode: 'manual', tier: 'manual', name: null, month: n.month ?? 1, day: n.day ?? 1 });
        else {
          const idx = candidates.findIndex((c) => `c:${c.key}` === v);
          const md = parseMmdd(candidates[idx].key);
          Object.assign(n, { mode: idx === 0 ? 'auto' : 'manual', month: md.month, day: md.day, name: candidates[idx].name, tier: candidates[idx].tier });
        }
        drawNameday();
        drawReminders();
        changed();
      },
    }, options);
    fill(ndBox, select,
      current === 'manual'
        ? dayMonthSelects(n.day, n.month, (day, month) => {
            if (day && month) Object.assign(n, { day, month });
            changed();
          })
        : null,
    );
  }

  // ----- reminders (TaskNotes-style list per event type) -----
  const remBox = h('div', { class: 'stack' });
  function drawReminders() {
    const kinds = [draft.birth ? 'birthday' : null, draft.nameday.mode !== 'none' && draft.nameday.month ? 'nameday' : null].filter(Boolean);
    fill(remBox, kinds.map((kind) =>
      reminderEditor(P.remindersFor(kind), draft.reminders[kind], (next) => {
        draft.reminders[kind] = next;
        drawReminders();
        changed();
      })));
  }

  // ----- gift ideas: belong to the person, kept across years -----
  const giftList = h('ul', { class: 'gifts' });
  function drawGifts() {
    const sorted = [...draft.gifts].sort((a, b) => (a.given ? 1 : 0) - (b.given ? 1 : 0) || (b.given ?? 0) - (a.given ?? 0));
    fill(giftList, ...sorted.map((g) =>
        h('li', { class: 'gift' + (g.given ? ' given' : '') },
          h('label', { class: 'gift-check' },
            h('input', {
              type: 'checkbox', checked: Boolean(g.given), 'aria-label': P.givenLabel,
              onchange: (e) => {
                g.given = e.target.checked ? new Date().getFullYear() : null;
                drawGifts();
                changed();
              },
            }),
            h('span', { class: 'gift-text' }, g.text),
          ),
          g.given ? h('span', { class: 'tag' }, P.given(g.given)) : null,
          h('button', {
            class: 'icon-btn small', type: 'button', 'aria-label': P.deleteIdea,
            onclick: () => {
              draft.gifts = draft.gifts.filter((x) => x !== g);
              drawGifts();
              changed();
            },
          }, '✕'),
        ),
      ),
    );
  }
  const giftInput = h('input', { class: 'gift-input', type: 'text', maxlength: 200, placeholder: P.giftPlaceholder, enterkeyhint: 'done', onkeydown: (e) => e.key === 'Enter' && addGift() });
  function addGift() {
    const text = giftInput.value.trim();
    if (!text) return;
    draft.gifts.unshift({ id: newId(), text, given: null, added: isoFromDn(todayDn()) });
    giftInput.value = '';
    drawGifts();
    changed();
  }

  // ----- assemble -----
  drawBirth();
  drawNameday();
  drawReminders();
  drawGifts();
  refreshSummary();
  if (draft.firstName) lookupNameday();

  fill(view, h('header', { class: 'screen-head' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: leave }, mode === 'edit' ? `‹ ${T.back}` : T.cancel),
      h('h1', {}, mode === 'edit' ? P.edit : P.newPerson),
      mode === 'add' ? h('button', { class: 'btn primary small', type: 'button', onclick: add }, T.add) : h('span', { class: 'autosave muted' }, P.autosaves),
    ),
    summary,
    h('section', { class: 'panel' }, nameField('firstName', P.firstName, true), nameField('lastName', P.lastName, false), errorsBox),
    h('section', { class: 'panel' }, h('span', { class: 'label' }, `🎂 ${T.birthday}`), birthBox),
    h('section', { class: 'panel' }, h('span', { class: 'label' }, `🌸 ${T.nameday}`), ndBox),
    h('section', { class: 'panel' }, remBox),
    h('section', { class: 'panel' },
      h('span', { class: 'label' }, `🎁 ${P.giftIdeas}`),
      h('div', { class: 'adder' }, giftInput, h('button', { class: 'btn primary small', type: 'button', onclick: addGift }, T.add)),
      giftList,
    ),
    mode === 'edit' ? h('button', { class: 'btn danger wide', type: 'button', onclick: remove }, P.deletePerson(draft.firstName)) : null,
  );
  return { flush }; // app.js calls flush() before navigating away (e.g. Android back button)
}

// Day + month <select>s. Feb 29 is allowed (the year decides validity elsewhere).
function dayMonthSelects(day, month, onChange) {
  const daySel = h('select', { 'aria-label': T.person.day, value: day ?? '', onchange: () => onChange(Number(daySel.value) || null, Number(monthSel.value) || null) },
    h('option', { value: '' }, T.person.day), Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1)));
  const monthSel = h('select', { 'aria-label': T.person.month, value: month ?? '', onchange: () => onChange(Number(daySel.value) || null, Number(monthSel.value) || null) },
    h('option', { value: '' }, T.person.month), Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1 }, fmt.monthName(i + 1))));
  return h('div', { class: 'row2' }, daySel, monthSel);
}
