/* Teste les règles de sécurité (regles-firebase.json) sur les émulateurs Firebase.
   Prérequis : émulateurs lancés (voir tests/README.md). Usage : node tests/rules.mjs */
import { readFileSync } from 'node:fs';

const DB = 'http://127.0.0.1:9000', AUTH = 'http://127.0.0.1:9099', NS = 'ifmkgames-default-rtdb';
const TS = { '.sv': 'timestamp' };
let pass = 0, fail = 0;

/* le jeton d'un compte passe par ?auth= (un en-tête Bearer vaut accès administrateur dans l'émulateur) */
async function req(method, path, token, body) {
  const auth = token === 'owner' ? '' : `&auth=${token}`;
  const r = await fetch(`${DB}/${path}.json?ns=${NS}${auth}`, { method, headers: token === 'owner' ? { Authorization: 'Bearer owner' } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
  const txt = await r.text();
  return { ok: r.ok, status: r.status, body: txt };
}
const owner = (m, p, b) => req(m, p, 'owner', b);
async function user(email, name) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123', displayName: name, returnSecureToken: true }) });
  const j = await r.json(); if (!j.idToken) throw new Error('signUp: ' + JSON.stringify(j));
  return { uid: j.localId, token: j.idToken, name };
}
async function expect(label, allowed, p) {
  const r = await p;
  if (r.ok === allowed) { pass++; } else { fail++; console.log(`✗ ${label} : attendu ${allowed ? 'autorisé' : 'refusé'}, obtenu ${r.status} ${r.body.slice(0, 160)}`); }
}
const as = (u) => ({ get: (p) => req('GET', p, u.token), put: (p, b) => req('PUT', p, u.token, b), patch: (p, b) => req('PATCH', p, u.token, b), del: (p) => req('DELETE', p, u.token) });

/* base vierge, comptes effacés, règles + fausses données */
await fetch(`${AUTH}/emulator/v1/projects/demo-ifmkgames/accounts`, { method: 'DELETE' });
await owner('PUT', '', null);
await fetch(`${DB}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: readFileSync(new URL('../regles-firebase.json', import.meta.url)) });
await owner('PUT', 's/abc', { p: 'joueur1', t0: Date.now() - 1000, t1: Date.now(), a: 30 });
await owner('PUT', 'fb/abcdefghijklmn', { v: 1, anon: true, played: 'non', t: Date.now() - (Date.now() % 864e5) });
await owner('PUT', 'tr/abcdefghijklmn', { v: 1, name: 'X', n: 1, ok: true, lg: '2026-12-15' });
await owner('PUT', 'ret/abcdefghijklmn', { v: 1, name: 'Xavier', what: 'perso', contact: 'x@exemple.fr', t: Date.now() });
await owner('PUT', 'trp/abcdefghijklmn/0', 'data:image/jpeg;base64,AAAA');

const A = await user('admin@test.fr', 'Admin'), B = await user('lea@test.fr', 'Léa'), C = await user('tom@test.fr', 'Tom'), D = await user('inconnu@test.fr', 'Inconnu');
const a = as(A), b = as(B), c = as(C), d = as(D);

/* administrateur : seul le secret désigne l'administrateur */
await expect('B ne peut pas se désigner administrateur', false, b.put('dev/owner', B.uid));
await expect('le secret désigne A', true, owner('PUT', 'dev/owner', A.uid));
await expect('tout compte lit dev/owner', true, d.get('dev/owner'));
await expect('A ne peut pas changer d’administrateur sans le secret', false, a.put('dev/owner', B.uid));

/* demandes d'accès */
await expect('B écrit sa demande', true, b.put('dev/demandes/' + B.uid, { nom: 'Léa', email: 'lea@test.fr', t: TS }));
await expect('B ne peut pas écrire la demande de C', false, b.put('dev/demandes/' + C.uid, { nom: 'Tom', t: TS }));
await expect('B ne peut pas se refuser/annuler un refus', false, b.put('dev/demandes/' + B.uid, { nom: 'Léa', t: TS, refus: true }));
await expect('B ne lit pas les demandes des autres', false, b.get('dev/demandes'));
await expect('A lit les demandes', true, a.get('dev/demandes'));
await expect('B en attente ne lit pas les jeux', false, b.get('dev/jeux'));
await expect('B en attente ne lit pas les statistiques', false, b.get('s'));
await expect('B en attente ne lit pas les retours', false, b.get('fb'));
await expect('B ne peut pas s’ajouter à l’équipe', false, b.put('dev/membres/' + B.uid, { nom: 'Léa', role: 'collab', perm: { stats: true } }));
await expect('B en attente ne se met pas en ligne', false, b.put('dev/presence/' + B.uid, TS));

/* l'administrateur construit l'équipe */
await expect('A crée sa fiche de membre', true, a.put('dev/membres/' + A.uid, { nom: 'Admin', role: 'admin', perm: { stats: true, retours: true, idees: true, chat: true }, t: TS }));
await expect('A accepte B (collaborateur)', true, a.put('dev/membres/' + B.uid, { nom: 'Léa', role: 'collab', perm: { stats: true, retours: true, idees: true, chat: true }, t: TS }));
await expect('A accepte C (invité)', true, a.put('dev/membres/' + C.uid, { nom: 'Tom', role: 'invite', perm: { stats: false, retours: false, idees: true, chat: true }, t: TS }));
await expect('permission inconnue refusée', false, a.put('dev/membres/' + C.uid + '/perm/tout', true));
await expect('A écrit les jeux', true, a.put('dev/jeux/coc', { nom: 'Clash of Cab’s', liens: { a: { nom: 'Promo', url: 'https://x' } } }));
await expect('A écrit les mises à jour', true, a.put('dev/majs/m1', { nom: 'Noël', jeu: 'coc', objectifs: { o1: { texte: 'Neige', statut: 'prevu' } } }));
await expect('A refuse D', true, a.put('dev/demandes/' + D.uid, { nom: 'Inconnu', t: TS, refus: true }));
await expect('D refusé ne peut plus réécrire sa demande', false, d.put('dev/demandes/' + D.uid, { nom: 'Inconnu', t: TS }));

/* lectures selon les permissions */
await expect('B lit les jeux', true, b.get('dev/jeux'));
await expect('B lit l’équipe', true, b.get('dev/membres'));
await expect('B lit les statistiques', true, b.get('s'));
await expect('B lit les statistiques par période', true, req('GET', 's', B.token).then(() => fetch(`${DB}/s.json?ns=${NS}&auth=${B.token}&orderBy=%22$key%22&startAt=%22a%22`)).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() })));
await expect('B lit les avis', true, b.get('fb'));
await expect('B lit les photos', true, b.get('trp/abcdefghijklmn/0'));
await expect('C (invité) ne lit pas les statistiques', false, c.get('s'));
await expect('C (invité) ne lit pas les avis', false, c.get('fb'));
await expect('C (invité) ne lit pas les photos', false, c.get('trt'));
await expect('A lit les demandes sur les données', true, a.get('ret'));
await expect('B (collaborateur) ne lit pas les demandes sur les données', false, b.get('ret'));
await expect('B ne lit pas une demande précise', false, b.get('ret/abcdefghijklmn'));
await expect('A ne modifie pas une demande sans le secret', false, a.put('ret/abcdefghijklmn/done', true));
await expect('D ne lit rien', false, d.get('dev/membres'));
await expect('B ne modifie pas les jeux', false, b.patch('dev/jeux/coc', { nom: 'Pirate' }));
await expect('B ne modifie pas les objectifs', false, b.patch('dev/majs/m1/objectifs/o1', { statut: 'fait' }));
await expect('B ne lit pas la liste des fichiers', false, b.get('dev/pj'));

/* profil */
await expect('B change son nom', true, b.put(`dev/membres/${B.uid}/nom`, 'Léa M.'));
await expect('B change sa couleur', true, b.put(`dev/membres/${B.uid}/couleur`, '#2f6fd6'));
await expect('couleur invalide refusée', false, b.put(`dev/membres/${B.uid}/couleur`, 'url(x)'));
await expect('B ne change pas son rôle', false, b.put(`dev/membres/${B.uid}/role`, 'admin'));
await expect('B ne se donne pas de permission', false, b.put(`dev/membres/${C.uid}/perm/stats`, true));
await expect('C ne s’ouvre pas les statistiques', false, c.put(`dev/membres/${C.uid}/perm/stats`, true));
await expect('B se met en ligne', true, b.put('dev/presence/' + B.uid, TS));
await expect('B ne met pas C en ligne', false, b.put('dev/presence/' + C.uid, TS));
await expect('B note sa lecture du chat', true, b.put(`dev/lu/${B.uid}/chat`, TS));
await expect('B ne lit pas les lectures de C', false, b.get(`dev/lu/${C.uid}`));

/* tâches et rendus */
await expect('A crée une tâche pour B', true, a.put('dev/taches/t1', { titre: 'Portrait', pour: { [B.uid]: true }, t: TS }));
await expect('A crée une tâche pour C', true, a.put('dev/taches/t2', { titre: 'Son', pour: { [C.uid]: true }, t: TS }));
await expect('B ne crée pas de tâche', false, b.put('dev/taches/t3', { titre: 'Moi', pour: { [B.uid]: true } }));
await expect('B ne change pas le titre', false, b.put('dev/taches/t1/titre', 'Autre'));
await expect('A note son temps de préparation', true, a.patch('dev/taches/t1', { dureeCreation: 45 }));
await expect('B ne change pas le temps de préparation', false, b.patch('dev/taches/t1', { dureeCreation: 600 }));
await expect('B dit « en cours »', true, b.put(`dev/taches/t1/suivi/${B.uid}`, { etat: 'en_cours', t: TS }));
await expect('B dit « rendu »', true, b.put(`dev/taches/t1/suivi/${B.uid}`, { etat: 'rendu', t: TS }));
await expect('B ne se valide pas', false, b.put(`dev/taches/t1/suivi/${B.uid}`, { etat: 'valide', t: TS }));
await expect('B ne touche pas au suivi de C', false, b.put(`dev/taches/t2/suivi/${C.uid}`, { etat: 'rendu', t: TS }));
await expect('B ne rend pas une tâche de C', false, b.put(`dev/taches/t2/suivi/${B.uid}`, { etat: 'rendu', t: TS }));
await expect('A valide B', true, a.put(`dev/taches/t1/suivi/${B.uid}`, { etat: 'valide', t: TS }));
await expect('B rend son travail', true, b.put('dev/rendus/t1/r1', { par: B.uid, type: 'envoi', t: TS, texte: 'Voilà', lien: 'https://exemple.fr', pj: { f1: { nom: 'a.png', type: 'image/png', taille: 10 } } }));
await expect('lien non web refusé', false, b.put('dev/rendus/t1/r9', { par: B.uid, type: 'envoi', t: TS, lien: 'javascript:alert(1)' }));
await expect('B ne rend pas au nom de C', false, b.put('dev/rendus/t1/r2', { par: C.uid, type: 'envoi', t: TS }));
await expect('B ne s’écrit pas d’avis', false, b.put('dev/rendus/t1/r3', { par: B.uid, type: 'avis', ok: true, t: TS }));
await expect('B modifie son rendu', true, b.patch('dev/rendus/t1/r1', { texte: 'Changé', modif: TS }));
await expect('B indique son temps passé', true, b.patch('dev/rendus/t1/r1', { duree: 90 }));
await expect('temps passé absurde refusé', false, b.patch('dev/rendus/t1/r1', { duree: 99999 }));
await expect('B ne change pas la date d’envoi', false, b.put('dev/rendus/t1/r1/t', 1000));
await expect('B ne transforme pas son rendu en avis', false, b.put('dev/rendus/t1/r1/type', 'avis'));
await expect('B répond par une fiche idée (idée liée à la tâche)', true, b.put('dev/idees/fi1', { type: 'idee', titre: 'Fiche', par: B.uid, t: TS, statut: 'nouveau', tache: 't1' }));
await expect('idée liée à une tâche inexistante refusée', false, b.put('dev/idees/fi2', { type: 'idee', titre: 'Fiche', par: B.uid, t: TS, statut: 'nouveau', tache: 'zzz' }));
await expect('la fiche apparaît comme rendu', true, b.put('dev/rendus/t1/ri', { par: B.uid, type: 'envoi', t: TS, idee: 'fi1', texte: 'Fiche' }));
await expect('B ne rend pas sur la tâche de C', false, b.put('dev/rendus/t2/r4', { par: B.uid, type: 'envoi', t: TS }));
await expect('A écrit un avis', true, a.put('dev/rendus/t1/r5', { par: A.uid, type: 'avis', pour: B.uid, ok: false, texte: 'Plus grand', t: TS }));
await expect('B lit les rendus de sa tâche', true, b.get('dev/rendus/t1'));
await expect('C ne lit pas les rendus de la tâche de B', false, c.get('dev/rendus/t1'));
await expect('B ne lit pas les rendus de la tâche de C', false, b.get('dev/rendus/t2'));
await expect('A lit tous les rendus d’une tâche', true, a.get('dev/rendus/t2'));
/* commentaires sous les rendus : les personnes de la tâche et les administrateurs */
const CR = (u, texte = 'Joli travail') => ({ par: u.uid, texte, t: TS });
await expect('B commente son rendu', true, b.put('dev/comsRendus/t1/r1/k1', CR(B)));
await expect('A commente le rendu de B', true, a.put('dev/comsRendus/t1/r1/k2', CR(A, 'Bravo, un peu plus grand ?')));
await expect('B commente la fiche idée rendue', true, b.put('dev/comsRendus/t1/ri/k3', CR(B)));
await expect('B lit les commentaires de sa tâche', true, b.get('dev/comsRendus/t1'));
await expect('C (hors de la tâche) ne lit pas les commentaires', false, c.get('dev/comsRendus/t1'));
await expect('C (hors de la tâche) ne commente pas', false, c.put('dev/comsRendus/t1/r1/k4', CR(C)));
await expect('un compte hors de l’équipe ne commente pas', false, d.put('dev/comsRendus/t1/r1/k4', CR(D)));
await expect('B ne commente pas au nom de A', false, b.put('dev/comsRendus/t1/r1/k4', CR(A)));
await expect('commentaire vide refusé', false, b.put('dev/comsRendus/t1/r1/k4', CR(B, '')));
await expect('commentaire de plus de 2000 caractères refusé', false, b.put('dev/comsRendus/t1/r1/k4', CR(B, 'x'.repeat(2001))));
await expect('champ inconnu refusé', false, b.put('dev/comsRendus/t1/r1/k4', { ...CR(B), note: 5 }));
await expect('pas de commentaire sous un avis', false, b.put('dev/comsRendus/t1/r5/k4', CR(B)));
await expect('pas de commentaire sous un rendu qui n’existe pas', false, b.put('dev/comsRendus/t1/rx/k4', CR(B)));
await expect('B écrit un second commentaire', true, b.put('dev/comsRendus/t1/r1/k5', CR(B, 'à supprimer')));
await expect('B ne réécrit pas un commentaire déjà envoyé', false, b.put('dev/comsRendus/t1/r1/k1', CR(B, 'Changé')));
await expect('B ne supprime pas le commentaire de A', false, b.del('dev/comsRendus/t1/r1/k2'));
await expect('B ne vide pas les commentaires d’un rendu encore là', false, b.del('dev/comsRendus/t1/r1'));
await expect('B supprime son commentaire', true, b.del('dev/comsRendus/t1/r1/k5'));
await expect('A supprime le commentaire de B', true, a.del('dev/comsRendus/t1/r1/k1'));
await expect('A n’écrit pas un commentaire au nom de B', false, a.put('dev/comsRendus/t1/r1/k6', CR(B)));
await expect('B ne lit pas tous les commentaires', false, b.get('dev/comsRendus'));
await expect('A lit tous les commentaires (avancée de l’équipe)', true, a.get('dev/comsRendus'));
/* réactions sur les rendus (dev/reacRendus, à part des rendus) et sur leurs commentaires : les personnes de la tâche et les administrateurs */
const RR = (u, rid = 'r1', tid = 't1') => `dev/reacRendus/${tid}/${rid}/${u.uid}`, RC = (u) => `dev/comsRendus/t1/r1/k2/reac/${u.uid}`;
await expect('un membre voit que les nouvelles règles sont en ligne', true, c.get('dev/regles/reactions'));
await expect('un compte hors de l’équipe ne lit pas ce repère', false, d.get('dev/regles/reactions'));
await expect('personne n’écrit ce repère', false, a.put('dev/regles/reactions', true));
for (const k of ['up', 'down', 'coeur', 'rire', 'pleure', 'feu', 'bravo', 'ok', 'hmm', 'vu']) await expect(`B réagit « ${k} » à un rendu`, true, b.put(RR(B), k));
await expect('A réagit au rendu de B', true, a.put(RR(A), 'bravo'));
await expect('réaction inconnue refusée (rendu)', false, b.put(RR(B), 'caca'));
await expect('B lit les réactions de sa tâche', true, b.get('dev/reacRendus/t1'));
await expect('B ne lit pas les réactions de la tâche de C', false, b.get('dev/reacRendus/t2'));
await expect('B ne lit pas toutes les réactions', false, b.get('dev/reacRendus'));
await expect('C (hors de la tâche) ne lit pas les réactions', false, c.get('dev/reacRendus/t1'));
await expect('C (hors de la tâche) ne réagit pas à un rendu', false, c.put(RR(C), 'up'));
await expect('un compte hors de l’équipe ne réagit pas à un rendu', false, d.put(RR(D), 'up'));
await expect('B ne réagit pas au nom de A (rendu)', false, b.put(RR(A), 'down'));
await expect('B ne retire pas la réaction de A', false, b.del(RR(A)));
await expect('pas de réaction sur un avis', false, b.put(RR(B, 'r5'), 'up'));
await expect('pas de réaction sur un rendu qui n’existe pas', false, b.put(RR(B, 'rx'), 'up'));
await expect('B ne vide pas les réactions d’un rendu encore là', false, b.del('dev/reacRendus/t1/r1'));
await expect('B retire sa réaction (rendu)', true, b.del(RR(B)));
await expect('B réagit à un commentaire sous un rendu', true, b.put(RC(B), 'hmm'));
await expect('B change sa réaction (commentaire)', true, b.put(RC(B), 'vu'));
await expect('A réagit à un commentaire sous un rendu', true, a.put(RC(A), 'ok'));
await expect('réaction inconnue refusée (commentaire)', false, b.put(RC(B), 'caca'));
await expect('C (hors de la tâche) ne réagit pas à un commentaire', false, c.put(RC(C), 'up'));
await expect('B ne réagit pas au nom de A (commentaire)', false, b.put(RC(A), 'up'));
await expect('B ne retire pas la réaction de A (commentaire)', false, b.del(RC(A)));
await expect('réaction sur un commentaire inexistant refusée', false, b.put(`dev/comsRendus/t1/r1/kx/reac/${B.uid}`, 'up'));
await expect('commentaire créé avec des réactions refusé (rendu)', false, b.put('dev/comsRendus/t1/r1/k7', { ...CR(B), reac: { [A.uid]: 'up' } }));
await expect('B retire sa réaction (commentaire)', true, b.del(RC(B)));
await expect('B supprime son rendu', true, b.del('dev/rendus/t1/r1'));
await expect('C (hors de la tâche) n’efface pas les réactions restantes', false, c.del('dev/reacRendus/t1/r1'));
await expect('rendu supprimé : B efface ses réactions restantes', true, b.del('dev/reacRendus/t1/r1'));
await expect('B réagit à la fiche idée rendue', true, b.put(RR(B, 'ri'), 'feu'));
await expect('B n’efface pas toutes les réactions de la tâche', false, b.del('dev/reacRendus/t1'));
await expect('A efface les réactions d’une tâche supprimée', true, a.del('dev/reacRendus/t1'));
await expect('rendu supprimé : B efface ses commentaires restants', true, b.del('dev/comsRendus/t1/r1'));
await expect('B ne supprime pas l’avis de A', false, b.del('dev/rendus/t1/r5'));

/* fichiers */
await expect('B envoie la fiche d’un fichier', true, b.put('dev/pj/f1/m', { nom: 'a.png', type: 'image/png', taille: 10, n: 1, par: B.uid, t: TS }));
await expect('B envoie son contenu', true, b.put('dev/pj/f1/c/0', 'iVBORw0KGgo='));
await expect('B marque l’envoi fini', true, b.put('dev/pj/f1/m/ok', true));
await expect('C lit le fichier (membre)', true, c.get('dev/pj/f1'));
await expect('D ne lit pas le fichier', false, d.get('dev/pj/f1'));
await expect('C ne remplace pas le fichier de B', false, c.put('dev/pj/f1/c/0', 'AAAA'));
await expect('C ne supprime pas le fichier de B', false, c.del('dev/pj/f1'));
await expect('C n’envoie pas au nom de B', false, c.put('dev/pj/f2/m', { nom: 'b.png', type: 'image/png', taille: 10, n: 1, par: B.uid, t: TS }));
await expect('fichier trop gros refusé', false, c.put('dev/pj/f3/m', { nom: 'b.wav', type: 'audio/wav', taille: 30e6, n: 1, par: C.uid, t: TS }));
await expect('D (non membre) n’envoie pas de fichier', false, d.put('dev/pj/f4/m', { nom: 'x', type: 'x', taille: 1, n: 1, par: D.uid, t: TS }));
await expect('B supprime son fichier', true, b.del('dev/pj/f1'));

/* réactions du chat */
await expect('B écrit dans le chat', true, b.put('dev/chat/m9', { par: B.uid, texte: 'Salut', t: TS }));
await expect('C réagit 🔥', true, c.put(`dev/chat/m9/reac/${C.uid}`, 'feu'));
await expect('C change sa réaction', true, c.put(`dev/chat/m9/reac/${C.uid}`, 'coeur'));
await expect('réaction inconnue refusée', false, c.put(`dev/chat/m9/reac/${C.uid}`, 'caca'));
await expect('C ne réagit pas au nom de B', false, c.put(`dev/chat/m9/reac/${B.uid}`, 'up'));
await expect('réaction sur un message inexistant refusée', false, c.put(`dev/chat/zz404/reac/${C.uid}`, 'up'));
await expect('message créé avec des réactions refusé', false, b.put('dev/chat/m10', { par: B.uid, texte: 'X', t: TS, reac: { [C.uid]: 'up' } }));
for (const k of ['bravo', 'ok', 'hmm', 'vu']) await expect(`C réagit « ${k} » dans le chat`, true, c.put(`dev/chat/m9/reac/${C.uid}`, k));
await expect('C retire sa réaction', true, c.del(`dev/chat/m9/reac/${C.uid}`));

/* points d'activité */
await expect('A range les points', true, a.put('dev/activite', { [B.uid]: { pts: 12, sem: 2, n: { idee: 1 } }, _t: TS }));
await expect('A lit tous les rendus (pour les points)', true, a.get('dev/rendus'));
await expect('B ne lit pas tous les rendus', false, b.get('dev/rendus'));
await expect('B lit les points', true, b.get('dev/activite'));
await expect('B ne se donne pas de points', false, b.put(`dev/activite/${B.uid}/pts`, 999));
await expect('D (non membre) ne lit pas les points', false, d.get('dev/activite'));

/* idées et bugs */
await expect('B propose une idée', true, b.put('dev/idees/i1', { type: 'idee', titre: 'Neige', par: B.uid, t: TS, statut: 'nouveau' }));
await expect('B ne s’attribue pas un état', false, b.put('dev/idees/i2', { type: 'idee', titre: 'X', par: B.uid, t: TS, statut: 'fait' }));
await expect('B ne publie pas au nom de C', false, b.put('dev/idees/i3', { type: 'bug', titre: 'X', par: C.uid, t: TS, statut: 'nouveau' }));
await expect('B corrige son titre', true, b.put('dev/idees/i1/titre', 'Neige à Noël'));
await expect('C ne corrige pas le titre de B', false, c.put('dev/idees/i1/titre', 'Pirate'));
await expect('C soutient l’idée', true, c.put(`dev/idees/i1/votes/${C.uid}`, true));
await expect('C ne vote pas pour B', false, c.put(`dev/idees/i1/votes/${B.uid}`, true));
await expect('C n’a pas tout compris', true, c.put(`dev/idees/i1/flous/${C.uid}`, true));
await expect('C ne met pas de « ? » au nom de B', false, c.put(`dev/idees/i1/flous/${B.uid}`, true));
await expect('C ne remet pas les « ? » à zéro', false, c.del('dev/idees/i1/flous'));
await expect('B précise son texte et remet les « ? » à zéro', true, b.patch('dev/idees/i1', { texte: 'Plus clair', flous: null }));
await expect('B ne met pas de « ? » pour C', false, b.put('dev/idees/i1/flous', { [C.uid]: true }));
await expect('C commente l’idée', true, c.put('dev/idees/i1/coms/k1', { par: C.uid, texte: 'Et en été ?', t: TS }));
await expect('C ne commente pas au nom de B', false, c.put('dev/idees/i1/coms/k2', { par: B.uid, texte: 'X', t: TS }));
await expect('B ne supprime pas le commentaire de C', false, b.del('dev/idees/i1/coms/k1'));
await expect('commentaire vide refusé', false, c.put('dev/idees/i1/coms/k3', { par: C.uid, texte: '', t: TS }));
await expect('B réagit au commentaire de C', true, b.put(`dev/idees/i1/coms/k1/reac/${B.uid}`, 'bravo'));
await expect('B change sa réaction (idée)', true, b.put(`dev/idees/i1/coms/k1/reac/${B.uid}`, 'coeur'));
await expect('C réagit à son propre commentaire', true, c.put(`dev/idees/i1/coms/k1/reac/${C.uid}`, 'vu'));
await expect('réaction inconnue refusée (idée)', false, b.put(`dev/idees/i1/coms/k1/reac/${B.uid}`, 'caca'));
await expect('B ne réagit pas au nom de C (idée)', false, b.put(`dev/idees/i1/coms/k1/reac/${C.uid}`, 'up'));
await expect('un compte hors de l’équipe ne réagit pas (idée)', false, d.put(`dev/idees/i1/coms/k1/reac/${D.uid}`, 'up'));
await expect('réaction sur un commentaire d’idée inexistant refusée', false, b.put(`dev/idees/i1/coms/kx/reac/${B.uid}`, 'up'));
await expect('commentaire d’idée créé avec des réactions refusé', false, c.put('dev/idees/i1/coms/k4', { par: C.uid, texte: 'X', t: TS, reac: { [B.uid]: 'up' } }));
await expect('B retire sa réaction (idée)', true, b.del(`dev/idees/i1/coms/k1/reac/${B.uid}`));
await expect('A retire à B les idées', true, a.put(`dev/membres/${B.uid}/perm/idees`, false));
await expect('sans la permission des idées, B ne réagit plus', false, b.put(`dev/idees/i1/coms/k1/reac/${B.uid}`, 'up'));
await expect('A rend à B les idées', true, a.put(`dev/membres/${B.uid}/perm/idees`, true));
await expect('C supprime son commentaire', true, c.del('dev/idees/i1/coms/k1'));
await expect('idée créée avec des « ? » refusée', false, b.put('dev/idees/i4', { type: 'idee', titre: 'X', par: B.uid, t: TS, statut: 'nouveau', flous: { [C.uid]: true } }));
await expect('C ne change pas l’état', false, c.put('dev/idees/i1/statut', 'fait'));
await expect('A change l’état et répond', true, a.patch('dev/idees/i1', { statut: 'retenu', rep: 'Bonne idée' }));
await expect('B ne corrige plus une idée retenue', false, b.put('dev/idees/i1/titre', 'Encore'));
await expect('B ne supprime plus une idée retenue', false, b.del('dev/idees/i1'));
await expect('A révoque l’accès aux idées de C', true, a.put(`dev/membres/${C.uid}/perm/idees`, false));
await expect('C ne lit plus les idées', false, c.get('dev/idees'));
await expect('C ne propose plus d’idée', false, c.put('dev/idees/i4', { type: 'idee', titre: 'X', par: C.uid, t: TS, statut: 'nouveau' }));

/* chat */
await expect('B écrit dans le chat', true, b.put('dev/chat/m1', { par: B.uid, texte: 'Salut !', t: TS }));
await expect('B n’écrit pas au nom de C', false, b.put('dev/chat/m2', { par: C.uid, texte: 'Faux', t: TS }));
await expect('message vide refusé', false, b.put('dev/chat/m3', { par: B.uid, texte: '', t: TS }));
await expect('C lit le chat', true, c.get('dev/chat'));
await expect('C ne supprime pas le message de B', false, c.del('dev/chat/m1'));
await expect('B ne modifie pas son message', false, b.put('dev/chat/m1/texte', 'Changé'));
await expect('C écrit', true, c.put('dev/chat/m4', { par: C.uid, texte: 'Coucou', t: TS }));
await expect('A supprime le message de C', true, a.del('dev/chat/m4'));
await expect('B supprime son message', true, b.del('dev/chat/m1'));
await expect('A coupe le chat à C', true, a.put(`dev/membres/${C.uid}/perm/chat`, false));
await expect('C ne lit plus le chat', false, c.get('dev/chat'));

/* votes d'équipe */
const V1 = { par: B.uid, titre: 'On ajoute un mode nuit ?', type: 'choix', options: { o1: 'Pour', o2: 'Contre', o3: 'Sans avis' }, t: TS };
await expect('B lance un vote', true, b.put('dev/votes/v1', V1));
await expect('C lit les votes', true, c.get('dev/votes'));
await expect('un inconnu ne lit pas les votes', false, d.get('dev/votes'));
await expect('un inconnu ne lance pas de vote', false, d.put('dev/votes/v9', { ...V1, par: D.uid }));
await expect('C ne lance pas un vote au nom de B', false, c.put('dev/votes/v2', V1));
await expect('vote à une seule réponse refusé', false, c.put('dev/votes/v2', { par: C.uid, titre: 'X', type: 'choix', options: { o1: 'Oui' }, t: TS }));
await expect('vote créé déjà rempli refusé', false, c.put('dev/votes/v2', { ...V1, par: C.uid, voix: { [C.uid]: 'o1' } }));
await expect('vote créé déjà clos refusé', false, c.put('dev/votes/v2', { ...V1, par: C.uid, clos: TS }));
await expect('C lance un sondage ouvert', true, c.put('dev/votes/v3', { par: C.uid, titre: 'Quel nom pour la carte ?', texte: 'Proposez !', type: 'ouvert', idee: 'i1', t: TS }));
await expect('C vote « Pour »', true, c.put(`dev/votes/v1/voix/${C.uid}`, 'o1'));
await expect('C change d’avis', true, c.put(`dev/votes/v1/voix/${C.uid}`, 'o2'));
await expect('réponse qui n’existe pas refusée', false, c.put(`dev/votes/v1/voix/${C.uid}`, 'o5'));
await expect('C ne vote pas au nom de B', false, c.put(`dev/votes/v1/voix/${B.uid}`, 'o1'));
await expect('pas de choix dans un sondage ouvert', false, b.put(`dev/votes/v3/voix/${B.uid}`, 'o1'));
await expect('B répond au sondage', true, b.put(`dev/votes/v3/reponses/${B.uid}`, { texte: 'La jungle', t: TS }));
await expect('réponse vide refusée', false, b.put(`dev/votes/v3/reponses/${B.uid}`, { texte: '', t: TS }));
await expect('C n’écrit pas la réponse de B', false, c.put(`dev/votes/v3/reponses/${B.uid}`, { texte: 'Faux', t: TS }));
await expect('C explique son vote', true, c.put(`dev/votes/v1/reponses/${C.uid}`, { texte: 'Trop de travail', t: TS }));
await expect('C ne change pas la question de B', false, c.put('dev/votes/v1/titre', 'Autre'));
await expect('C ne clôt pas le vote de B', false, c.put('dev/votes/v1/clos', TS));
await expect('B clôt son vote', true, b.put('dev/votes/v1/clos', TS));
await expect('plus de vote une fois clos', false, c.put(`dev/votes/v1/voix/${C.uid}`, 'o1'));
await expect('plus de réponse une fois clos', false, c.put(`dev/votes/v1/reponses/${C.uid}`, { texte: 'Encore', t: TS }));
await expect('B rouvre son vote', true, b.del('dev/votes/v1/clos'));
await expect('C revote après réouverture', true, c.put(`dev/votes/v1/voix/${C.uid}`, 'o1'));
await expect('C retire son vote', true, c.del(`dev/votes/v1/voix/${C.uid}`));
await expect('C ne supprime pas le vote de B', false, c.del('dev/votes/v1'));
await expect('A clôt le sondage de C', true, a.put('dev/votes/v3/clos', TS));
await expect('C supprime son sondage', true, c.del('dev/votes/v3'));
await expect('A supprime le vote de B', true, a.del('dev/votes/v1'));

/* administrateurs nommés par le créateur */
await expect('B ne se nomme pas administrateur', false, b.patch(`dev/membres/${B.uid}`, { role: 'admin' }));
await expect('C n’écrit pas les objectifs avant d’être administrateur', false, c.put('dev/majs/zz', { nom: 'Test' }));
await expect('A nomme C administrateur', true, a.patch(`dev/membres/${C.uid}`, { role: 'admin', perm: { stats: true, retours: true, idees: true, chat: true } }));
await expect('C (administrateur) écrit les objectifs', true, c.put('dev/majs/zz', { nom: 'Test' }));
await expect('C (administrateur) ne modifie pas la fiche du jeu de la promo', false, c.patch('dev/jeux/coc', { nom: 'Pirate' }));
await expect('C (administrateur) ne change pas le lien de la version promo', false, c.put('dev/jeux/coc/liens/a/url', 'https://pirate.example'));
await expect('C (administrateur) n’ajoute pas de fiche de jeu', false, c.put('dev/jeux/zz', { nom: 'Test' }));
await expect('C (administrateur) lit les demandes d’inscription', true, c.get('dev/demandes'));
await expect('C (administrateur) lit les demandes sur les données', true, c.get('ret'));
await expect('C (administrateur) passe B en invité', true, c.patch(`dev/membres/${B.uid}`, { role: 'invite' }));
await expect('C (administrateur) ne nomme pas B administrateur', false, c.patch(`dev/membres/${B.uid}`, { role: 'admin' }));
await expect('C (administrateur nommé) supprime un commentaire de B sous un rendu', true, c.del('dev/comsRendus/t1/ri/k3'));
await expect('C (administrateur) ne touche pas au créateur', false, c.patch(`dev/membres/${A.uid}`, { role: 'invite' }));
await expect('C ne prend pas la place du créateur', false, c.put('dev/owner', C.uid));
await expect('A repasse B en collaboratrice', true, a.patch(`dev/membres/${B.uid}`, { role: 'collab' }));
await expect('A retire le rôle d’administrateur à C', true, a.patch(`dev/membres/${C.uid}`, { role: 'invite' }));
await expect('C n’écrit plus les objectifs', false, c.put('dev/majs/zz2', { nom: 'Test' }));
await expect('A supprime l’objectif de test', true, a.del('dev/majs/zz'));
/* versions des collaborateurs sur la fiche d'un jeu */
const VP = { nom: 'Version de Tom', url: 'https://tom.github.io/clashofcabs/', desc: 'Mon essai', t: TS };
await expect('C ajoute sa version au jeu', true, c.put(`dev/jeux/coc/perso/${C.uid}`, VP));
await expect('C modifie sa version', true, c.put(`dev/jeux/coc/perso/${C.uid}/desc`, 'Avec la neige'));
await expect('B n’écrit pas la version de C', false, b.put(`dev/jeux/coc/perso/${C.uid}`, { ...VP, nom: 'Faux' }));
await expect('lien qui ne commence pas par https refusé', false, b.put(`dev/jeux/coc/perso/${B.uid}`, { ...VP, url: 'javascript:alert(1)' }));
await expect('version sur un jeu inexistant refusée', false, b.put(`dev/jeux/zz404/perso/${B.uid}`, VP));
await expect('un inconnu n’ajoute pas de version', false, d.put(`dev/jeux/coc/perso/${D.uid}`, VP));
await expect('A enlève la version de C', true, a.del(`dev/jeux/coc/perso/${C.uid}`));
await expect('B ajoute sa version', true, b.put(`dev/jeux/coc/perso/${B.uid}`, VP));
await expect('B retire sa version', true, b.del(`dev/jeux/coc/perso/${B.uid}`));

/* retrait */
await expect('A retire B', true, a.del('dev/membres/' + B.uid));
await expect('B retiré ne lit plus les jeux', false, b.get('dev/jeux'));
await expect('B retiré ne lit plus les statistiques', false, b.get('s'));

/* le formulaire et les statistiques marchent toujours sans compte */
await expect('le jeu envoie une fiche de statistiques', true, fetch(`${DB}/s/zz1.json?ns=${NS}`, { method: 'PATCH', body: JSON.stringify({ p: 'abc', t1: Date.now(), a: 3 }) }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() })));
await expect('le formulaire envoie un avis', true, fetch(`${DB}/fb/zzzzzzzzzzzzzz.json?ns=${NS}`, { method: 'PUT', body: JSON.stringify({ v: 1, anon: true, played: 'non', t: Date.now() - (Date.now() % 864e5) }) }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() })));
const anon = (m, p, b) => fetch(`${DB}/${p}.json?ns=${NS}`, { method: m, body: JSON.stringify(b) }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() }));
await expect('le formulaire envoie une fiche photo avec ses autorisations', true, anon('PUT', 'tr/zzzzzzzzzzzzzz', { v: 1, name: 'Zoé', n: 1, ok: true, lg: '2026-12-15' }));
await expect('une fiche photo sans version des autorisations est refusée', false, anon('PUT', 'tr/yyyyyyyyyyyyyy', { v: 1, name: 'Zoé', n: 1, ok: true }));
await expect('le formulaire envoie une demande sur ses données', true, anon('PUT', 'ret/zzzzzzzzzzzzzz', { v: 1, name: 'Zoé', what: 'avis', t: { '.sv': 'timestamp' } }));
await expect('personne ne lit les demandes sans compte', false, fetch(`${DB}/ret.json?ns=${NS}`).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() })));
await expect('personne ne lit les statistiques sans compte', false, fetch(`${DB}/s.json?ns=${NS}`).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() })));

console.log(`${pass} règles vérifiées, ${fail} en échec`);
console.log(fail ? 'ÉCHEC' : 'OK');
process.exit(fail ? 1 : 0);
