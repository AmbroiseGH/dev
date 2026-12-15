/* Mon compte : nom affiché, couleur, mot de passe, déconnexion. */
import { S, onState, PALETTE, roleLabel, colorOf } from '../state.js';
import { put, patch, logout, resetMail, providerOf, frError } from '../fb.js';
import { h, ic, toast, field, input, fill } from '../ui.js';
import { head, avatar, card } from './common.js';

export function render(view) {
  const draw = () => {
    const u = S.user, prov = providerOf(u);
    const fNom = input({ value: S.me?.nom || '', maxlength: 60 });
    const sw = h('div.swatches', PALETTE.map((c) => h('button.sw' + (c === colorOf(S.uid) ? '.on' : ''), { type: 'button', style: { background: c }, 'aria-label': c,
      onclick: () => put(`dev/membres/${S.uid}/couleur`, c).catch((e) => toast(frError(e), 'bad')) })));
    fill(view, head('Mon compte', roleLabel(S.me)),
      h('div.account', h('div.acc-top', avatar(S.uid, 'xl'), h('div', h('b', S.me?.nom || ''), h('span.muted', u?.email || ''), h('span.muted.small', prov === 'google.com' ? 'Connexion avec Google' : 'Connexion avec e-mail et mot de passe'))),
        card('Mon nom dans l’équipe', h('div.inline-form', fNom, h('button.btn.primary', { onclick: async () => {
          const n = fNom.value.trim().slice(0, 60); if (!n) return toast('Le nom est vide.', 'bad');
          try { await put(`dev/membres/${S.uid}/nom`, n); await patch(`dev/demandes/${S.uid}`, { nom: n }).catch(() => {}); toast('Nom enregistré', 'good'); } catch (e) { toast(frError(e), 'bad'); }
        } }, 'Enregistrer'))),
        card('Ma couleur', sw),
        prov === 'password' ? card('Mot de passe', h('p.muted', 'Tu recevras un e-mail avec un lien pour en choisir un nouveau.'), h('button.btn.ghost', { onclick: async () => {
          try { await resetMail(u.email); toast('E-mail envoyé', 'good'); } catch (e) { toast(frError(e), 'bad'); }
        } }, ic('key'), 'Changer mon mot de passe')) : null,
        card('Installer l’appli', h('p.muted', 'Sur iPhone : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Sur Android et sur ordinateur : menu du navigateur, puis « Installer l’application ».')),
        h('button.btn.danger-ghost.wide', { onclick: () => logout() }, ic('logout'), 'Se déconnecter')));
  };
  const stop = onState((w) => { if (w.has('membres') || w.has('me')) draw(); });
  draw();
  return stop;
}
