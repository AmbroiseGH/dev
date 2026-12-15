/* Fichiers envoyés dans l'appli (rendus des tâches, captures des bugs, pièces jointes de l'administrateur).
   Ils sont rangés dans la base Firebase, découpés en morceaux : dev/pj/<id>/m (fiche) et dev/pj/<id>/c/<n> (contenu en base64).
   Les rendus sont gardés tels quels (aucune perte) ; les captures des idées et bugs sont allégées. */
import { val, put, newKey, TS } from './fb.js';
import { S } from './state.js';
import { h, ic, modal, toast, size, esc, fill } from './ui.js';

export const MAX = 20 * 1024 * 1024;
const CHUNK = 512 * 1024;

const toB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function bitmap(blob) {
  if ('createImageBitmap' in window) { try { return await createImageBitmap(blob); } catch { /* repli ci-dessous */ } }
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
function draw(src, max, bg) {
  const w0 = src.width, h0 = src.height, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const canEncode = (t) => /^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(t);
async function thumb(blob) {
  const c = draw(await bitmap(blob), 360, '#f3efe9');
  return c.toDataURL('image/jpeg', 0.78);
}
async function shrink(file, max = 1800, q = 0.86) {
  const c = draw(await bitmap(file), max, '#ffffff');
  return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', q));
}

/* Envoie un fichier ; renvoie sa fiche courte { id, nom, type, taille }. */
export async function upload(file, { compress = false, onProgress } = {}) {
  let blob = file, type = file.type || 'application/octet-stream', nom = (file.name || 'fichier').slice(0, 120);
  if (compress && canEncode(type) && type !== 'image/gif') {
    try { const b = await shrink(file); if (b && b.size < file.size) { blob = b; type = 'image/jpeg'; nom = nom.replace(/\.[a-z0-9]+$/i, '') + '.jpg'; } } catch { /* on garde l'original */ }
  }
  if (blob.size > MAX) throw new Error(`« ${nom} » dépasse 20 Mo : envoie une version plus légère (ou un lien).`);
  let mini = '';
  if (canEncode(type)) { try { mini = await thumb(blob); } catch { mini = ''; } }
  const b64 = await toB64(blob);
  const n = Math.max(1, Math.ceil(b64.length / CHUNK));
  const id = newKey('dev/pj');
  const m = { nom, type: type.slice(0, 100), taille: blob.size, n, par: S.uid, t: TS() };
  if (mini && mini.length < 190000) m.mini = mini;
  await put(`dev/pj/${id}/m`, m);
  for (let i = 0; i < n; i++) {
    await put(`dev/pj/${id}/c/${i}`, b64.slice(i * CHUNK, (i + 1) * CHUNK));
    onProgress?.((i + 1) / n);
  }
  await put(`dev/pj/${id}/m/ok`, true);
  return { id, nom, type: m.type, taille: blob.size };
}

/* Envoie plusieurs fichiers l'un après l'autre, avec une barre de progression commune. */
export async function uploadAll(files, { compress = false, bar } = {}) {
  const total = files.reduce((a, f) => a + (f.size || 1), 0) || 1; let done = 0; const out = {};
  for (const f of files) {
    const r = await upload(f, { compress, onProgress: (p) => bar?.((done + p * (f.size || 1)) / total) });
    done += f.size || 1; out[r.id] = { nom: r.nom, type: r.type, taille: r.taille };
  }
  bar?.(1);
  return out;
}

/* Lecture (avec mémoire, pour ne pas retélécharger). Les types qui pourraient exécuter du code ne sont jamais ouverts tels quels. */
const SAFE = /^(image\/(png|jpeg|webp|gif|avif|bmp|svg\+xml)|audio\/[\w.+-]+|video\/(mp4|webm|ogg|quicktime)|text\/plain|application\/pdf)$/;
const cache = new Map();
export function blobOf(id) {
  if (cache.has(id)) return cache.get(id);
  const p = (async () => {
    const m = await val(`dev/pj/${id}/m`);
    if (!m) throw new Error('Fichier introuvable (supprimé ?).');
    const c = await val(`dev/pj/${id}/c`) || [];
    const parts = Array.isArray(c) ? c : Object.keys(c).sort((a, b) => a - b).map((k) => c[k]);
    if (parts.length < m.n || parts.some((x) => typeof x !== 'string')) throw new Error('Ce fichier n’a pas fini d’être envoyé.');
    const bin = atob(parts.join('')), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { m, blob: new Blob([u8], { type: SAFE.test(m.type) ? m.type : 'application/octet-stream' }) };
  })();
  cache.set(id, p); p.catch(() => cache.delete(id));
  return p;
}
const minis = new Map();
export function miniOf(id) {
  if (!minis.has(id)) { const p = val(`dev/pj/${id}/m/mini`).catch(() => ''); minis.set(id, p); }
  return minis.get(id);
}

export async function download(id, nom) {
  try {
    const { m, blob } = await blobOf(id);
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }));
    const a = h('a', { href: url, download: nom || m.nom || 'fichier' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (e) { toast(e.message, 'bad'); }
}

export const kindOf = (type = '') => (type.startsWith('image/') ? 'image' : type.startsWith('audio/') ? 'music' : type.startsWith('video/') ? 'video' : /^text\//.test(type) ? 'text' : 'file');

/* Aperçu : image, son, vidéo, texte ; le reste se télécharge. */
export async function preview(id, meta = {}) {
  const body = h('div.preview', h('div.loading', h('span.spin')));
  let url = '';
  const close = modal({ title: meta.nom || 'Fichier', wide: true, body, onClose: () => url && URL.revokeObjectURL(url),
    actions: [{ label: 'Télécharger', icon: 'download', kind: 'ghost', onClick: () => { download(id, meta.nom); return false; } }] });
  try {
    const { m, blob } = await blobOf(id);
    const k = kindOf(m.type);
    url = URL.createObjectURL(blob);
    let el;
    if (k === 'image') el = h('img', { src: url, alt: m.nom });
    else if (k === 'music') el = h('audio', { src: url, controls: true });
    else if (k === 'video') el = h('video', { src: url, controls: true, playsinline: true });
    else if (k === 'text' && blob.size < 400000) el = h('pre.txt', await blob.text());
    else el = h('div.empty', ic('file'), h('b', m.nom), h('p', `${size(m.taille)} · pas d’aperçu pour ce type de fichier`));
    fill(body, el, h('p.meta', `${size(m.taille)} · ${esc(m.type || 'type inconnu')}`));
  } catch (e) { fill(body, h('div.empty', ic('alert'), h('b', 'Impossible d’ouvrir ce fichier'), h('p', e.message))); }
  return close;
}

/* Vignette d'un fichier (cliquable : aperçu), avec un bouton pour le retirer si onRemove. */
export function fileTile(id, meta, { onRemove } = {}) {
  const k = kindOf(meta.type);
  const vis = h('span.ft-vis', ic(k === 'music' ? 'music' : k === 'video' ? 'video' : k === 'image' ? 'image' : k === 'text' ? 'text' : 'file'));
  if (k === 'image') miniOf(id).then((src) => { if (src && typeof src === 'string' && src.startsWith('data:image/')) fill(vis, h('img', { src, alt: '' })); });
  const tile = h('div.ftile', { title: meta.nom },
    h('button.ft-open', { type: 'button', onclick: () => preview(id, meta) }, vis, h('span.ft-txt', h('b', meta.nom || 'fichier'), h('small', size(meta.taille || 0)))),
    h('button.icon-btn.ft-dl', { type: 'button', title: 'Télécharger', 'aria-label': 'Télécharger', onclick: () => download(id, meta.nom) }, ic('download')),
    onRemove ? h('button.icon-btn.ft-rm', { type: 'button', title: 'Retirer', 'aria-label': 'Retirer', onclick: onRemove }, ic('x')) : null);
  return tile;
}
export const fileList = (pj, opts) => {
  const e = Object.entries(pj || {});
  return e.length ? h('div.ftiles', e.map(([id, m]) => fileTile(id, m, opts))) : null;
};

/* Sélecteur de fichiers locaux (avant envoi) : renvoie { el, files() , clear() }. */
export function picker({ accept = '', multiple = true, label = 'Ajouter des fichiers', max = 10 } = {}) {
  let files = [];
  const list = h('div.picked');
  const inp = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { add([...inp.files]); inp.value = ''; } });
  const draw = () => fill(list, ...files.map((f, i) => h('span.picked-f', ic(kindOf(f.type) === 'image' ? 'image' : kindOf(f.type) === 'music' ? 'music' : 'file'), h('span', f.name), h('small', size(f.size)),
    h('button.icon-btn', { type: 'button', 'aria-label': 'Retirer', onclick: () => { files.splice(i, 1); draw(); } }, ic('x')))));
  const add = (fs) => {
    for (const f of fs) {
      if (f.size > MAX) { toast(`« ${f.name} » dépasse 20 Mo.`, 'bad'); continue; }
      if (files.length >= max) { toast(`${max} fichiers au plus.`, 'bad'); break; }
      files.push(f);
    }
    draw();
  };
  const btn = h('button.btn.ghost.sm', { type: 'button', onclick: () => inp.click() }, ic('upload'), label);
  const el = h('div.picker', { ondragover: (e) => { e.preventDefault(); el.classList.add('drag'); }, ondragleave: () => el.classList.remove('drag'), ondrop: (e) => { e.preventDefault(); el.classList.remove('drag'); add([...e.dataTransfer.files]); } },
    btn, inp, list);
  return { el, files: () => files, clear: () => { files = []; draw(); } };
}

export function progressBar() {
  const i = h('i'); const el = h('div.progress', i);
  el.set = (p) => { i.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; };
  return el;
}
