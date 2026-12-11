// Main screen: TaskNotes-style agenda. Date heading, then the cards for that date.
import { h, fill } from './dom.js';
import { buildAgenda } from '../core/agenda.js';
import { todayDn } from '../core/dates.js';
import { glyphText } from '../core/zodiac.js';
import { fullName, initials, hueIndex } from '../core/person.js';
import { state } from '../store.js';
import { T, fmt, zodiacText } from '../texts.js';

const ui = { filter: 'all', query: '' }; // survives re-renders while the app is open

// "🌸 Name days today: Ādams, Ieva". today: { names: [...], unlisted: true|false } or null.
export function todayNamesLine(today) {
  if (!today) return null;
  const names = [...today.names, today.unlisted ? T.agenda.unlistedToday : null].filter(Boolean).join(', ');
  return [T.agenda.namedaysToday, h('strong', {}, names)];
}

// cards: optional onboarding cards (install, reminders).
export function renderAgenda(view, { due = [], cards = [], todayNames = null } = {}) {
  const A = T.agenda;
  const list = h('div', { class: 'agenda', id: 'agenda-list' });
  const drawList = () => fill(list, agendaItems());
  const controls = state.people.length
    ? h('div', { class: 'controls' },
        h('div', { class: 'chips', role: 'group', 'aria-label': A.filterLabel },
          [['all', A.all], ['birthday', A.birthdays], ['nameday', A.namedays]].map(([value, label]) =>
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
        h('input', { class: 'search', type: 'search', placeholder: A.search, 'aria-label': A.searchLabel, value: ui.query, oninput: (e) => { ui.query = e.target.value; drawList(); } }),
      )
    : null;
  drawList();
  fill(view, h('p', { class: 'today-names', id: 'today-names' }, todayNamesLine(todayNames)), due.length ? dueBanner(due) : null, cards, controls, list, h('a', { class: 'fab', href: '#/new', 'aria-label': A.addPerson }, '+'));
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
    out.push(h('section', { class: 'day' }, h('h2', { class: 'day-head' }, h('span', { class: 'day-label' }, T.agenda.noDates)), undated.map((p) => card({ kind: 'none', person: p, openGifts: 0 }))));
  }
  if (out.length === 0) out.push(h('p', { class: 'muted center' }, T.agenda.nobodyMatches));
  return out;
}

function card(it) {
  const p = it.person;
  const sub =
    it.kind === 'birthday' ? [it.turning ? T.turns(it.turning) : T.birthday, ' · ', h('span', { class: 'nowrap' }, h('span', { class: 'zglyph' }, glyphText(it.zodiac)), ' ', zodiacText(it.zodiac).name)]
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
    it.openGifts ? h('span', { class: 'gift-count', 'aria-label': T.agenda.giftCount(it.openGifts) }, `🎁 ${it.openGifts}`) : null,
  );
}

function emptyState() {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-art', 'aria-hidden': 'true' }, '🎀'),
    h('h2', {}, T.agenda.emptyTitle),
    h('p', { class: 'muted' }, T.agenda.emptyBody),
    h('a', { class: 'btn primary', href: '#/new' }, T.agenda.addFirst),
  );
}

function dueBanner(due) {
  const box = h('section', { class: 'due', 'aria-label': T.agenda.comingUpLabel },
    h('div', { class: 'due-head' }, h('span', {}, T.agenda.comingUp), h('button', { class: 'icon-btn small', 'aria-label': T.agenda.dismiss, onclick: () => box.remove() }, '✕')),
    due.map((d) => h('a', { class: 'due-item', href: `#/p/${encodeURIComponent(d.personId)}` }, h('strong', {}, d.title), h('span', { class: 'muted' }, d.body))),
  );
  return box;
}
