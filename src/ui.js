/* Outils d'affichage : création d'éléments, fenêtres, messages, dates, texte mis en forme. */
import { icon } from './icons.js';

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

/* h('div.card', { onclick }, 'texte', autreElement) : le texte est toujours inséré comme texte (jamais comme HTML),
   sauf l'attribut html, réservé à du HTML déjà échappé (icônes, md(), linkify()). */
export function h(tag, attrs, ...kids) {
  const [t, ...parts] = tag.split(/(?=[.#])/);
  const el = document.createElement(/^[.#]/.test(t) ? 'div' : t || 'div');
  const cls = [];
  for (const p of /^[.#]/.test(t) ? [t, ...parts] : parts) if (p[0] === '#') el.id = p.slice(1); else cls.push(p.slice(1));
  if (cls.length) el.className = cls.join(' ');
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
export const ic = (name, cls) => h('span.ico', { html: icon(name, cls) });
export const clear = (el) => { el.replaceChildren(); return el; };
/* replaceChildren sans « null » écrit en toutes lettres : les morceaux absents (null, false) sont ignorés, les tableaux aplatis. */
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false).map((k) => (k instanceof Node ? k : String(k)))); return el; };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* Liens cliquables dans un texte libre (chat, idées, rendus). */
const URL_RE = /\bhttps?:\/\/[^\s<>"']+/g;
export function linkify(raw) {
  raw = String(raw ?? '');
  let out = '', i = 0, m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(raw))) {
    let u = m[0]; const tr = (u.match(/[.,;:!?)\]]+$/) || [''])[0]; u = u.slice(0, u.length - tr.length);
    out += esc(raw.slice(i, m.index)) + `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`;
    i = m.index + u.length; URL_RE.lastIndex = i;
  }
  return (out + esc(raw.slice(i))).replace(/\n/g, '<br>');
}

/* Mise en forme simple pour les textes de l'administrateur :
   # Titre, ## Sous-titre, - liste, 1. liste, **gras**, *italique*, `code`, [texte](https://…), liens nus. */
function inline(raw) {
  const L = [];
  let s = String(raw).replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => { L.push([t, u]); return `\u0001${L.length - 1}\u0001`; });
  s = s.replace(/\bhttps?:\/\/[^\s<>"'\u0001]+/g, (u) => { const tr = (u.match(/[.,;:!?)\]]+$/) || [''])[0]; u = u.slice(0, u.length - tr.length); L.push([u, u]); return `\u0001${L.length - 1}\u0001${tr}`; });
  s = esc(s)
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?![\w*])/g, '$1<i>$2</i>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => { const [t, u] = L[+i]; return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`; });
}
export function md(text) {
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  let out = '', list = null, para = [];
  const endPara = () => { if (para.length) { out += `<p>${para.map(inline).join('<br>')}</p>`; para = []; } };
  const endList = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const l of lines) {
    let m;
    if (!l.trim()) { endPara(); endList(); continue; }
    if ((m = l.match(/^(#{1,3})\s+(.*)$/))) { endPara(); endList(); const n = m[1].length + 1; out += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
    if ((m = l.match(/^\s*[-*•]\s+(.*)$/)) || (m = l.match(/^\s*(\d+)[.)]\s+(.*)$/))) {
      const kind = /^\s*\d/.test(l) ? 'ol' : 'ul'; const txt = kind === 'ol' ? m[2] : m[1];
      endPara(); if (list !== kind) { endList(); out += `<${kind}>`; list = kind; }
      out += `<li>${inline(txt)}</li>`; continue;
    }
    if (list) endList();
    para.push(l);
  }
  endPara(); endList();
  return out;
}

/* ---------- dates ---------- */
const DAY = 864e5;
export const fmtTime = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const fmtDate = (t, year = false) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
export const fmtLongDay = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function ago(t) {
  if (!t) return '';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (dayKey(t) === dayKey(Date.now())) return `aujourd’hui à ${fmtTime(t)}`;
  if (dayKey(t) === dayKey(Date.now() - DAY)) return `hier à ${fmtTime(t)}`;
  return `le ${fmtDate(t, new Date(t).getFullYear() !== new Date().getFullYear())} à ${fmtTime(t)}`;
}
/* Échéances au format 'AAAA-MM-JJ' (champ date) : pas de fuseau horaire. */
export function dueInfo(due) {
  if (!due) return null;
  const [y, m, d] = due.split('-').map(Number), end = new Date(y, m - 1, d, 23, 59, 59).getTime();
  const days = Math.ceil((new Date(y, m - 1, d).getTime() - new Date(new Date().toDateString()).getTime()) / DAY);
  const label = new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return { end, days, late: Date.now() > end, label: days === 0 ? 'aujourd’hui' : days === 1 ? 'demain' : `le ${label}` };
}
export const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
export const size = (b) => (b < 1024 ? b + ' o' : b < 1048576 ? Math.round(b / 1024) + ' Ko' : (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' Mo');

/* ---------- messages et fenêtres ---------- */
export function toast(msg, kind = '') {
  let box = $('#toasts'); if (!box) { box = h('div#toasts'); box.id = 'toasts'; document.body.append(box); }
  const t = h('div.toast' + (kind ? '.' + kind : ''), { role: 'status' }, msg);
  box.append(t);
  setTimeout(() => t.classList.add('out'), 3400);
  setTimeout(() => t.remove(), 3800);
}

/* Fenêtre modale. Chaque action : { label, kind, onClick } ; onClick peut être asynchrone,
   renvoyer false pour garder la fenêtre ouverte, ou lever une erreur (affichée, fenêtre gardée). */
export function modal({ title, body, actions = [], wide = false, onClose, cls = '' }) {
  let closed = false;
  const close = () => { if (closed) return; closed = true; wrap.classList.add('out'); document.removeEventListener('keydown', key); setTimeout(() => wrap.remove(), 160); onClose?.(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  const foot = actions.length ? h('div.modal-foot', actions.map((a) => {
    const b = h('button.btn' + (a.kind ? '.' + a.kind : ''), { type: 'button', onclick: async () => {
      if (b.disabled) return;
      const btns = $$('button', foot); btns.forEach((x) => (x.disabled = true)); b.classList.add('busy');
      try { const r = await a.onClick?.(); if (r !== false) close(); }
      catch (e) { toast(e?.message || String(e), 'bad'); }
      finally { btns.forEach((x) => (x.disabled = false)); b.classList.remove('busy'); }
    } }, a.icon ? ic(a.icon) : null, a.label);
    return b;
  })) : null;
  const wrap = h('div.modal-wrap', { onmousedown: (e) => { if (e.target === wrap) close(); } },
    h('div.modal' + (wide ? '.wide' : '') + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div.modal-head', h('h2', title), h('button.icon-btn', { type: 'button', onclick: close, 'aria-label': 'Fermer', html: icon('x') })),
      h('div.modal-body', body), foot));
  document.body.append(wrap);
  document.addEventListener('keydown', key);
  setTimeout(() => { const f = $('[autofocus], input:not([type=checkbox]):not([type=file]), textarea, select', wrap); if (f && matchMedia('(hover: hover)').matches) f.focus(); }, 40);
  return close;
}
export function confirmBox(text, { ok = 'Confirmer', danger = false, title = 'Confirmer' } = {}) {
  return new Promise((res) => {
    let answered = false;
    modal({ title, body: h('p', text), onClose: () => { if (!answered) res(false); },
      actions: [{ label: 'Annuler', kind: 'ghost', onClick: () => { answered = true; res(false); } }, { label: ok, kind: danger ? 'danger' : 'primary', onClick: () => { answered = true; res(true); } }] });
  });
}

/* ---------- formulaires ---------- */
export function field(label, input, hint) {
  return h('label.field', h('span.lab', label), input, hint ? h('span.hint', hint) : null);
}
/* Correcteur d'orthographe du navigateur (soulignés, suggestions, majuscule en début de phrase sur téléphone) :
   par défaut dans les zones de texte et les champs texte ou recherche, pas dans les e-mails, mots de passe, liens, nombres. */
export const TEXTE = { spellcheck: 'true', lang: 'fr', autocorrect: 'on', autocapitalize: 'sentences' };
export const input = (attrs = {}) => { const type = attrs.type || 'text'; return h('input', { type: 'text', ...(type === 'text' || type === 'search' ? TEXTE : {}), ...attrs }); };
export const area = (attrs = {}) => { const t = h('textarea', { rows: 4, ...TEXTE, ...attrs }); if (attrs.value) t.value = attrs.value; return t; };
export function select(options, value, attrs = {}) {
  const s = h('select', attrs, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value ?? options[0]?.[0] ?? '';
  return s;
}
/* Puces à cocher : [[valeur, libellé, icône?]] ; renvoie l'élément, avec .values() */
export function chips(options, selected = [], { single = false } = {}) {
  const set = new Set(selected);
  const box = h('div.chips');
  for (const [v, l, i] of options) {
    const c = h('button.chip' + (set.has(v) ? '.on' : ''), { type: 'button', 'aria-pressed': set.has(v) ? 'true' : 'false', onclick: () => {
      if (single) { set.clear(); $$('.chip', box).forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); }
      if (set.has(v) && !single) set.delete(v); else set.add(v);
      c.classList.toggle('on', set.has(v)); c.setAttribute('aria-pressed', set.has(v) ? 'true' : 'false');
      box.dispatchEvent(new Event('change'));
    } }, i ? ic(i) : null, l);
    box.append(c);
  }
  box.values = () => [...set];
  return box;
}
export function seg(options, value, onChange) {
  const box = h('div.seg', { role: 'tablist' });
  for (const [v, l, n] of options) {
    box.append(h('button' + (v === value ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': v === value ? 'true' : 'false', onclick: () => {
      $$('button', box).forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); });
      const b = $$('button', box).find((x) => x.dataset.v === String(v)); b?.classList.add('on'); b?.setAttribute('aria-selected', 'true');
      onChange(v);
    }, dataset: { v: String(v) } }, l, n ? h('span.n', String(n)) : null));
  }
  return box;
}
export const empty = (iconName, title, text, action) => h('div.empty', ic(iconName), h('b', title), text ? h('p', text) : null, action || null);
export const pill = (label, kind = '') => h('span.pill' + (kind ? '.' + kind : ''), label);
export const spinner = () => h('div.loading', h('span.spin'));

/* Copie dans le presse-papiers. */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copié'); }
  catch { const t = h('textarea', { style: { position: 'fixed', opacity: 0 } }); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); toast('Copié'); }
}
