# Dev : guide pour Claude

Appli web de l’équipe qui crée nos jeux (Clash of Cab’s, Beast Brawl!) : tâches confiées aux collaborateurs et leurs rendus, objectifs des mises à jour, statistiques des joueurs, retours du Formulaire Clash of Cab’s, idées et bugs, chat. Interface en français ; le propriétaire n’est pas développeur : expliquer simplement.

## Architecture
- **Aucune étape de construction.** Modules ES natifs (`index.html` → `src/main.js`), servis tels quels par GitHub Pages (dépôt AmbroiseGH/dev, branche `main`, racine) à https://ambroisegh.github.io/dev/. Pas de framework ni de bundler.
- Firebase JS SDK 13.5.1 copié dans `vendor/firebase/` (app, auth, database ; seul l’import de `firebase-app.js` a été rendu relatif). www.gstatic.com n’est pas joignable depuis le cloud de Claude : ne pas le charger de là-bas.
- `src/config.js` : configuration Firebase publique de l’application Web « dev » du projet ifmkgames (clé publique par nature : ce sont les règles qui protègent les données), `?emu` sur localhost branche les émulateurs. `READY` faux si `apiKey` est vide : l’écran de connexion le dit. Connexions e-mail et Google activées, ambroisegh.github.io autorisé (vérifié le 2026-12-16).
- `src/fb.js` : connexion (Google en fenêtre, e-mail), accès à la base (`val`, `put`, `patch`, `del`, `watch(path, cb, ...contraintes)` qui renvoie la fonction d’arrêt), présence, `frError` (messages en français), `putWithSecret` (REST avec le secret de la base, seulement pour désigner l’administrateur).
- `src/state.js` : état partagé `S` (membres, jeux, tâches, mises à jour, demandes, présence, chat, idées…), `onState`/`emit`, permissions `can(p)`, `PERMS`, `PRESETS` (collab, invite), `ETATS` des tâches.
- `src/ui.js` : `h('tag.classe#id', attrs, ...enfants)` (le texte est toujours inséré comme texte ; `html` est réservé à du HTML déjà échappé : icônes, `md()`, `linkify()`), `fill(el, ...)` à la place de `replaceChildren` (ignore `null`/`false` ; `replaceChildren` écrirait « null »), `modal`, `confirmBox`, `toast`, champs, dates. Les variables CSS passées dans `style` (`'--c'`) sont posées avec `setProperty`.
- `src/files.js` : fichiers rangés dans la base (`dev/pj/<id>/m` fiche + `c/<n>` morceaux base64 de 512 K caractères, 20 Mo au plus) ; les rendus restent tels quels, seules les captures des idées et bugs sont allégées en JPEG ; types sûrs seulement ouverts dans l’appli (le reste est téléchargé).
- `src/main.js` : écrans hors appli (connexion, première ouverture, attente de validation), coquille (menu, barre du bas sur téléphone, badges), routeur `#/page/args`, service worker (`sw.js`, réseau d’abord ; augmenter `VERSION` après un changement d’icône ou de manifeste).
- `src/pages/*.js` : une page par fichier, `render(view, args)` renvoie la fonction de nettoyage.
- `styles/app.css` : un seul fichier, thème clair et sombre, téléphone sous 860 px.
- `icons/` : logo provisoire (points noirs sur fond orange) en attendant l’image de profil du propriétaire.

## Données (base Realtime Database « ifmkgames »)
- `dev/owner` : uid de l’administrateur, écrit une seule fois avec le secret de la base (les règles n’autorisent personne d’autre). Le secret vient de localStorage `coc-dash-key` (gardé par stats.html, même origine) ou est collé une fois ; il n’est jamais enregistré ni mis dans le code.
- `dev/demandes/<uid>` (inscription, `refus`), `dev/membres/<uid>` (`nom`, `role` admin|collab|invite, `perm` stats|retours|idees|chat, `couleur`), `dev/presence`, `dev/lu/<uid>`, `dev/config`, `dev/jeux`, `dev/majs` (objectifs), `dev/taches` (+ `suivi/<uid>`), `dev/rendus/<tâche>/<id>` (`envoi` ou `avis`), `dev/pj`, `dev/idees`, `dev/chat`.
- Lus mais écrits par d’autres : `s/` (statistiques du jeu), `fb/` `tr/` `trp/` `trt/` `ret/` (formulaire, modèle dans le dépôt clashofcabs). **Promesse du formulaire :** un avis anonyme n’a ni nom ni heure ; n’afficher que son jour (UTC) et ne jamais le rapprocher du trombinoscope. `tr.gone` = photos effacées une fois le personnage dessiné ; `tr.lg` = version des autorisations acceptée. `ret/` (demandes sur ses données, noms et contacts) : administrateur seulement.

