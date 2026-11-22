#!/usr/bin/env python3
"""Alternativa local al Worker: añade episodios nuevos a public/data/episodes.json con yt-dlp.

Uso (desde web-v3/):
  python3 -m venv ../.venv && ../.venv/bin/pip install yt-dlp
  ../.venv/bin/python work/actualizar-episodios.py "https://www.youtube.com/playlist?list=PLxxxx" 12
  git commit -am "Episodios nuevos T12" && git push   # Cloudflare Pages vuelve a desplegar solo

Solo añade vídeos públicos que no estén ya en el JSON; numera a continuación del último episodio de la temporada.
"""
import json, subprocess, sys, pathlib

if len(sys.argv) != 3:
    sys.exit(__doc__)
url, season = sys.argv[1], int(sys.argv[2])
path = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'data' / 'episodes.json'
data = json.loads(path.read_text(encoding='utf-8'))
known = {e['v'] for e in data['episodes']}
out = subprocess.run(['yt-dlp', '--flat-playlist', '-J', url], capture_output=True, text=True, check=True).stdout
entries = json.loads(out).get('entries') or []
last = max([e['e'] for e in data['episodes'] if e['s'] == season] or [0])
added = 0
for it in entries:
    vid = it.get('id')
    if not vid or vid in known or it.get('availability') in ('private', 'needs_auth'):
        continue
    dur = it.get('duration') or 0
    last += 1
    data['episodes'].append({'s': season, 'e': last, 't': (it.get('title') or '').strip(), 'v': vid,
                             'd': f"{int(dur // 60)}:{int(dur % 60):02d}" if dur else ''})
    known.add(vid); added += 1
if not any(s['n'] == season for s in data['seasons']):
    data['seasons'].append({'n': season, 'name': f'Temporada {season}'})
data['episodes'].sort(key=lambda e: (e['s'], e['e']))
path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'Añadidos {added} episodios a la temporada {season}. Total: {len(data["episodes"])}')
