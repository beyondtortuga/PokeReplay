import glob,json,re
from bs4 import BeautifulSoup
rows=[]
for f in sorted(glob.glob('t_*.html')):
    s=BeautifulSoup(open(f).read(),'lxml')
    for tr in s.select('table.tfx tr'):
        td=tr.find('td')
        if not td: continue
        ths=[t.get_text(strip=True) for t in tr.find_all('th')]
        d={}
        for li in td.find_all('li'):
            b=li.find('b')
            if not b: continue
            k=b.get_text().strip().rstrip(':'); b.extract()
            d[k]=li.get_text().strip().lstrip(':').strip()
        rows.append({'page':f,'nums':ths[1:5],**d})
json.dump(rows,open('wikidex_rows.json','w'),ensure_ascii=False,indent=0)
print(len(rows)); print(rows[0]); print(rows[-1])
from collections import Counter
print(Counter(r['page'] for r in rows))
print(Counter(tuple(sorted(k for k in r if k not in('page','nums'))) for r in rows).most_common(8))
