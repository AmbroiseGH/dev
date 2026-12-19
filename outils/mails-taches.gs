/* Dev : un mail aux collaborateurs quand l'administrateur leur confie des tâches,
   et un mail à toute l'équipe à chaque mise à jour de l'appli (liste nouveautes.json du dépôt).
   Script Google Apps Script (script.google.com), lancé chaque minute par un déclencheur.
   Il attend 5 minutes sans nouvelle tâche (chaque ajout ou modification relance l'attente),
   puis envoie à chaque personne UN mail qui résume toutes les tâches qu'on vient de lui confier.
   Le mail part de ton compte Gmail. Une personne n'est prévenue qu'une fois par tâche (dev/taches/<id>/notif/<uid>).

   Mise en place (une fois) :
   1. Projet › Paramètres (roue dentée) › Propriétés du script › Ajouter : nom SECRET, valeur = le secret de la base.
   2. Choisir la fonction « installer » en haut, cliquer « Exécuter », accepter les autorisations.
   Tu reçois une copie de chaque mail envoyé (copie cachée pour les tâches, un exemplaire « [Copie] » pour les mises à jour).
   « essai » t'envoie un exemple de chaque mail à toi seul ; « desinstaller » arrête tout.
   Mises à jour : à l'installation, la dernière nouveauté de nouveautes.json est annoncée une fois ;
   ensuite chaque nouvelle entrée (numéro n plus grand) part dans les minutes qui suivent sa mise en ligne.
   Abonnés sans compte dans l'appli : propriété ABONNES = « Prénom Nom <adresse>, Prénom Nom <adresse> » ;
   ils reçoivent les mails de nouveautés (pas ceux des tâches). Les adresses restent dans ton script, jamais dans le dépôt. */

var BASE = 'https://ifmkgames-default-rtdb.europe-west1.firebasedatabase.app';
var APPLI = 'https://ambroisegh.github.io/dev/';
var ATTENTE = 5 * 60 * 1000;

function installer() {
  desinstaller();
  PropertiesService.getScriptProperties().setProperty('DEPUIS', String(Date.now()));
  ScriptApp.newTrigger('verifier').timeBased().everyMinutes(1).create();
  lire_('dev/owner'); // vérifie le secret tout de suite
  Logger.log('Installé : les tâches ajoutées à partir de maintenant seront annoncées par mail.');
}

function desinstaller() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'verifier') ScriptApp.deleteTrigger(t); });
}

function verifier() {
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(1000)) return;
  try {
    var depuis = Number(PropertiesService.getScriptProperties().getProperty('DEPUIS') || Date.now());
    var data = { taches: lire_('dev/taches'), membres: lire_('dev/membres'), demandes: lire_('dev/demandes'), owner: lire_('dev/owner'), jeux: lire_('dev/jeux') };
    var plan = aEnvoyer(data, Date.now(), depuis, ATTENTE);
    plan.mails.forEach(function (m) {
      MailApp.sendEmail({ to: m.email, bcc: moi_(), subject: m.sujet, htmlBody: m.html, body: m.texte, name: 'Dev · nos jeux' });
      m.taches.forEach(function (t) { ecrire_('dev/taches/' + t.id + '/notif/' + m.uid, true); });
    });
    plan.sansMail.forEach(function (x) { ecrire_('dev/taches/' + x.tid + '/notif/' + x.uid, true); });
    annoncerMaj_(data);
  } finally { verrou.releaseLock(); }
}

