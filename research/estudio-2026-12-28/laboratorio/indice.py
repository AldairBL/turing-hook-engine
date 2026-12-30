"""Re-run the bounded bibliographic search. Public metadata only. No private text."""
from pathlib import Path
import json,requests,time,sys
queries={
'A':'"LLM agents" AND ("runtime enforcement" OR "temporal constraints" OR "finite-state")',
'B':'"coding agents" AND ("repetitive" OR "early stopping" OR "loops" OR "stopping")',
'C':'"coding agents" AND ("context files" OR "instruction adherence" OR "AGENTS.md")',
'D':'"coding agents" AND ("verification" OR "verified") AND ("trajectory" OR "trajectories")'}
def search(q):
    f=f'from_publication_date:2023-01-01,to_publication_date:2026-12-28,title_and_abstract.search:{q}'
    r=requests.get('https://api.openalex.org/works',params={'filter':f,'select':'id,doi,title,publication_date,type,primary_location','per_page':15,'sort':'relevance_score:desc'},timeout=35)
    r.raise_for_status();j=r.json()
    items=[]
    for n,a in enumerate(j['results'],1):
        b=a.pop('primary_location') or {}
        items.append(dict(rank=n,**a,source=(b.get('source') or {}).get('display_name'),url=b.get('landing_page_url')))
    return dict(query=q,url=r.url,found=j['meta']['count'],items=items)
if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
    for k,q in queries.items():
        file=out/(k+'.json')
        if file.exists():continue
        s=search(q);print(k,s['found'],len(s['items']),flush=True)
        file.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
        time.sleep(1)
