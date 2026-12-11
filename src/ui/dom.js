// h('button', { class: 'btn', onclick: fn, 'aria-label': 'Add' }, 'Text', childNode, [more], null)
// Children that are strings become TEXT nodes, so names and gift ideas can never inject HTML.
// Never use innerHTML/outerHTML/insertAdjacentHTML with anything a user typed or imported.
// There is no `style` prop on purpose: the Content-Security-Policy blocks inline style attributes.
import { T } from '../texts.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'value') value = v; // set after children, so <select> options exist first
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = Boolean(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  fill(el, ...children);
  if (value !== undefined) el.value = String(value);
  return el;
}

// Replaces ALL children of `el`. Use this instead of el.replaceChildren(): the DOM turns a
// null child into the text "null", fill() skips null/false and flattens arrays.
export function fill(el, ...children) {
  const nodes = [];
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    nodes.push(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  el.replaceChildren(...nodes);
  return el;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// Promise<value | null> dialog built on <dialog> (native confirm() shows the site URL on iOS).
// choices: [{ label, value, kind: 'primary' | 'danger' | 'ghost' }], shown after a Cancel button.
// Cancel and the Escape key resolve null. Every button carries data-choice="<value>".
export function choiceDialog(message, choices) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('p', { class: 'dialog-text' }, message),
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn ghost', 'data-choice': 'cancel', onclick: () => close(null) }, T.cancel),
        choices.map((c) => h('button', { class: `btn ${c.kind ?? 'ghost'}`, 'data-choice': c.value, onclick: () => close(c.value) }, c.label)),
      ),
    );
    const close = (answer) => {
      dlg.close();
      dlg.remove();
      resolve(answer);
    };
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

// Promise<boolean>: Cancel or one OK button.
export function confirmDialog(message, okLabel = 'OK', danger = false) {
  return choiceDialog(message, [{ label: okLabel, value: 'ok', kind: danger ? 'danger' : 'primary' }]).then((v) => v === 'ok');
}
