"""Remplit l'émulateur avec de fausses statistiques et de faux retours du formulaire (tests seulement).
Usage : python3 tests/fake.py [http://127.0.0.1:9000] [ns]"""
import base64, io, json, random, sys, time, urllib.request
from PIL import Image, ImageDraw, ImageFont

DB = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:9000'
NS = sys.argv[2] if len(sys.argv) > 2 else 'ifmkgames-default-rtdb'
random.seed(7)

def put(path, value):
    req = urllib.request.Request(f'{DB}/{path}.json?ns={NS}', data=json.dumps(value).encode(), method='PUT', headers={'Authorization': 'Bearer owner'})
    urllib.request.urlopen(req).read()

def b36(n):
    s = ''
    while n: n, r = divmod(n, 36); s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s or '0'

now = int(time.time() * 1000)
S = {}
players = [''.join(random.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(10)) for _ in range(14)]
for i in range(46):
    p = random.choice(players)
    t0 = now - random.randint(0, 7 * 86400000) if i > 3 else now - random.randint(60000, 600000)
    a = random.choice([20, 90, 300, 700, 1500, 2600, 4000])
    t1 = t0 + a * 1000 if i > 3 else now - random.randint(5000, 40000)
    ph = random.choice(['intro', 'demarches', 'rempl', 'rempl', 'rempl', 'assist', 'titulaire'])
    mob = random.random() < .7
    s = {'p': p, 't0': t0, 't1': t1, 'a': a, 'n': random.choice([1, 2, 3, 5]), 'ph': ph, 'scr': random.choice(['town', 'cabinet', 'town', 'ordre', 'chargement']),
         'mo': random.randint(0, 14), 'mr': random.randint(0, 12) if ph != 'intro' else 0, 'dem': random.randint(0, 5), 'decl': random.randint(0, 2),
         'd': 'téléphone' if mob else 'ordinateur', 'os': random.choice(['iOS', 'Android']) if mob else random.choice(['Windows', 'macOS']),
         'br': random.choice(['Safari', 'Chrome', 'Messenger']), 'inst': random.random() < .3, 'g': random.choice(['f', 'm']),
         'co': random.randint(0, 30), 'cn': 35, 'qo': random.randint(0, 20), 'qn': 25, 'no': random.randint(0, 15), 'nn': 20, 'kx': random.randint(0, 22), 'pat': random.randint(0, 60)}
    if random.random() < .05: s['fin'] = True
    S[b36(t0) + ''.join(random.choice('abcdefghijklmnopqrstuvwxyz') for _ in range(5))] = s
put('s', S)

def photo(name, hue, size, q):
    im = Image.new('RGB', size, hue)
    d = ImageDraw.Draw(im)
    w, h = size
    d.ellipse([w * .25, h * .18, w * .75, h * .62], fill=(255, 224, 196))
    d.rectangle([w * .18, h * .66, w * .82, h], fill=tuple(max(0, c - 60) for c in hue))
    try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', int(h * .09))
    except Exception: f = None
    d.text((w * .5, h * .4), ''.join(x[0] for x in name.split()[:2]), fill=(80, 50, 30), anchor='mm', font=f)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()

day = now - now % 86400000
FB = {
  'a1b2c3d4e5f6g7h8i9': {'v': 1, 'anon': True, 't': day, 'played': 'oui', 'note': 9, 'avis': 'J’ai adoré les cotations NGAP et les patients, très drôle !', 'idees': 'Un mode en ligne pour jouer avec la promo, et des duels de révision.', 'bugs': 'Sur iPhone, le coffre a fait planter le jeu une fois.', 'dev': 'iPhone · iOS 18 · Safari · écran 390×844'},
  'b2c3d4e5f6g7h8i9j0': {'v': 1, 'anon': False, 'name': 'Léa Martin', 't': now - 3600000, 'played': 'oui', 'note': 8, 'avis': 'Les musiques sont super. La carte de La Réunion est magnifique.', 'idees': 'Pouvoir décorer son cabinet.', 'tr': 'k9m8n7b6v5c4x3z2l1'},
  'c3d4e5f6g7h8i9j0k1': {'v': 1, 'anon': False, 'name': 'Hugo Bernard', 't': now - 7200000, 'played': 'essaye', 'avis': 'Je n’ai pas encore eu le temps de finir les démarches.'},
  'd4e5f6g7h8i9j0k1l2': {'v': 1, 'anon': True, 't': day - 86400000, 'played': 'oui', 'note': 6, 'bugs': 'Le son des voix ne marchait pas au début, puis c’est revenu.', 'dev': 'Android · Chrome · écran 412×915'},
  'e5f6g7h8i9j0k1l2m3': {'v': 1, 'anon': True, 't': day - 2 * 86400000, 'played': 'non', 'idees': 'Une version pour ordinateur avec plus de raccourcis clavier.'},
  'f6g7h8i9j0k1l2m3n4': {'v': 1, 'anon': False, 'name': 'Inès Robert', 't': now - 26 * 3600000, 'played': 'oui', 'note': 10, 'avis': 'Meilleur jeu de la promo, et en plus on révise !'}
}
put('fb', FB)
TR = {'k9m8n7b6v5c4x3z2l1': ('Léa Martin', 'Léa Kinésithéra-pie', 'Rôle : la rivale de Mathieu à La Réunion. Personnalité : très organisée.', 3, (240, 122, 42)),
      'p0o9i8u7y6t5r4e3w2': ('Tom Petit', 'Tom-bé du lit', 'Un patient qui arrive toujours en retard.', 2, (47, 111, 214)),
      'q1w2e3r4t5y6u7i8o9': ('Sarah Lefèvre', '', 'Je veux être la pharmacienne de Mérignac.', 1, (26, 143, 74)),
      'z9x8c7v6b5n4m3l2k1': ('Nina Garcia', 'Nina-tation', 'La maître-nageuse de la piscine de Maransin.', 2, None)}
for tid, (name, pun, req, n, hue) in TR.items():
    for i in range(n if hue else 0):
        put(f'trt/{tid}/{i}', photo(name, tuple(min(255, c + 25 * i) for c in hue), (360, 480), 78))
        put(f'trp/{tid}/{i}', photo(name, tuple(min(255, c + 25 * i) for c in hue), (1080, 1440), 86))
    d = {'v': 1, 'name': name, 'n': n, 'ok': True, 'lg': '2026-12-15', 'req': req}
    if pun: d['pun'] = pun
    if not hue: d['gone'] = True  # personnage dessiné : photos effacées, la fiche reste
    put(f'tr/{tid}', d)
RET = {'r1t2y3u4i5o6p7a8s9': {'v': 1, 'name': 'Tom Petit', 'what': 'perso', 'msg': 'J’ai changé d’avis, désolé !', 'contact': 'tom.petit@exemple.fr', 'tr': 'p0o9i8u7y6t5r4e3w2', 't': now - 5 * 86400000},
       'd1f2g3h4j5k6l7m8n9': {'v': 1, 'name': 'Hugo Bernard', 'what': 'avis', 'fb': 'c3d4e5f6g7h8i9j0k1', 't': now - 40 * 86400000, 'done': True}}
put('ret', RET)
print('fausses données : %d sessions, %d avis, %d fiches photo' % (len(S), len(FB), len(TR)) + ', %d demandes' % len(RET))