## Points d’activité
`src/activite.js` (fonction pure `calculer`, barème `BAREME`, testée par `node tests/activite.mjs`) : points tirés de l’historique déjà gardé (rendus `envoi`, validations `avis ok`, idées, idées retenues, pouces et « ? » sur les idées des autres, messages du chat plafonnés à 20 par jour), donc rétroactifs. L’administrateur n’en a pas. Seule l’appli de l’administrateur peut tout lire (`dev/rendus` entier, tout `dev/chat`) : `suiviActivite()` dans main.js recalcule à chaque changement (et chaque heure pour « 7 derniers jours ») et range le résultat dans `dev/activite/<uid>` {`pts`, `sem`, `n`} (+ `_t`), lu par tous les membres. La carte « Activité de l’équipe » est la première de l’accueil (classement, part du total en %, détail et barème en fenêtre).

## Mails des tâches
`outils/mails-taches.gs` (Google Apps Script du propriétaire, déclencheur chaque minute, secret de la base dans les propriétés du script) : 5 minutes après la dernière tâche ajoutée ou modifiée, un mail par collaborateur résume ses nouvelles tâches (adresse = `dev/demandes/<uid>/email`, le propriétaire du script en copie cachée), puis `dev/taches/<id>/notif/<uid>` = true. Logique pure `aEnvoyer` testée par `node tests/mails.mjs`. Le recopier dans Apps Script après chaque changement.

## Nouveautés (mail de mise à jour)
**À chaque mise à jour visible de l’appli, ajouter une entrée en tête de `nouveautes.json`**, sauf si le propriétaire demande qu’elle passe inaperçue (cas des points d’activité, 2026-12-17 : aucune entrée) (`n` = numéro suivant, `date`, `titre`, `points` en phrases simples, `lien` facultatif comme `#/idees`). Une fois en ligne, le même script envoie dans les minutes qui suivent un mail « Nouveauté » à tous les membres sauf l’administrateur, qui en reçoit un exemplaire « [Copie] » avec la liste des destinataires (propriété `MAJ_VU` = dernier numéro annoncé ; à la première installation, seule la dernière entrée part ; logique pure `majAEnvoyer`). Dans l’appli, chaque membre (pas l’administrateur) voit aussi une fois la fenêtre « Quoi de neuf » (localStorage `dev-nouveautes-vu`, `?nouveautes` la force ; jamais sous Playwright).

## Règles de sécurité
- `regles-firebase.json` est le fichier unique collé dans la console : il est **généré** par `outils/fusionner-regles.py` à partir des règles du formulaire et des statistiques (dépôt clashofcabs, `formulaire/regles-firebase.json`). Ne pas le modifier à la main : changer le script, régénérer, puis `node tests/rules.mjs`.
- Seul l’administrateur écrit le contenu ; un collaborateur écrit seulement son état sur les tâches qu’on lui confie (`en_cours`, `rendu`), ses rendus, ses fichiers, ses idées (tant qu’elles sont « nouvelles »), ses votes et ses « ? » (`flous/<uid>` : pas tout compris ; l’auteur les remet à zéro en précisant son texte), ses messages, sa présence, son nom et sa couleur.

## Tests
Voir `tests/README.md` : émulateurs Firebase, `node tests/rules.mjs` (règles, doit finir par OK) et `node tests/e2e.cjs` (parcours complet administrateur + collaboratrice sur téléphone, captures). Les relancer après tout changement de logique ou de règles, et regarder les captures après un changement visuel.
