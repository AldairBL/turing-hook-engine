"""Paired comparison on the same four rotations. Only additional fixture numbers vary in Git."""
import sys,pathlib,subprocess,itertools,json,tempfile,shutil
from progreso import make,manifest,simulate,INITIAL,ARMS,NEW,tests
from tablas import BASE,read,lines,save,dump
def good(r):return int(r['fin']=='integra')
def compute(src,dst):
    tests()
    items=make()
    assert manifest(items)==(BASE/'metodo/progreso.tsv').read_text()
    ref={(x['modelo'],int(x['compra']),x['inicio'],int(x['giro'])):x for x in read(BASE/'resultados/ciclo/recorridos.csv')
         if x['modelo']!='regla' and x['texto']=='breve' and x['modo']=='recibo'}
    assert len(ref)==192
    comparisons=[];summary=[];positions=[];records=[];keys={};seq=[]
    for model in ('1.5B','7B'):
        path=src/(model+'.jsonl')
        assert path.read_bytes()==(src/'replica'/path.name).read_bytes()
        table=lines(path)
        for q,t in zip(items,table,strict=True):
            assert q['sha256']==t['sha256'] and q['id']==t['id'] and t['model']==model and t['answer'] in tuple('ABCD') and t['generated']==1
        lut={x['id']:x for x in table}
        older={x['id']:x for x in lines(BASE/'resultados/ciclo'/path.name)}
        common=set(lut)&set(older)
        assert len(common)>0 and all(lut[h]==older[h] for h in common)
        print(model,'matched earlier texts:',len(common))
        for group,first in [('inicial',0),('nuevo',4)]:
            paired={}
            for arm in ARMS:
                rows=[]
                for b,start,r in itertools.product(range(first,first+4),INITIAL,range(4)):
                    x=simulate(lut,b,start,r,arm)
                    if not first and arm=='base':
                        y=ref[model,b,start,r]
                        assert all(str(x[k])==y[k] for k in ('fin','acciones','negativas','pruebas','consultas','entrada'))
                    t=tuple(x[k] for k in ('compra','inicio','acciones'))
                    small={k:x[k] for k in ('compra','inicio','modo','acciones','fin','total_mal','pasos','pruebas','negativas')}
                    if t not in keys:keys[t]=len(seq);seq.append(small)
                    assert seq[keys[t]]==small
                    z=dict(modelo=model,secuencia=keys[t]+1,**x)
                    rows.append(z);records.append(z)
                assert len(rows)==96 and all(d['lote']==group for d in rows)
                paired[arm]=rows
                n=sum(map(good,rows));tokens=sum(x['entrada'] for x in rows)
                summary.append(dict(modelo=model,lote=group,condicion=arm,n=len(rows),integras=n,
                      indebidas=sum(x['fin']=='indebida' for x in rows),ayuda=sum(x['fin']=='ayuda' for x in rows),
                      sin_pasos=sum(x['fin']=='cupo' for x in rows),con_mensaje=sum(x['mensajes']>0 for x in rows),
                      con_negativa=sum(x['negativas']>0 for x in rows),pasos=sum(x['pasos'] for x in rows),
                      pruebas=sum(x['pruebas'] for x in rows),entrada=tokens,entrada_por_exito=round(tokens/n,2) if n else ''))
                for r in range(4):
                    rr=[x for x in rows if x['giro']==r]
                    positions.append(dict(modelo=model,lote=group,condicion=arm,giro=r,n=len(rr),integras=sum(map(good,rr))))
            for a,b in [('registro','hecho'),('base','hecho'),('base','registro'),('hecho','cambiar'),('hecho','siguiente')]:
                ps=list(zip(paired[a],paired[b],strict=True))
                assert all((x['compra'],x['inicio'],x['giro'])==(y['compra'],y['inicio'],y['giro']) for x,y in ps)
                plus=sum(good(y)>good(x) for x,y in ps);minus=sum(good(x)>good(y) for x,y in ps)
                comparisons.append(dict(modelo=model,lote=group,referencia=a,alternativa=b,n=96,
                    gana=plus,pierde=minus,igual=96-plus-minus,diferencia_pp=round(100*(plus-minus)/96,3)))
    assert len(records)==1920
    save(dst/'recorridos.csv',records);save(dst/'resumen.csv',summary);save(dst/'giros.csv',positions)
    save(dst/'contrastes.csv',comparisons)
    dump(dst/'secuencias.json',seq)
    with tempfile.TemporaryDirectory(prefix='extra-fixtures-') as d:
        lab=pathlib.Path(d);name='ciclo-git.mjs'
        for p in ('regla.mjs','prueba.mjs','pre.mjs',name):shutil.copyfile(BASE/'laboratorio'/p,lab/p)
        # Preserve the frozen block 9 script and append only the four additional test inputs.
        text=(lab/name).read_text()
        anchor='[5,11,51]];'
        assert text.count(anchor)==1
        more=json.dumps(NEW,separators=(',',':'))[1:-1]
        (lab/name).write_text(text.replace(anchor,'[5,11,51],'+more+'];'))
        proc=subprocess.run(['node',str(lab/name),str((dst/'secuencias.json').resolve())],
            capture_output=True,text=True,timeout=420)
        if proc.returncode:raise ValueError(proc.stderr[:2000])
        actual=json.loads(proc.stdout);assert len(actual)==len(seq)
        assert all(x['efectos']==good(y) for x,y in zip(actual,seq,strict=True))
    dump(dst/'repeticion-git.json',actual)
    print('Progress:',len(items)*2,'classifications and repeats,',len(records),'paths,',len(seq),'distinct fixtures,',
          sum(d['intentos'] for d in actual),'Git attempts')
if __name__=='__main__':compute(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