/* Logique pure (testée hors de Google) : qui prévenir, et avec quel mail. */
function aEnvoyer(d, now, depuis, attente) {
  var T = d.taches || {}, M = d.membres || {}, D = d.demandes || {}, J = d.jeux || {};
  var attente_ = [], dernier = 0;
  Object.keys(T).forEach(function (id) {
    var t = T[id] || {};
    var quand = Number(t.modif || t.t || 0);
    if (t.fini || quand < depuis) return;
    Object.keys(t.pour || {}).forEach(function (uid) {
      if (uid === d.owner || !M[uid] || (t.notif && t.notif[uid])) return;
      attente_.push({ tid: id, uid: uid }); if (quand > dernier) dernier = quand;
    });
  });
  if (!attente_.length || now - dernier < attente) return { mails: [], sansMail: [], attendre: attente_.length > 0 };
  var parPersonne = {}, sansMail = [];
  attente_.forEach(function (x) {
    var email = D[x.uid] && D[x.uid].email;
    if (!email) { sansMail.push(x); return; }
    (parPersonne[x.uid] = parPersonne[x.uid] || []).push(x.tid);
  });
  var mails = Object.keys(parPersonne).map(function (uid) {
    var ts = parPersonne[uid].map(function (id) { var t = T[id]; return { id: id, titre: t.titre || 'Sans titre', jeu: (J[t.jeu] && J[t.jeu].nom) || '', echeance: t.echeance || '', prio: t.priorite === 'haute' }; })
      .sort(function (a, b) { return (a.echeance || '9999').localeCompare(b.echeance || '9999'); });
    var prenom = String((M[uid].nom || '').split(/\s+/)[0] || '');
    var n = ts.length;
    var sujet = n > 1 ? 'Dev · ' + n + ' nouvelles tâches pour toi' : 'Dev · Nouvelle tâche : ' + ts[0].titre;
    var ligne = function (t) { return t.titre + (t.jeu ? ' (' + t.jeu + ')' : '') + (t.echeance ? ', à rendre le ' + jour_(t.echeance) : '') + (t.prio ? ', prioritaire' : ''); };
    var texte = 'Bonjour ' + prenom + ',\n\n' + (n > 1 ? 'On vient de te confier ' + n + ' tâches' : 'On vient de te confier une tâche') + ' dans Dev :\n\n'
      + ts.map(function (t) { return '- ' + ligne(t) + '\n  ' + APPLI + '#/taches/' + t.id; }).join('\n') + '\n\nÀ bientôt dans Dev !';
    var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2a211b;max-width:560px">'
      + '<p>Bonjour ' + esc_(prenom) + ',</p><p>' + (n > 1 ? 'On vient de te confier <b>' + n + ' tâches</b>' : 'On vient de te confier <b>une tâche</b>') + ' dans Dev :</p>'
      + '<table style="border-collapse:collapse;width:100%">' + ts.map(function (t) {
        return '<tr><td style="padding:10px 12px;border:1px solid #eadfd3;border-radius:8px"><a href="' + APPLI + '#/taches/' + encodeURIComponent(t.id) + '" style="color:#c4541a;font-weight:bold;text-decoration:none">' + esc_(t.titre) + '</a>'
          + (t.prio ? ' <span style="color:#cf3f3f;font-size:13px">● prioritaire</span>' : '')
          + '<div style="color:#7a6e64;font-size:13px;margin-top:3px">' + esc_([t.jeu, t.echeance ? 'à rendre le ' + jour_(t.echeance) : ''].filter(String).join(' · ')) + '</div></td></tr>';
      }).join('') + '</table>'
      + '<p style="margin-top:18px"><a href="' + APPLI + '#/taches" style="background:#f07a2a;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:bold">Ouvrir mes tâches</a></p>'
      + '<p style="color:#9c948a;font-size:12px">Mail envoyé par l’appli Dev de l’équipe.</p></div>';
    return { uid: uid, email: D[uid].email, sujet: sujet, texte: texte, html: html, taches: ts };
  });
  return { mails: mails, sansMail: sansMail, attendre: false };
}

