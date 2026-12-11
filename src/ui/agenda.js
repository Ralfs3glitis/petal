// Main screen: TaskNotes-style agenda. Date heading, then the cards for that date.
import { h, fill } from './dom.js';
import { buildAgenda } from '../core/agenda.js';
import { todayDn } from '../core/dates.js';
import { glyphText } from '../core/zodiac.js';
import { fullName, initials, hueIndex } from '../core/person.js';
import { state } from '../store.js';
import { T, fmt } from '../texts.js';

const ui = { filter: 'all', query: '' }; // survives re-renders while the app is open

// cards: optional onboarding cards (install, reminders). todayNames: "Ādams, Ieva" or null.
export function renderAgenda(view, { due = [], cards = [], todayNames = null } = {}) {
  const list = h('div', { class: 'agenda', id: 'agenda-list' });
  const drawList = () => fill(list, agendaItems());
  const controls = state.people.length
    ? h('div', { class: 'controls' },
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Show' },
          [['all', 'All'], ['birthday', '🎂 Birthdays'], ['nameday', '🌸 Name days']].map(([value, label]) =>
            h('button', {
              class: 'chip' + (ui.filter === value ? ' on' : ''),
              'aria-pressed': String(ui.filter === value),
              onclick: (e) => {
                ui.filter = value;
                for (const b of e.currentTarget.parentElement.children) {
                  const on = b === e.currentTarget;
                  b.classList.toggle('on', on);
                  b.setAttribute('aria-pressed', String(on));
                }
                drawList();
              },
            }, label)),
        ),
        h('input', { class: 'search', type: 'search', placeholder: 'Search', 'aria-label': 'Search people', value: ui.query, oninput: (e) => { ui.query = e.target.value; drawList(); } }),
      )
    : null;
  drawList();
  fill(view, h('p', { class: 'today-names', id: 'today-names' }, todayNames ? ['🌸 Name days today: ', h('strong', {}, todayNames)] : null), due.length ? dueBanner(due) : null, cards, controls, list, h('a', { class: 'fab', href: '#/new', 'aria-label': 'Add person' }, '+'));
}

function agendaItems() {
  if (state.people.length === 0) return [emptyState()];
  const today = todayDn();
  const { groups, undated } = buildAgenda(state.people, today, ui);
  const out = groups.map((g) =>
    h('section', { class: 'day' + (g.daysAway === 0 ? ' today' : '') },
      h('h2', { class: 'day-head' },
        h('span', { class: 'day-label' }, g.daysAway === 0 ? `${T.today} 🎉` : g.daysAway === 1 ? T.tomorrow : fmt.date(g.dn)),
        h('span', { class: 'day-sub' }, g.daysAway <= 1 ? fmt.date(g.dn) : fmt.inDays(g.daysAway)),
      ),
      g.items.map(card),
    ),
  );
  if (undated.length) {
    out.push(h('section', { class: 'day' }, h('h2', { class: 'day-head' }, h('span', { class: 'day-label' }, T.noDates)), undated.map((p) => card({ kind: 'none', person: p, openGifts: 0 }))));
  }
  if (out.length === 0) out.push(h('p', { class: 'muted center' }, 'Nobody matches.'));
  return out;
}

function card(it) {
  const p = it.person;
  const sub =
    it.kind === 'birthday' ? [it.turning ? T.turns(it.turning) : T.birthday, ' · ', h('span', { class: 'zglyph' }, glyphText(it.zodiac)), ' ', it.zodiac.name]
    : it.kind === 'nameday' ? [T.nameday]
    : [];
  return h('a', { class: 'card', href: `#/p/${encodeURIComponent(p.id)}` },
    it.kind === 'none'
      ? h('span', { class: `badge avatar a${hueIndex(p.id)}`, 'aria-hidden': 'true' }, initials(p))
      : h('span', { class: `badge ${it.kind}`, 'aria-hidden': 'true' }, it.kind === 'birthday' ? '🎂' : '🌸'),
    h('span', { class: 'card-main' },
      h('span', { class: 'card-name' }, fullName(p)),
      sub.length ? h('span', { class: 'card-sub' }, sub) : null,
    ),
    it.openGifts ? h('span', { class: 'gift-count', 'aria-label': `${it.openGifts} gift ideas` }, `🎁 ${it.openGifts}`) : null,
  );
}

function emptyState() {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-art', 'aria-hidden': 'true' }, '🎀'),
    h('h2', {}, T.emptyTitle),
    h('p', { class: 'muted' }, T.emptyBody),
    h('a', { class: 'btn primary', href: '#/new' }, T.addFirst),
  );
}

function dueBanner(due) {
  const box = h('section', { class: 'due', 'aria-label': 'Reminders' },
    h('div', { class: 'due-head' }, h('span', {}, '🔔 Coming up'), h('button', { class: 'icon-btn small', 'aria-label': 'Dismiss', onclick: () => box.remove() }, '✕')),
    due.map((d) => h('a', { class: 'due-item', href: `#/p/${encodeURIComponent(d.personId)}` }, h('strong', {}, d.title), h('span', { class: 'muted' }, d.body))),
  );
  return box;
}
