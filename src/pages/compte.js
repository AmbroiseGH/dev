/* Mon compte : nom affiché, couleur, mon temps de travail, mot de passe, déconnexion. */
import { S, onState, PALETTE, roleLabel, colorOf } from '../state.js';
import { put, patch, logout, resetMail, providerOf, frError } from '../fb.js';
import { h, ic, toast, field, input, fill } from '../ui.js';
import { head, avatar, card } from './common.js';
import { lundi, fmtDuree, TYPES_TEMPS } from '../activite.js';

/* Mon temps de travail : la semaine en cours et le total depuis le début, par type. Lu dans le bilan dev/activite
   (calculé par l'appli de l'administrateur). Rien que pour soi : pas de points ni de comparaison. */
function monTemps() {
  const A = (S.admin && S.activiteLocale) || S.activite || {};
  const sem = A[lundi(Date.now())]?.p?.[S.uid] || {}, tout = A._cumul?.[S.uid] || {};
  const somme = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  const total = somme(tout), semaine = sem.temps || 0;
  /* les deux premiers types toujours, les suivants (mises à jour, R&D…) dès qu'ils ont du temps */
  const types = TYPES_TEMPS.filter(([k], i) => i < 2 || tout[k] || sem.parType?.[k]);
  return card('Mon temps de travail',
    h('div.wk-tiles.mt-tiles', h('div.wk-t', ic('clock'), h('b', fmtDuree(semaine)), h('span', 'cette semaine')), h('div.wk-t', ic('calendar'), h('b', fmtDuree(total)), h('span', 'depuis le début'))),
    h('div.mt-types', h('div.mt-row.mt-h', h('span', 'Type'), h('span', 'Semaine'), h('span', 'Total')),
      types.map(([k, l]) => h('div.mt-row', h('span', l), h('b', fmtDuree(sem.parType?.[k] || 0)), h('b', fmtDuree(tout[k] || 0))))),
    h('p.muted.small', A._cumul ? 'Le temps que tu indiques sur tes rendus et en préparant des tâches.' : 'Le total depuis le début apparaîtra dès que l’appli de l’administrateur aura refait le bilan.'));
}

export function render(view) {
  let temps = null;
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
        temps = monTemps(),
        prov === 'password' ? card('Mot de passe', h('p.muted', 'Tu recevras un e-mail avec un lien pour en choisir un nouveau.'), h('button.btn.ghost', { onclick: async () => {
          try { await resetMail(u.email); toast('E-mail envoyé', 'good'); } catch (e) { toast(frError(e), 'bad'); }
        } }, ic('key'), 'Changer mon mot de passe')) : null,
        card('Installer l’appli', h('p.muted', 'Sur iPhone : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Sur Android et sur ordinateur : menu du navigateur, puis « Installer l’application ».')),
        h('button.btn.danger-ghost.wide', { onclick: () => logout() }, ic('logout'), 'Se déconnecter')));
  };
  const stop = onState((w) => {
    if (w.has('membres') || w.has('me')) draw();
    /* le bilan change souvent : ne redessiner que la carte du temps, pas le nom en cours d'écriture */
    else if (w.has('activite') && temps?.isConnected) { const n = monTemps(); temps.replaceWith(n); temps = n; }
  });
  draw();
  return stop;
}
