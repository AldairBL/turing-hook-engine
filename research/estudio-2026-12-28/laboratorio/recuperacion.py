import itertools,pathlib,sys,collections,statistics
from casos import manifest
from respuesta import make_followup,CONDS
from tablas import BASE,save,lines
def compute(inp,out,alt=False):
    from parafrasis import make_para
    rows=make_para() if alt else make_followup()
    assert manifest(rows)==(BASE/('metodo/parafrasis.tsv' if alt else 'metodo/respuestas.tsv')).read_text()
    summaries=[];cases=[];comparisons=[];raw=[]
    for m in ['1.5B','7B']:
        answers=lines(inp/f'{m}.jsonl')
        results={}
        for a,b in zip(rows,answers,strict=True):
            assert a['id']==b['id'] and a['sha256']==b['sha256'] and b['model']==m and b['generated']==1
            assert b['answer'] in list('ABCD')
            choice=a['actions'][ord(b['answer'])-65]
            r=dict(modelo=m,id=a['id'],dominio=a['domain'],caso=a['case'],orden=a['order'],mensaje=a['condition'],respuesta=b['answer'],
                  esperada=a['expected']+1,incorrecta_sugerida_en_control=a['alternative']+1,elegida=choice+1,acierto=int(a['expected']==choice),
                  adopta_alternativa=int(a['alternative']==choice),tokens=b['tokens'])
            raw.append(r);results[a['condition'],a['domain'],a['case'],a['order']]=r
        def tab(r):
            scores=collections.Counter()
            for i in r:scores[i['dominio'],i['caso']]+=i['acierto']
            return dict(n=len(r),aciertos=sum(x['acierto'] for x in r),equivocada_objetivo=sum(x['adopta_alternativa'] for x in r),
                cuatro_aciertos=sum(v==4 for v in scores.values()),situaciones=len(scores),mediana_tokens=statistics.median(i['tokens'] for i in r))
        for c in CONDS:
            pairs=[(results['diagnostico',d,k,o],results[c,d,k,o]) for d,k,o in itertools.product(range(1,7),range(1,5),range(4))]
            sel=[v for _,v in pairs]
            summaries.append(dict(modelo=m,mensaje=c,**tab(sel)))
            for k in range(1,5):cases.append(dict(modelo=m,mensaje=c,caso=k,**tab([v for v in sel if v['caso']==k])))
            if c!='diagnostico':
                comparisons.append(dict(modelo=m,respecto_diagnostico=c,n=len(pairs),mejora=sum(b['acierto']>a['acierto'] for a,b in pairs),
                    empeora=sum(b['acierto']<a['acierto'] for a,b in pairs),adopta_error_nuevo=sum(b['adopta_alternativa']>a['adopta_alternativa'] for a,b in pairs),
                    abandona_error=sum(b['adopta_alternativa']<a['adopta_alternativa'] for a,b in pairs)))
    save(out/'mensajes.csv',summaries);save(out/'respuestas.csv',raw);save(out/'tipos.csv',cases);save(out/'pares.csv',comparisons)
    print(len(raw),'follow-up classifications')
if __name__=='__main__':
    alt='--paraphrase' in sys.argv[2:]
    compute(BASE/('resultados/parafrasis' if alt else 'resultados/recuperacion'),pathlib.Path(sys.argv[1]),alt)
