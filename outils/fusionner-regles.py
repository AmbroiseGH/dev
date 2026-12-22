"""Fusionne les règles Firebase du formulaire et des statistiques (fichier du dépôt clashofcabs, formulaire/regles-firebase.json)
avec celles de l'appli Dev, et écrit le fichier unique à coller dans la console Firebase.
Usage : python3 outils/fusionner-regles.py <regles du formulaire> [regles-firebase.json]
Relancer après chaque changement des règles du formulaire, puis node tests/rules.mjs."""
import json, sys
SRC = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/clash-of-cabs/formulaire/regles-firebase.json'
base = json.load(open(SRC))
R = base['rules']
ADMIN = "auth != null && root.child('dev/owner').val() === auth.uid"
MEMBER = "auth != null && (root.child('dev/owner').val() === auth.uid || root.child('dev/membres/' + auth.uid).exists())"
def PERM(p): return f"auth != null && (root.child('dev/owner').val() === auth.uid || root.child('dev/membres/' + auth.uid + '/perm/{p}').val() === true)"
NOW = "newData.isNumber() && newData.val() <= now"
# personnes qui voient les rendus d'une tâche : les administrateurs et celles à qui elle est confiée
DANS_TACHE_SEUL = "root.child('dev/owner').val() === auth.uid || root.child('dev/taches/' + $tid + '/pour/' + auth.uid).exists()"
DANS_TACHE = "auth != null && (" + DANS_TACHE_SEUL + ")"
# Réactions (une par personne : reac/<uid> = clé) : même liste que REACTIONS dans src/pages/common.js, partout pareille
REACTION = "newData.isString() && newData.val().matches(/^(up|down|coeur|rire|pleure|feu|bravo|ok|hmm|vu)$/)"
# Administrateurs : le propriétaire (dev/owner) et les membres de rôle « admin » qu'il a nommés.
# Seul le propriétaire nomme ou retire un administrateur ; un administrateur nommé gère les autres membres.
# (écrit « auth.uid === root… » pour ne pas être élargi par CO_ADMIN plus bas)
OWNER_ONLY = "auth != null && auth.uid === root.child('dev/owner').val()"
MEMBRES_WRITE = (OWNER_ONLY + " || (auth != null && root.child('dev/membres/' + auth.uid + '/role').val() === 'admin'"
  " && $uid !== root.child('dev/owner').val() && data.child('role').val() !== 'admin' && newData.child('role').val() !== 'admin')")
# lecture des statistiques et du formulaire pour les membres qui en ont la permission
R['s']['.read'] = PERM('stats')
for k in ['fb', 'tr', 'trp', 'trt']:
    R[k] = {'.read': PERM('retours'), **R[k]}
R['s'] = {'.read': R['s'].pop('.read'), **R['s']}
# demandes sur les données (ret) : seulement l'administrateur (noms et contacts)
if 'ret' in R:
    R['ret'] = {'.read': ADMIN, **R['ret']}
