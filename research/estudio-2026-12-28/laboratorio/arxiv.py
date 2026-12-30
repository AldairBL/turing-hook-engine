"""Secondary index. Respect the export endpoint rate and stop on denial."""
from pathlib import Path
from indice import queries
from xml.etree import ElementTree as ET
import json,requests,time,sys,re
def query(q):
    f=re.sub('"([^"]+)"',lambda m:'(ti:"'+m[1]+'" OR abs:"'+m[1]+'")',q)
    expr=f'({f}) AND submittedDate:[202301010000 TO 202612282359]'
    r=requests.get('https://export.arxiv.org/api/query',params={'search_query':expr,'start':0,'max_results':15,'sortBy':'relevance','sortOrder':'descending'},timeout=60)
    r.raise_for_status();j=ET.fromstring(r.content)
    items=[]
    for i,a in enumerate(j.findall('{*}entry'),1):
        value=lambda k:' '.join((a.findtext('{*}'+k) or '').split())
        arid=value('id').split('/abs/')[-1]
        if not re.match(r'^\d{4}\.\d{4,5}v\d+$',arid):raise ValueError('Unexpected record '+value("title"))
        items.append(dict(rank=i,id=arid,base=re.sub('v[0-9]+$','',arid),title=value('title'),published=value('published')[:10],
                          updated=value('updated')[:10],doi=value('doi'),journal=value('journal_ref')))
    return dict(query=q,url=r.url,found=int(j.findtext('{*}totalResults')),items=items)
if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
    for k,q in queries.items():
        file=out/(k+'.json')
        if file.exists():continue
        s=query(q);print(k,s['found'],len(s['items']),flush=True)
        file.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
        time.sleep(3.5)
