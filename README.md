# Dev · l’espace de travail de nos jeux

Une appli web (installable sur téléphone et ordinateur) qui rassemble tout ce qu’il faut pour travailler à plusieurs sur nos jeux : les fiches des jeux, les tâches confiées à chacun et ce qu’ils rendent, les objectifs des mises à jour, les joueurs en direct, les retours du Formulaire Clash of Cab’s, les idées et les bugs, et un chat.

Adresse : https://ambroisegh.github.io/dev/

## Qui peut faire quoi
- **L’administrateur** (le propriétaire de la base Firebase) peut tout : il écrit les fiches des jeux et les objectifs, crée les tâches et les confie, valide ou fait corriger les rendus, répond aux idées et aux bugs, accepte les nouveaux comptes et choisit ce que chacun voit.
- **Un collaborateur** voit tout (statistiques des joueurs, retours et photos du formulaire, idées et bugs, chat), rend le travail des tâches qu’on lui confie, propose des idées, signale des bugs et écrit dans le chat. Il ne modifie rien d’autre.
- **Un invité** voit la même chose sans les statistiques ni les retours du formulaire.
- Les accès se cochent un par un pour chaque personne, dans la page Équipe.
- Les demandes des joueurs sur leurs données (envoyées depuis le formulaire) ne sont visibles que par l’administrateur.

## Rejoindre l’équipe
1. Ouvrir l’adresse de l’appli et créer son compte (Google ou e-mail).
2. Attendre que l’administrateur valide le compte : la page s’ouvre toute seule.

## Mise en place (une seule fois, par l’administrateur)
1. Dans la console Firebase du projet `ifmkgames` : Authentication › Mode de connexion : activer « Adresse e-mail/Mot de passe » et « Google » ; Authentication › Paramètres › Domaines autorisés : ajouter `ambroisegh.github.io`.
2. Paramètres du projet › Général › Ajouter une application Web, puis recopier `apiKey` et `appId` dans `src/config.js` (ces valeurs sont publiques).
3. Realtime Database › Règles : coller le contenu de `regles-firebase.json` et publier. Ce fichier contient aussi les règles des statistiques du jeu et du formulaire : c’est le seul à coller.
4. Ouvrir l’appli dans le navigateur où la page des statistiques (stats.html) a déjà servi, créer son compte, puis « Je suis l’administrateur ». Le secret de la base sert une seule fois, il n’est jamais enregistré par l’appli.

## Mails aux collaborateurs
Quand l’administrateur confie des tâches, chaque personne reçoit un mail qui les résume, 5 minutes après le dernier ajout (chaque nouvelle tâche relance l’attente, pour n’envoyer qu’un mail). C’est le script `outils/mails-taches.gs`, à coller une fois dans Google Apps Script (script.google.com, gratuit) : le mail part du compte Gmail de l’administrateur. La marche à suivre est en tête du fichier.

Le même script annonce aussi chaque mise à jour de l’appli à toute l’équipe : il lit `nouveautes.json` (publié avec l’appli) et envoie un mail dès qu’une nouvelle entrée y apparaît.

## Où sont rangées les données
Tout est dans la base Firebase Realtime Database `ifmkgames`, sous `dev/` (les statistiques `s/` et le formulaire `fb/`, `tr/`, `trp/`, `trt/`, `ret/` restent à leur place). Les fichiers rendus sont rangés dans la base elle-même, découpés en morceaux, 20 Mo au plus par fichier. Le plan gratuit de Firebase offre 1 Go de stockage et 10 Go de téléchargement par mois : pour de gros fichiers (vidéos, sons longs), mieux vaut rendre un lien.

## Pour les développeurs
Aucune étape de construction : des modules JavaScript servis tels quels par GitHub Pages. Le SDK Firebase est copié dans `vendor/firebase`. Voir `CLAUDE.md` pour l’architecture et `tests/README.md` pour les tests sur les émulateurs Firebase.