dev = {
  "owner": {".read": "auth != null"},
  # Repères lus par l'appli pour savoir quelles règles sont en ligne (rien n'y est écrit) : lecture acceptée = la nouveauté est prête.
  # Tant que les anciennes règles sont en place, la lecture est refusée et l'appli cache ce qui en dépend (S.regles, main.js).
  "regles": {"reactions": {".read": MEMBER}},
  "config": {".read": MEMBER, ".write": ADMIN},
  "activite": {".read": MEMBER, ".write": ADMIN},
  "demandes": {
    ".read": ADMIN,
    "$uid": {
      ".read": "auth != null && auth.uid === $uid",
      ".write": "auth != null && (root.child('dev/owner').val() === auth.uid || (auth.uid === $uid && newData.exists() && !data.child('refus').exists() && !newData.child('refus').exists()))",
      ".validate": "newData.hasChildren(['nom', 't'])",
      "nom": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 60"},
      "email": {".validate": "newData.isString() && newData.val().length <= 200"},
      "t": {".validate": NOW},
      "refus": {".validate": "newData.val() === true"},
      "$other": {".validate": False}
    }
  },
  "membres": {
    ".read": MEMBER,
    "$uid": {
      ".read": "auth != null && auth.uid === $uid",
      ".write": MEMBRES_WRITE,
      ".validate": "newData.hasChildren(['nom', 'role'])",
      "nom": {".write": "auth != null && auth.uid === $uid && data.exists()", ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 60"},
      "couleur": {".write": "auth != null && auth.uid === $uid && data.parent().exists()", ".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"},
      "role": {".validate": "newData.val() === 'admin' || newData.val() === 'collab' || newData.val() === 'invite'"},
      "perm": {"$p": {".validate": "($p === 'stats' || $p === 'retours' || $p === 'idees' || $p === 'chat') && newData.isBoolean()"}},
      "t": {".validate": NOW},
      "$other": {".validate": False}
    }
  },
  "presence": {
    ".read": MEMBER,
    "$uid": {".write": "auth != null && auth.uid === $uid && root.child('dev/membres/' + auth.uid).exists()", ".validate": NOW}
  },
  "lu": {
    "$uid": {
      ".read": "auth != null && auth.uid === $uid",
      ".write": "auth != null && auth.uid === $uid && root.child('dev/membres/' + auth.uid).exists()",
      "$k": {".validate": NOW}
    }
  },
  # fiches des jeux : seul le créateur les écrit (liens de la version promo et de la Beta) ;
  # chaque membre peut y ajouter le lien de sa propre version (perso/<uid>), le créateur peut l'enlever
  "jeux": {".read": MEMBER, ".write": OWNER_ONLY, "$gid": {"perso": {"$uid": {
    ".write": "auth != null && ((auth.uid === $uid && root.child('dev/membres/' + auth.uid).exists() && root.child('dev/jeux/' + $gid + '/nom').exists()) || (!newData.exists() && auth.uid === root.child('dev/owner').val()))",
    ".validate": "newData.hasChildren(['nom', 'url', 't'])",
    "nom": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 60"},
    "url": {".validate": "newData.isString() && newData.val().length <= 300 && newData.val().matches(/^https:\\/\\/[^ ]+$/)"},
    "desc": {".validate": "newData.isString() && newData.val().length <= 160"},
    "t": {".validate": NOW},
    "$other": {".validate": False}
  }}}},
  "majs": {".read": MEMBER, ".write": ADMIN},
  "taches": {
    ".read": MEMBER,
    ".write": ADMIN,
    "$tid": {
      "suivi": {
        "$uid": {
          ".write": "auth != null && auth.uid === $uid && root.child('dev/taches/' + $tid + '/pour/' + $uid).exists()",
          ".validate": "newData.hasChildren(['etat', 't']) && (newData.child('etat').val() === 'en_cours' || newData.child('etat').val() === 'rendu' || (root.child('dev/owner').val() === auth.uid && (newData.child('etat').val() === 'valide' || newData.child('etat').val() === 'a_revoir')))",
          "etat": {".validate": "newData.isString()"},
          "t": {".validate": NOW},
          "$other": {".validate": False}
        }
      }
    }
  },
  "rendus": {
    ".read": ADMIN,
    "$tid": {
      ".read": "auth != null && (root.child('dev/owner').val() === auth.uid || root.child('dev/taches/' + $tid + '/pour/' + auth.uid).exists())",
      ".write": ADMIN,
      "$rid": {
        ".write": "auth != null && root.child('dev/taches/' + $tid + '/pour/' + auth.uid).exists() && ((!data.exists() && newData.child('par').val() === auth.uid && newData.child('type').val() === 'envoi') || (!newData.exists() && data.child('par').val() === auth.uid) || (data.exists() && newData.exists() && data.child('par').val() === auth.uid && newData.child('par').val() === auth.uid && data.child('type').val() === 'envoi' && newData.child('type').val() === 'envoi' && newData.child('t').val() === data.child('t').val() && newData.child('idee').val() === data.child('idee').val()))",
        ".validate": "newData.hasChildren(['par', 'type', 't'])",
        "par": {".validate": "newData.isString() && newData.val().length <= 128"},
        "type": {".validate": "newData.val() === 'envoi' || newData.val() === 'avis'"},
        "t": {".validate": NOW},
        "texte": {".validate": "newData.isString() && newData.val().length <= 8000"},
        "lien": {".validate": "newData.isString() && newData.val().length <= 600 && newData.val().matches(/^https?:\\/\\//)"},
        "pour": {".validate": "newData.isString() && newData.val().length <= 128"},
        "ok": {".validate": "newData.isBoolean()"},
        "modif": {".validate": NOW},
        "duree": {".validate": "newData.isNumber() && newData.val() > 0 && newData.val() <= 1440"},
        "idee": {".validate": "newData.isString() && newData.val().length <= 40 && root.child('dev/idees/' + newData.val() + '/par').val() === newData.parent().child('par').val()"},
        "pj": {"$fid": {
          ".validate": "newData.hasChildren(['nom', 'type', 'taille'])",
          "nom": {".validate": "newData.isString() && newData.val().length <= 200"},
          "type": {".validate": "newData.isString() && newData.val().length <= 100"},
          "taille": {".validate": "newData.isNumber()"},
          "$other": {".validate": False}
        }},
        "$other": {".validate": False}
      }
    }
  },
  # Commentaires sous les rendus (envoi) : lus et écrits par les administrateurs et les personnes à qui la tâche est confiée.
  # Chacun supprime les siens, un administrateur n'importe lequel ; quand un rendu est supprimé, ses commentaires peuvent l'être aussi.
  "comsRendus": {
    ".read": ADMIN,
    "$tid": {
      ".read": DANS_TACHE,
      ".write": ADMIN + " && !newData.exists()",
      "$rid": {
        ".write": "auth != null && !newData.exists() && (root.child('dev/owner').val() === auth.uid || (root.child('dev/taches/' + $tid + '/pour/' + auth.uid).exists() && !root.child('dev/rendus/' + $tid + '/' + $rid).exists()))",
        "$cid": {
          ".write": "auth != null && ((root.child('dev/owner').val() === auth.uid && !newData.exists()) || ((" + DANS_TACHE_SEUL + ") && ((!data.exists() && newData.child('par').val() === auth.uid && !newData.child('reac').exists() && root.child('dev/rendus/' + $tid + '/' + $rid + '/type').val() === 'envoi') || (!newData.exists() && data.child('par').val() === auth.uid))))",
          ".validate": "newData.hasChildren(['par', 'texte', 't'])",
          "par": {".validate": "newData.isString() && newData.val().length <= 128"},
          "texte": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 2000"},
          "t": {".validate": NOW},
          "reac": {"$uid": {".write": "auth != null && auth.uid === $uid && (" + DANS_TACHE_SEUL + ")", ".validate": REACTION}},
          "$other": {".validate": False}
        }
      }
    }
  },
  # Réactions sur les rendus (envoi), à part des rendus : mêmes personnes que les commentaires, chacun la sienne.
  # Effacées avec leur rendu ou leur tâche, comme les commentaires.
  "reacRendus": {
    ".read": ADMIN,
    "$tid": {
      ".read": DANS_TACHE,
      ".write": ADMIN + " && !newData.exists()",
      "$rid": {
        ".write": "auth != null && !newData.exists() && (root.child('dev/owner').val() === auth.uid || (root.child('dev/taches/' + $tid + '/pour/' + auth.uid).exists() && !root.child('dev/rendus/' + $tid + '/' + $rid).exists()))",
        "$uid": {
          ".write": "auth != null && auth.uid === $uid && (" + DANS_TACHE_SEUL + ") && (!newData.exists() || root.child('dev/rendus/' + $tid + '/' + $rid + '/type').val() === 'envoi')",
          ".validate": REACTION
        }
      }
    }
  },
  "pj": {
    "$fid": {
      ".read": MEMBER,
      ".write": "auth != null && (root.child('dev/owner').val() === auth.uid || (root.child('dev/membres/' + auth.uid).exists() && ((!data.exists() && newData.child('m/par').val() === auth.uid) || (data.child('m/par').val() === auth.uid && (!newData.exists() || newData.child('m/par').val() === auth.uid)))))",
      "m": {
        ".validate": "newData.hasChildren(['nom', 'type', 'taille', 'n', 'par', 't'])",
        "nom": {".validate": "newData.isString() && newData.val().length <= 200"},
        "type": {".validate": "newData.isString() && newData.val().length <= 100"},
        "taille": {".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 20971520"},
        "n": {".validate": "newData.isNumber() && newData.val() >= 1 && newData.val() <= 60"},
        "par": {".validate": "newData.isString() && newData.val().length <= 128"},
        "t": {".validate": NOW},
        "mini": {".validate": "newData.isString() && newData.val().beginsWith('data:image/') && newData.val().length <= 200000"},
        "ok": {".validate": "newData.val() === true"},
        "$other": {".validate": False}
      },
      "c": {"$i": {".validate": "newData.isString() && newData.val().length <= 600000"}},
      "$other": {".validate": False}
    }
  },
  "idees": {
    ".read": PERM('idees'),
    "$iid": {
      ".write": "auth != null && (root.child('dev/owner').val() === auth.uid || (root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true && ((!data.exists() && newData.child('par').val() === auth.uid && newData.child('statut').val() === 'nouveau' && !newData.child('rep').exists() && !newData.child('votes').exists() && !newData.child('flous').exists() && !newData.child('coms').exists()) || (!newData.exists() && data.child('par').val() === auth.uid && data.child('statut').val() === 'nouveau'))))",
      ".validate": "newData.hasChildren(['type', 'titre', 'par', 't', 'statut'])",
      "type": {".validate": "newData.val() === 'idee' || newData.val() === 'bug'"},
      "titre": {".write": "auth != null && data.parent().child('par').val() === auth.uid && data.parent().child('statut').val() === 'nouveau' && root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true", ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 160"},
      "texte": {".write": "auth != null && data.parent().child('par').val() === auth.uid && data.parent().child('statut').val() === 'nouveau' && root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true", ".validate": "newData.isString() && newData.val().length <= 6000"},
      "jeu": {".validate": "newData.isString() && newData.val().length <= 40"},
      "version": {".validate": "newData.isString() && newData.val().length <= 60"},
      "appareil": {".validate": "newData.isString() && newData.val().length <= 200"},
      "par": {".validate": "newData.isString() && newData.val().length <= 128"},
      "t": {".validate": NOW},
      "statut": {".validate": "newData.val() === 'nouveau' || newData.val() === 'retenu' || newData.val() === 'en_cours' || newData.val() === 'fait' || newData.val() === 'refuse'"},
      "rep": {".validate": "newData.isString() && newData.val().length <= 4000"},
      "tache": {".validate": "newData.isString() && newData.val().length <= 40 && root.child('dev/taches/' + newData.val()).exists()"},
      "coms": {"$cid": {
        ".write": "auth != null && root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true && ((!data.exists() && newData.child('par').val() === auth.uid && !newData.child('reac').exists()) || (!newData.exists() && data.child('par').val() === auth.uid))",
        ".validate": "newData.hasChildren(['par', 'texte', 't'])",
        "par": {".validate": "newData.isString() && newData.val().length <= 128"},
        "texte": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 2000"},
        "t": {".validate": NOW},
        "reac": {"$uid": {".write": PERM('idees') + " && auth.uid === $uid", ".validate": REACTION}},
        "$other": {".validate": False}
      }},
      "pj": {"$fid": {
        ".validate": "newData.hasChildren(['nom', 'type', 'taille'])",
        "nom": {".validate": "newData.isString() && newData.val().length <= 200"},
        "type": {".validate": "newData.isString() && newData.val().length <= 100"},
        "taille": {".validate": "newData.isNumber()"},
        "$other": {".validate": False}
      }},
      "votes": {"$uid": {".write": "auth != null && auth.uid === $uid && root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true", ".validate": "newData.val() === true"}},
      "flous": {".write": "auth != null && !newData.exists() && data.parent().child('par').val() === auth.uid", "$uid": {".write": "auth != null && auth.uid === $uid && root.child('dev/membres/' + auth.uid + '/perm/idees').val() === true", ".validate": "newData.val() === true"}},
      "$other": {".validate": False}
    }
  },
  "chat": {
    ".read": PERM('chat'),
    "$mid": {
      ".write": "auth != null && (root.child('dev/owner').val() === auth.uid || (root.child('dev/membres/' + auth.uid + '/perm/chat').val() === true && ((!data.exists() && newData.child('par').val() === auth.uid && !newData.child('reac').exists()) || (!newData.exists() && data.child('par').val() === auth.uid))))",
      ".validate": "newData.hasChildren(['par', 'texte', 't'])",
      "par": {".validate": "newData.isString() && newData.val().length <= 128"},
      "texte": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 2000"},
      "reac": {"$uid": {
        ".write": "auth != null && auth.uid === $uid && (root.child('dev/owner').val() === auth.uid || root.child('dev/membres/' + auth.uid + '/perm/chat').val() === true)",
        ".validate": REACTION
      }},
      "t": {".validate": NOW},
      "$other": {".validate": False}
    }
  },
  # Votes d'équipe : tout membre lance un vote (choix) ou un sondage ouvert, vote une fois et écrit une réponse tant que c'est ouvert ;
  # l'auteur (ou l'administrateur) le clôt, le rouvre ou le supprime.
  "votes": {
    ".read": MEMBER,
    "$vid": {
      ".write": f"{ADMIN} || (root.child('dev/membres/' + auth.uid).exists() && ((!data.exists() && newData.child('par').val() === auth.uid && !newData.child('voix').exists() && !newData.child('reponses').exists() && !newData.child('clos').exists()) || (!newData.exists() && data.child('par').val() === auth.uid)))",
      ".validate": "newData.hasChildren(['par', 'titre', 'type', 't']) && (newData.child('type').val() === 'ouvert' || newData.child('options').hasChildren(['o1', 'o2']))",
      "par": {".validate": "newData.isString() && newData.val().length <= 128"},
      "titre": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 160"},
      "texte": {".validate": "newData.isString() && newData.val().length <= 3000"},
      "type": {".validate": "newData.isString() && newData.val().matches(/^(choix|ouvert)$/)"},
      "idee": {".validate": "newData.isString() && newData.val().length <= 40"},
      "options": {"$o": {".validate": "$o.matches(/^o[1-6]$/) && newData.isString() && newData.val().length >= 1 && newData.val().length <= 80"}},
      "t": {".validate": NOW},
      "clos": {
        ".write": "auth != null && data.parent().child('par').val() === auth.uid && root.child('dev/membres/' + auth.uid).exists()",
        ".validate": NOW
      },
      "voix": {"$uid": {
        ".write": f"auth != null && auth.uid === $uid && ({MEMBER}) && !root.child('dev/votes/' + $vid + '/clos').exists()",
        ".validate": "newData.isString() && root.child('dev/votes/' + $vid + '/options/' + newData.val()).exists()"
      }},
      "reponses": {"$uid": {
        ".write": f"auth != null && auth.uid === $uid && ({MEMBER}) && !root.child('dev/votes/' + $vid + '/clos').exists()",
        ".validate": "newData.hasChildren(['texte', 't'])",
        "texte": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 1000"},
        "t": {".validate": NOW},
        "$other": {".validate": False}
      }},
      "$other": {".validate": False}
    }
  }
}
R['dev'] = dev
# partout où le propriétaire était seul administrateur, les administrateurs nommés le sont aussi
OLD = "root.child('dev/owner').val() === auth.uid"
CO_ADMIN = "(root.child('dev/owner').val() === auth.uid || root.child('dev/membres/' + auth.uid + '/role').val() === 'admin')"
txt = json.dumps(base, ensure_ascii=False, indent=2).replace(OLD, CO_ADMIN)
out = sys.argv[2] if len(sys.argv) > 2 else 'regles-firebase.json'
open(out, 'w').write(txt)
print('ok', len(open(out).read()))
