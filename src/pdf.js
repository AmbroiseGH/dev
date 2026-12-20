/* Aperçu des PDF avec PDF.js (Mozilla, licence Apache 2.0), copié dans vendor/pdfjs (version « legacy », voir LISEZ-MOI.txt).
   Ce fichier n'est importé qu'au moment où un PDF s'affiche (import() dans files.js) : l'appli ne se charge pas plus lentement.
   Les pages sont dessinées au fur et à mesure qu'on descend, et effacées quand elles sont loin (mémoire des téléphones). */
import { h, ic } from './ui.js';

const BASE = new URL('../vendor/pdfjs/', import.meta.url).href;
const ZMIN = 0.5, ZMAX = 3, MAXPX = 5e6; // pixels au plus par page dessinée (les iPhone limitent la mémoire des dessins)
let lib = null;
function pdfjs() {
  if (!lib) {
    lib = import(BASE + 'pdf.min.mjs').then((L) => { L.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs'; return L; });
    lib.catch(() => { lib = null; });
  }
  return lib;
}

/* Message clair selon le problème ; e.code = 'mdp' (mot de passe), 'abime' ou 'charge' (PDF.js n'a pas pu se charger). */
const erreur = (code, msg) => Object.assign(new Error(msg), { code });
function erreurPdf(e) {
  if (e?.name === 'PasswordException') return erreur('mdp', 'Ce PDF est protégé par un mot de passe : télécharge-le pour l’ouvrir avec ton lecteur de PDF.');
  return erreur('abime', 'Ce PDF semble abîmé : impossible de l’afficher ici. Tu peux le télécharger pour essayer de l’ouvrir autrement.');
}
async function ouvrir(blob) {
  let L;
  try { L = await pdfjs(); } catch { throw erreur('charge', 'L’aperçu des PDF n’a pas pu se charger (connexion ?). Réessaie, ou télécharge le fichier.'); }
  const task = L.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), standardFontDataUrl: BASE + 'standard_fonts/', wasmUrl: BASE + 'wasm/', isEvalSupported: false, enableXfa: false });
  try { return { task, doc: await task.promise }; } catch (e) { task.destroy(); throw erreurPdf(e); }
}

/* Miniature de la première page (image JPEG en data:), comme celles des images : 360 px sur le plus grand côté. */
export async function miniPdf(blob, max = 360) {
  const { task, doc } = await ouvrir(blob);
  try {
    const page = await doc.getPage(1);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: max / Math.max(v1.width, v1.height) });
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return c.toDataURL('image/jpeg', 0.78);
  } finally { task.destroy(); }
}

/* La vue d'un PDF : barre (numéro de page, zoom − / +) et les pages l'une sous l'autre, à la largeur de la fenêtre.
   Renvoie { el, start(), destroy() } : start() une fois el dans la page (il a besoin de sa largeur). */