/* Mises à jour de l'appli : nouveautes.json est publié avec l'appli (GitHub Pages). */
function annoncerMaj_(data) {
  var props = PropertiesService.getScriptProperties();
  var r = UrlFetchApp.fetch(APPLI + 'nouveautes.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return;
  var vu = props.getProperty('MAJ_VU');
  var plan = majAEnvoyer(JSON.parse(r.getContentText()), vu === null ? null : Number(vu), data, abonnes_(props.getProperty('ABONNES')));
  if (!plan) return;
  props.setProperty('MAJ_VU', String(plan.n)); // noté avant l'envoi : jamais deux fois le même mail
  plan.mails.forEach(function (m) { MailApp.sendEmail({ to: m.email, subject: m.sujet, htmlBody: m.html, body: m.texte, name: 'Dev · nos jeux' }); });
  // ta copie : un seul exemplaire (le mail est le même pour tout le monde), avec la liste des destinataires
  if (plan.mails.length) MailApp.sendEmail({ to: moi_(), subject: '[Copie] ' + plan.mails[0].sujet, name: 'Dev · nos jeux',
    htmlBody: '<p style="font-family:Arial,sans-serif;color:#7a6e64;font-size:13px">Envoyé à : ' + esc_(plan.mails.map(function (m) { return m.email; }).join(', ')) + '</p>' + plan.mails[0].html,
    body: 'Envoyé à : ' + plan.mails.map(function (m) { return m.email; }).join(', ') + '\n\n' + plan.mails[0].texte });
}

/* Propriété ABONNES : personnes qui reçoivent les nouveautés sans être membres de l'appli,
   séparées par des virgules, sous la forme « Prénom Nom <adresse> » ou simplement « adresse ». */
function abonnes_(txt) {
  return String(txt || '').split(/[,;\n]/).map(function (x) {
    x = x.trim(); if (!x) return null;
    var m = x.match(/^(.*)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
    if (m) return { nom: m[1].trim(), email: m[2] };
    return /^[^\s@]+@[^\s@]+$/.test(x) ? { nom: '', email: x } : null;
  }).filter(Boolean);
}

/* Logique pure : quelles nouveautés annoncer (vu = dernier numéro déjà annoncé, null la première fois), et à qui. */
function majAEnvoyer(liste, vu, d, extra) {
  var L = (liste || []).filter(function (x) { return x && typeof x.n === 'number' && x.titre; }).sort(function (a, b) { return a.n - b.n; });
  if (!L.length) return null;
  var dernier = L[L.length - 1];
  var neuves = vu === null ? [dernier] : L.filter(function (x) { return x.n > vu; });
  if (!neuves.length) return null;
  neuves.reverse();
  var M = d.membres || {}, D = d.demandes || {};
  var sujet = neuves.length > 1 ? 'Dev · ' + neuves.length + ' nouveautés dans l’appli' : 'Dev · Nouveauté : ' + neuves[0].titre;
  var mails = [], dest = [], deja = {};
  Object.keys(M).forEach(function (uid) {
    var email = D[uid] && D[uid].email;
    if (uid === d.owner || !email) return;
    deja[String(email).toLowerCase()] = true;
    dest.push({ uid: uid, email: email, prenom: String((M[uid].nom || '').split(/\s+/)[0] || '') });
  });
  // abonnés en plus des membres (propriété ABONNES du script), sans doublon
  (extra || []).forEach(function (a) {
    if (!a || !a.email || deja[a.email.toLowerCase()]) return;
    deja[a.email.toLowerCase()] = true;
    dest.push({ uid: '', email: a.email, prenom: String((a.nom || '').split(/\s+/)[0] || '') });
  });
  dest.forEach(function (x) {
    var uid = x.uid, email = x.email, prenom = x.prenom;
    var texte = 'Bonjour ' + prenom + ',\n\nL’appli Dev vient d’être mise à jour :\n\n' + neuves.map(function (x) {
      return x.titre + '\n' + (x.points || []).map(function (p) { return '- ' + p; }).join('\n') + '\n' + APPLI + (x.lien || '');
    }).join('\n\n') + '\n\nÀ bientôt dans Dev !';
    var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2a211b;max-width:560px">'
      + '<p>Bonjour ' + esc_(prenom) + ',</p><p>L’appli Dev vient d’être mise à jour :</p>'
      + neuves.map(function (x) {
        return '<div style="padding:12px 14px;border:1px solid #eadfd3;border-radius:10px;margin-bottom:10px">'
          + '<div style="color:#c4541a;font-weight:bold;font-size:16px">' + esc_(x.titre) + '</div>'
          + '<ul style="margin:8px 0 0;padding-left:20px;color:#2a211b">' + (x.points || []).map(function (p) { return '<li style="margin:4px 0">' + esc_(p) + '</li>'; }).join('') + '</ul></div>';
      }).join('')
      + '<p style="margin-top:18px"><a href="' + APPLI + (neuves[0].lien || '') + '" style="background:#f07a2a;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:bold">Voir dans Dev</a></p>'
      + '<p style="color:#9c948a;font-size:12px">Mail envoyé par l’appli Dev de l’équipe.</p></div>';
    mails.push({ uid: uid, email: email, sujet: sujet, texte: texte, html: html });
  });
  return { n: dernier.n, mails: mails, neuves: neuves };
}

function essai() {
  var moi = Session.getActiveUser().getEmail();
  var plan = aEnvoyer({ owner: 'a', membres: { b: { nom: 'Léa Martin' } }, demandes: { b: { email: moi } },
    jeux: { coc: { nom: 'Clash of Cab’s' } },
    taches: { x1: { titre: 'Dessiner Pascale en colère', jeu: 'coc', echeance: '2026-12-22', priorite: 'haute', pour: { b: true }, t: 1 },
              x2: { titre: 'Enregistrer la voix de Mathieu', jeu: 'coc', pour: { b: true }, t: 1 } } }, 10 * 60 * 1000, 0, ATTENTE);
  plan.mails.forEach(function (m) { MailApp.sendEmail({ to: moi, subject: '[Essai] ' + m.sujet, htmlBody: m.html, body: m.texte, name: 'Dev · nos jeux' }); });
  var liste = JSON.parse(UrlFetchApp.fetch(APPLI + 'nouveautes.json?t=' + Date.now()).getContentText());
  var maj = majAEnvoyer(liste, null, { owner: 'a', membres: { b: { nom: 'Léa Martin' } }, demandes: { b: { email: moi } } });
  if (maj) maj.mails.forEach(function (m) { MailApp.sendEmail({ to: moi, subject: '[Essai] ' + m.sujet, htmlBody: m.html, body: m.texte, name: 'Dev · nos jeux' }); });
  Logger.log('Exemples envoyés à ' + moi);
}

function jour_(s) { var p = String(s).split('-'); var mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']; return p.length === 3 ? Number(p[2]) + ' ' + mois[Number(p[1]) - 1] : s; }
function esc_(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* Ton adresse (le compte qui a installé le script) : tu reçois en copie cachée chaque mail envoyé aux collaborateurs. */
function moi_() { return Session.getEffectiveUser().getEmail(); }
function secret_() { var s = PropertiesService.getScriptProperties().getProperty('SECRET'); if (!s) throw new Error('Ajoute la propriété SECRET (le secret de la base) dans les paramètres du projet.'); return s; }
function lire_(path) {
  var r = UrlFetchApp.fetch(BASE + '/' + path + '.json?auth=' + encodeURIComponent(secret_()), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Lecture de ' + path + ' impossible (' + r.getResponseCode() + ') : ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
function ecrire_(path, value) {
  UrlFetchApp.fetch(BASE + '/' + path + '.json?auth=' + encodeURIComponent(secret_()), { method: 'put', contentType: 'application/json', payload: JSON.stringify(value) });
}
