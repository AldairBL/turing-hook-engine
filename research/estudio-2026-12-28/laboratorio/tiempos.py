"""Paired summaries in milliseconds. Input is wall time of git commit alone."""
from tablas import BASE,save,lines,quantile,percent
import pathlib,statistics,sys
def recompute(dest,source=BASE/'resultados/latencia'):
    summaries=[]; raw=[]
    modes=['plain','node','receipt','retest']
    contrasts=[('node','plain'),('receipt','plain'),('retest','plain'),('receipt','node'),('retest','receipt')]
    for i in (1,2):
        rows=lines(source/f'tiempo-{i}.jsonl')
        assert len(rows)==120
        data={m:[] for m in modes}
        for t,u in contrasts:data[t+'-'+u]=[]
        for b in range(1,31):
            group=[v for v in rows if v['block']==b]
            assert sorted(x['order'] for x in group)==list(range(4))
            assert len({v['tree'] for v in group})==1 and all(x['effect'] and x['round']==i for x in group)
            v={x['mode']:x['ns']/1e6 for x in group}
            for m in modes:data[m].append(v[m])
            for t,u in contrasts:data[t+'-'+u].append(v[t]-v[u])
            raw.append(dict(ronda=i,bloque=b,**{s:round(j[-1],6) for s,j in data.items()}))
        for m,vals in data.items():
            summaries.append(dict(ronda=i,modo=m,n=len(vals),p50_ms=round(statistics.median(vals),5),
                 p95_ms=round(quantile(vals,.95),5),positivos=sum(x>0 for x in vals)))
    save(dest/'por-bloque.csv',raw);save(dest/'resumen.csv',summaries)
if __name__=='__main__':recompute(pathlib.Path(sys.argv[1]))