export async function vuePdf(blob) {
  const { task, doc } = await ouvrir(blob);
  const n = doc.numPages;
  const p1 = await doc.getPage(1).catch((e) => { task.destroy(); throw erreurPdf(e); });
  const v0 = p1.getViewport({ scale: 1 });
  let zoom = 1, largeur = 0, root = null, io = null, raf = 0, timer = 0, fini = false;
  const visibles = new Set();
  const P = Array.from({ length: n }, (_, i) => ({ i: i + 1, el: h('div.pdf-page', { 'aria-label': `Page ${i + 1}` }), page: i ? null : p1, v1: i ? null : v0 }));
  const parEl = new Map(P.map((p) => [p.el, p]));
  const num = h('span.pdf-num', `Page 1 / ${n}`), zv = h('span.pdf-zv', '100 %');
  const moins = h('button.icon-btn', { type: 'button', title: 'Réduire', 'aria-label': 'Réduire', onclick: () => setZoom(zoom / 1.25) }, ic('minus'));
  const plus = h('button.icon-btn', { type: 'button', title: 'Agrandir', 'aria-label': 'Agrandir', onclick: () => setZoom(zoom * 1.25) }, ic('plus'));
  const pages = h('div.pdf-pages', P.map((p) => p.el));
  const el = h('div.pdf-view', h('div.pdf-bar', num, h('span.pdf-zoom', moins, zv, plus)), pages);

  const taille = (p) => { const v = p.v1 || v0, s = (zoom * largeur) / v.width; return { w: Math.round(v.width * s), hh: Math.round(v.height * s), s }; };
  const poser = (p) => { const { w, hh } = taille(p); p.el.style.width = w + 'px'; p.el.style.height = hh + 'px'; };
  const liberer = (p) => {
    p.rendu?.cancel(); p.rendu = null; p.cle = null;
    if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); p.canvas = null; }
  };
  async function dessiner(p) {
    if (fini) return;
    try {
      if (!p.page) { p.page = await doc.getPage(p.i); p.v1 = p.page.getViewport({ scale: 1 }); poser(p); }
      if (fini || !visibles.has(p)) return;
      const { w, hh, s } = taille(p), cle = `${w}x${hh}`;
      if (p.cle === cle) return;
      p.cle = cle;
      const k = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAXPX / Math.max(1, w * hh))); // net sur les écrans haute résolution
      const vp = p.page.getViewport({ scale: s * k });
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.floor(vp.width)); c.height = Math.max(1, Math.floor(vp.height));
      p.rendu?.cancel();
      const t = (p.rendu = p.page.render({ canvasContext: c.getContext('2d'), viewport: vp }));
      await t.promise;
      if (p.rendu !== t || fini) { c.width = c.height = 0; return; }
      p.rendu = null;
      if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); }
      p.canvas = c; p.el.append(c); p.el.classList.remove('err');
    } catch (e) {
      if (e?.name === 'RenderingCancelledException') return;
      p.cle = null; p.el.classList.add('err');
    }
  }
  const pageCourante = () => {
    raf = 0; if (!root) return;
    const r = root.getBoundingClientRect(), y = r.top + r.height * 0.4;
    let cur = 1;
    for (const p of P) { if (p.el.getBoundingClientRect().top <= y) cur = p.i; else break; }
    num.textContent = `Page ${cur} / ${n}`;
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(pageCourante); };
  function mettreEnPage() {
    largeur = Math.max(160, pages.clientWidth - 2);
    P.forEach(poser);
    visibles.forEach(dessiner);
  }
  function setZoom(z) {
    z = Math.min(ZMAX, Math.max(ZMIN, Math.round(z * 100) / 100));
    if (z === zoom) return;
    const haut = root ? root.scrollTop / Math.max(1, root.scrollHeight) : 0;
    zoom = z; zv.textContent = Math.round(zoom * 100) + ' %';
    moins.disabled = zoom <= ZMIN; plus.disabled = zoom >= ZMAX;
    mettreEnPage();
    if (root) root.scrollTop = haut * root.scrollHeight;
    onScroll();
  }
  const onResize = () => { clearTimeout(timer); timer = setTimeout(() => { if (Math.abs(pages.clientWidth - 2 - largeur) > 4) mettreEnPage(); }, 150); };

  return {
    el,
    start() {
      root = el.closest('.modal-body') || null;
      mettreEnPage();
      /* les pages proches de l'écran sont dessinées, celles qui s'en éloignent sont effacées */
      io = new IntersectionObserver((es) => es.forEach((e) => {
        const p = parEl.get(e.target);
        if (e.isIntersecting) { visibles.add(p); dessiner(p); } else { visibles.delete(p); liberer(p); }
      }), { root, rootMargin: '150% 0px' });
      P.forEach((p) => io.observe(p.el));
      (root || window).addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onResize);
    },
    destroy() {
      if (fini) return; fini = true;
      io?.disconnect(); clearTimeout(timer); if (raf) cancelAnimationFrame(raf);
      (root || window).removeEventListener('scroll', onScroll); removeEventListener('resize', onResize);
      P.forEach(liberer); task.destroy();
    }
  };
}

/* Message d'erreur dans la fenêtre d'aperçu (le bouton Télécharger reste en bas de la fenêtre). */
export function pdfErreur(e) {
  return h('div.empty.pdf-err', ic(e?.code === 'mdp' ? 'lock' : 'alert'),
    h('b', e?.code === 'mdp' ? 'PDF protégé par un mot de passe' : e?.code === 'charge' ? 'Aperçu indisponible' : 'Impossible d’afficher ce PDF'),
    h('p', e?.message || String(e)));
}
