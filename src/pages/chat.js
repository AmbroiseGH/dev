/* Chat de l'équipe : un seul salon, pour écrire simplement. */
import { S, onState, prenom, nom, online, membresList } from '../state.js';
import { put, del, newKey, TS, frError, R, query, limitToLast, onChildAdded, onChildRemoved, onChildChanged } from '../fb.js';
import { h, ic, TEXTE, linkify, toast, fmtTime, fmtLongDay, dayKey, confirmBox, fill } from '../ui.js';
import { head, avatar } from './common.js';

/* Réactions : une par personne et par message ; toucher la même la retire, une autre la remplace. */
export const REACTIONS = [['up', '👍', 'Pouce en l’air'], ['down', '👎', 'Pouce vers le bas'], ['coeur', '❤️', 'Cœur'], ['rire', '😂', 'Mort de rire'], ['pleure', '😢', 'Triste'], ['feu', '🔥', 'Feu']];
const EMO = Object.fromEntries(REACTIONS.map(([k, e]) => [k, e]));

export function render(view) {
  const msgs = new Map();
  let pickFor = '';
  const react = (m, k) => { pickFor = ''; put(`dev/chat/${m.id}/reac/${S.uid}`, m.reac?.[S.uid] === k ? null : k).catch((e) => toast(frError(e), 'bad')); draw(); };
  const reacts = (m) => {
    const R0 = m.reac || {}, n = {};
    for (const [u, k] of Object.entries(R0)) if (EMO[k]) (n[k] ||= []).push(u);
    const chips = REACTIONS.filter(([k]) => n[k]).map(([k, e]) => h('button.creac' + (R0[S.uid] === k ? '.on' : ''), { type: 'button', title: n[k].map((u) => (u === S.uid ? 'moi' : prenom(u))).join(', '), 'aria-label': `${e} ${n[k].length}`, onclick: () => react(m, k) }, h('span', e), h('b', String(n[k].length))));
    const add = h('button.cadd', { type: 'button', title: 'Réagir', 'aria-label': 'Réagir à ce message', 'aria-expanded': pickFor === m.id ? 'true' : 'false', onclick: () => { pickFor = pickFor === m.id ? '' : m.id; draw(); } }, ic('smile'));
    const pick = pickFor === m.id ? h('div.cpick', { role: 'menu' }, REACTIONS.map(([k, e, l]) => h('button' + (R0[S.uid] === k ? '.on' : ''), { type: 'button', title: l, 'aria-label': l, role: 'menuitem', onclick: () => react(m, k) }, e))) : null;
    return h('div.creacts', chips, add, pick);
  };
  const list = h('div.chat-list', { role: 'log', 'aria-live': 'polite' });
  const txt = h('textarea', { ...TEXTE, rows: 1, maxlength: 2000, placeholder: 'Écris un message…', 'aria-label': 'Message' });
  const send = h('button.btn.primary.icon-only', { type: 'button', 'aria-label': 'Envoyer', onclick: () => post() }, ic('send'));
  const onlineBox = h('div.chat-online');
  fill(view, head('Chat', 'Pour toute l’équipe.'), onlineBox, h('div.chat', list, h('div.chat-compose', txt, send)));

  const grow = () => { txt.style.height = 'auto'; txt.style.height = Math.min(160, txt.scrollHeight) + 'px'; };
  txt.addEventListener('input', grow);
  txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); post(); } });
  async function post() {
    const t = txt.value.trim(); if (!t) return;
    txt.value = ''; grow();
    try { await put('dev/chat/' + newKey('dev/chat'), { par: S.uid, texte: t.slice(0, 2000), t: TS() }); }
    catch (e) { txt.value = t; toast(frError(e), 'bad'); }
  }
  let atBottom = true;
  list.addEventListener('scroll', () => { atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60; });
  let raf = 0;
  const draw = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const M = [...msgs.entries()].map(([id, m]) => ({ id, ...m })).sort((a, b) => (a.t || 0) - (b.t || 0) || a.id.localeCompare(b.id));
      const out = []; let lastDay = '', last = null;
      for (const m of M) {
        const t = m.t || Date.now(), dk = dayKey(t);
        if (dk !== lastDay) { out.push(h('div.chat-day', h('span', fmtLongDay(t)))); lastDay = dk; last = null; }
        const mine = m.par === S.uid, cont = last && last.par === m.par && t - (last.t || 0) < 5 * 60000;
        out.push(h('div.cmsg' + (mine ? '.mine' : '') + (cont ? '.cont' : ''),
          !mine && !cont ? avatar(m.par, 'sm') : h('span.av-sp'),
          h('div.cbody', !cont ? h('div.cmeta', h('b', mine ? 'Moi' : nom(m.par)), h('small', fmtTime(t))) : null,
            h('div.cbub', { html: linkify(m.texte) }),
            reacts(m),
            (mine || S.admin) ? h('button.cdel', { type: 'button', title: 'Supprimer', 'aria-label': 'Supprimer ce message', onclick: async () => { if (await confirmBox('Supprimer ce message ?', { ok: 'Supprimer', danger: true })) del('dev/chat/' + m.id).catch((e) => toast(frError(e), 'bad')); } }, ic('trash')) : null)));
        last = { par: m.par, t };
      }
      fill(list, ...(out.length ? out : [h('div.empty', ic('chat'), h('b', 'Aucun message'), h('p', 'Lance la conversation !'))]));
      if (atBottom) list.scrollTop = list.scrollHeight;
      markRead();
    });
  };
  const markRead = () => { const lastT = Math.max(0, ...[...msgs.values()].map((m) => m.t || 0)); if (lastT > (S.lu?.chat || 0) && document.visibilityState === 'visible') put(`dev/lu/${S.uid}/chat`, TS()).catch(() => {}); };
  const q = query(R('dev/chat'), limitToLast(300));
  const offA = onChildAdded(q, (s) => { msgs.set(s.key, s.val()); draw(); }, (e) => { fill(list, h('div.empty', ic('lock'), h('b', 'Chat indisponible'), h('p', frError(e)))); });
  const offR = onChildRemoved(q, (s) => { msgs.delete(s.key); draw(); });
  const offC = onChildChanged(q, (s) => { msgs.set(s.key, s.val()); draw(); });
  const closePick = (e) => { if (pickFor && !e.target.closest('.creacts')) { pickFor = ''; draw(); } };
  document.addEventListener('click', closePick);
  const drawOnline = () => {
    const on = membresList().filter((m) => online(m.id));
    fill(onlineBox, h('span.muted.small', on.length ? 'En ligne :' : 'Personne d’autre en ligne'), ...on.map((m) => h('span.chip.static', avatar(m.id, 'xs'), m.id === S.uid ? 'moi' : prenom(m.id))));
  };
  const stop = onState((w) => { if (w.has('presence') || w.has('membres')) { drawOnline(); if (w.has('membres')) draw(); } });
  const vis = () => markRead();
  document.addEventListener('visibilitychange', vis);
  drawOnline(); draw();
  if (matchMedia('(hover: hover)').matches) setTimeout(() => txt.focus(), 50);
  return () => { offA(); offR(); offC(); document.removeEventListener('click', closePick); stop(); document.removeEventListener('visibilitychange', vis); cancelAnimationFrame(raf); };
}
