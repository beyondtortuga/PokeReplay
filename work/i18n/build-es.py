#!/usr/bin/env python3
"""Genera public/data/episodes.es.json a partir de las listas de WikiDex (wikidex_rows.json, que sale de parse.py).
Títulos de episodio = título oficial de ESPAÑA (WikiDex, campo «España»), emparejado por el título en inglés (EE.UU.)."""
import json,re,sys,unicodedata,os
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','data')+'/'
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rows=json.load(open('wikidex_rows.json'))
data=json.load(open(ROOT+'episodes.json'))
def n(s):
    s=unicodedata.normalize('NFKD',s).lower(); s=re.sub(r'[\u0300-\u036f]','',s).replace('&','and')
    return re.sub(r'[^a-z0-9]+','',s)
idx={n(r['EE.UU.']):r for r in rows if 'EE.UU.' in r and 'España' in r}
# Diferencias de ortografía entre el título de YouTube y el de WikiDex (comprobadas a mano, ver HISTORIAL)
ALIAS={'Mystery at the Lighthouse':'Mistery at the Lighthouse','Haunter vs. Kadabra':'Haunter versus Kadabra','The Tent Situation':'A Tent Situation',
 'A Rivalry Revival':'The Rivalry Revival','Chikorita Rescue!':'The Chikorita Rescue','Sick Days':'Sick Daze','The Rage of Innocence':'Rage of Innocence',
 'Fangs for Nothing':"Fangs for Nothin'",'Why? Wynaut':'Why? Why Not!','Play with Fire!':'Playing with Fire!','Choose It Or Lose It!':'Choose It or Loose It!',
 'The Hurdle For Squirtle':'A Hurdle for Squirtle','Thief That Keeps on Thieving!':'The Thief That Keeps on Thieving!'}
titles={}; fb=[]
for e in data['episodes']:
    r=idx.get(n(e['t'])) or idx.get(n(ALIAS.get(e['t'],'')))
    if not r or not r['España'].strip(): fb.append(e['t']); continue
    titles[e['v']]=r['España'].strip()
SEASONS={1:'¡Hazte con todos!',2:'Las Islas Naranja',3:'The Johto Journeys',4:'Johto League Champions',5:'Master Quest',6:'Advanced',7:'Advanced Challenge',8:'Advanced Battle',9:'Battle Frontier',10:'Diamante y Perla',11:'DP: Battle Dimension'}
REG={'kanto':('Kanto','Liga Índigo'),'johto':('Johto','Oro y Plata'),'hoenn':('Hoenn','Rubí y Zafiro'),'sinnoh':('Sinnoh','Diamante y Perla'),'unova':('Teselia','Negro y Blanco'),
 'kalos':('Kalos','XY'),'alola':('Alola','Sol y Luna'),'galar':('Galar','Viajes Pokémon'),'paldea':('Paldea','Horizontes Pokémon')}
assert set(REG)=={r['id'] for r in data['regions']} and set(SEASONS)=={s['n'] for s in data['seasons']}
out={'_': 'Generado por work/i18n/build-es.py. Títulos: WikiDex (España). Clave = ID de vídeo de YouTube.','seasons':{str(k):v for k,v in SEASONS.items()},
     'regions':{k:{'region':a,'saga':b} for k,(a,b) in REG.items()},'titles':titles}
json.dump(out,open(ROOT+'episodes.es.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(titles),'títulos;','sin título ES:',fb)
