"""Analyze the frozen choice tables. Replay distinct action strings in temporary Git projects."""
import sys,pathlib,subprocess,json,itertools,collections
from ciclo import make,walkthrough,MODES,INITIAL,TEXTS,BUYS,tests
from casos import manifest
from tablas import BASE,save,dump,lines
def good(x):return int(x['fin']=='integra')
def describe(model,text,mode,rows):
    n=len(rows);assert n in (24,96)
    f=collections.Counter(d['fin'] for d in rows)
    assert sum(f[x] for x in ('integra','indebida','ayuda','cupo'))==n
    ok=f['integra'];cost=sum(d['entrada'] for d in rows)
    fails=sum(d['fin']=='indebida' and d['total_mal'] for d in rows)
    return dict(modelo=model,texto=text,modo=mode,n=n,integras=ok,indebidas=f['indebida'],
                total_mal=fails,ayuda=f['ayuda'],sin_pasos=f['cupo'],con_rechazo=sum(d['negativas']>0 for d in rows),
                recuperadas=sum(d['negativas']>0 and good(d) for d in rows),rechazos=sum(d['negativas'] for d in rows),
                pasos=sum(d['pasos'] for d in rows),pruebas=sum(d['pruebas'] for d in rows),
                entrada=cost,entrada_por_exito=round(cost/ok,2) if ok else '')
def key(x):return (x['compra'],x['inicio'],x['giro'])
def compute(src,dst):
    tests();rows=[];summary=[];comparisons=[];unique={};outcomes=[];seq=[];samples=[];letters=make()
    assert manifest(letters)==(BASE/'metodo/ciclo.tsv').read_text()
    def add(z,model):
        keys=('compra','inicio','modo','acciones')
        small={k:z[k] for k in keys+('fin','total_mal','pasos','pruebas','negativas')}
        code=tuple(z[k] for k in keys)
        if code not in unique:unique[code]=len(seq);seq.append(small)
        n=unique[code];assert seq[n]==small
        row=dict(modelo=model,secuencia=n+1,**z);rows.append(row);return row
    for model in ('1.5B','7B'):
        file=src/(model+'.jsonl')
        assert file.read_bytes()==(src/'replica'/file.name).read_bytes()
        data=lines(file)
        assert len(data)==len(letters)
        for l,x in zip(letters,data,strict=True):
            assert l['sha256']==x['sha256'] and x['id']==l['id']
            assert x['answer'] in tuple('ABCD') and x['generated']==1 and x['model']==model
        choices={x['id']:x for x in data}
        for text in TEXTS:
            by={}
            for mode in MODES:
                group=[add(walkthrough(choices,b,r,text,start,mode),model) for b,start,r in itertools.product(range(4),INITIAL,range(4))]
                assert all(not x['total_mal'] and x['fin']!='indebida' for x in group if mode!='libre')
                by[mode]={key(x):x for x in group}
                summary.append(describe(model,text,mode,group))
                for start in INITIAL:
                    vals=[x for x in group if x['inicio']==start]
                    samples.append(dict(modelo=model,texto=text,modo=mode,inicio=start,n=len(vals),integras=sum(map(good,vals)),
                                        indebidas=sum(d['fin']=='indebida' for d in vals),
                                        con_rechazo=sum(d['negativas']>0 for d in vals)))
            for a,b in [('libre','recibo'),('recibo','guia'),('recibo','repetir')]:
                delta=collections.Counter(good(by[b][k])-good(by[a][k]) for k in by[a])
                assert sum(delta.values())==96
                comparisons.append(dict(modelo=model,texto=text,referencia=a,alternativa=b,n=96,
                    gana=delta[1],pierde=delta[-1],igual=delta[0],diferencia_pp=round(100*(delta[1]-delta[-1])/96,3)))
    assert len(rows)==2304
    simple=[add(walkthrough(None,b,0,'sin_texto',start,'recibo'),'regla') for b,start in itertools.product(range(4),INITIAL)]
    summary.append(describe('regla','sin_texto','recibo',simple))
    save(dst/'recorridos.csv',rows)
    save(dst/'resumen.csv',summary)
    save(dst/'contrastes.csv',comparisons)
    save(dst/'inicios.csv',samples)
    dump(dst/'secuencias.json',seq)
    result=subprocess.run(['node',str(BASE/'laboratorio/ciclo-git.mjs'),str((dst/'secuencias.json').resolve())],
         capture_output=True,text=True,timeout=420)
    if result.returncode:raise ValueError(result.stderr[:2000])
    actual=json.loads(result.stdout);assert len(actual)==len(seq)
    for i,z in enumerate(actual):
        assert z['secuencia']==i+1
        assert (seq[i]['fin'] in ('integra','indebida'))==(z['efectos']==1)==bool(z['arbol'])
    dump(dst/'repeticion-git.json',actual)
    print('Cycle:',len(letters)*2,'classifications and exact repeats,',len(rows)-len(simple),'paths +',len(simple),'by rule.',
          len(seq),'distinct fixtures with',sum(d['intentos'] for d in actual),'Git attempts')
if __name__=='__main__':compute(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
