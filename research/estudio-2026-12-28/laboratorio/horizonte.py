"""Sensitivity to the decision limit. Proof of a cycle only in the closed table."""
import itertools
from ciclo import BUYS,MODES,TEXTS,INITIAL,states,transition,MENU,walkthrough
from tablas import lines,save
def analyze(src,dst):
    universe=set(states())
    # Every nonterminal successor must be a member of this finite set.
    for (s,m),a,p in itertools.product(universe,MENU,MODES):
        t,v,end,count=transition(s,a,p)
        if not end:assert (t,v) in universe,'open-state-set'
    data=[];num=0
    for model in ('1.5B','7B'):
        lut={x['id']:x for x in lines(src/(model+'.jsonl'))}
        for text,mode in itertools.product(TEXTS,MODES):
            counts=dict(modelo=model,texto=text,modo=mode,n=96,en_limite=0,integra_tardia=0,indebida_tardia=0,ayuda_tardia=0,ciclo_cerrado=0)
            for b,start,r in itertools.product(range(4),INITIAL,range(4)):
                row=walkthrough(lut,b,r,text,start,mode)
                if row['fin']!='cupo':continue
                counts['en_limite']+=1
                extended=walkthrough(lut,b,r,text,start,mode,len(universe)+1)
                before=extended['consultas'].split()
                assert row['acciones']==extended['acciones'][:5]
                if extended['fin']=='cupo':
                    assert len(set(before))<len(before)
                    counts['ciclo_cerrado']+=1
                else:
                    assert len(set(before))==len(before)
                    counts[extended['fin']+'_tardia']+=1
            assert sum(list(counts.values())[5:])==counts['en_limite']
            num+=counts['en_limite']
            data.append(counts)
    save(dst/'horizonte.csv',data)
    print('Closed set:',len(universe),'states,',num,'extensions from step five')
