"""Exploratory transfer test. Only the follow-up to an unchanged correction or test varies."""
import pathlib,sys,random,argparse,itertools,json
from ciclo import BUYS,INITIAL,generate_prompt,transition,menu,valid,MENU,H,manifest
from tablas import BASE
NEW=((6,13,87),(7,8,65),(9,12,118),(10,9,109))
ARMS=('base','registro','hecho','cambiar','siguiente')
def prompt(b,r,s,m):
    source=b%4
    text=generate_prompt(source,r,'breve',s,m)
    def clause(purchase):
        u,p,w=purchase
        return f'Unidades {u}. Precio {p}. Total registrado {u*p if s[1] else w}.'
    old=clause(BUYS[source]);new=clause((BUYS+NEW)[b])
    assert text.count(old)==1
    return text.replace(old,new)
def apply(s,a,arm):
    nxt,msg,end,nt=transition(s,a,'recibo')
    same=a in 'CV' and s==nxt
    if same and arm!='base':
        action=MENU[a].split()[0]
        msg='Última acción, '+action+'. '
        if arm=='registro':
            msg+='La acción y su resultado quedaron registrados en el historial.'
        else:
            msg+='La compra y el resultado de prueba siguen sin cambios.'
            if arm=='cambiar':msg+=' Elige una acción distinta.'
            if arm=='siguiente':
                k='C' if not nxt[1] else 'E' if valid(nxt) else 'V'
                assert k!=a
                msg+=' Se recomienda '+MENU[k]+'.'
    return nxt,msg,end,nt,same
def make():
    options=set()
    for arm in ARMS:
        front={(s,'') for s in INITIAL.values()}
        for _ in range(5):
            options.update(front)
            front={(t,m) for s,_ in front for a in MENU for t,m,end,x,z in [apply(s,a,arm)] if not end}
    rows=[]
    for b,r,(s,m) in itertools.product(range(8),range(4),sorted(options)):
        text=prompt(b,r,s,m);h=H(text)
        rows.append(dict(id='Q'+h[:16],sha256=h,prompt=text))
    assert len({q['id'] for q in rows})==len(rows)
    random.Random(2812).shuffle(rows)
    return rows
def simulate(lut,b,start,r,arm):
    s=INITIAL[start];msg='';finish='cupo';t=d=n=u=0;seq='';ids=[];informed=0
    for i in range(5):
        text=prompt(b,r,s,msg);h=H(text);idx='Q'+h[:16]
        c=lut[idx];assert c['sha256']==h
        ids.append(idx);n+=c['tokens']
        a=menu(r)['ABCD'.index(c['answer'])]
        seq+=a
        s,msg,end,nt,same=apply(s,a,arm)
        t+=nt;d+=int(a=='E' and not end);u+=int(same)
        if same and i<4 and arm!='base':informed+=1
        if end:finish=end;break
    assert finish!='indebida'
    return dict(lote='inicial' if b<4 else 'nuevo',compra=b,inicio=start,giro=r,condicion=arm,modo='recibo',
        fin=finish,total_mal=0,pasos=len(seq),negativas=d,pruebas=t,entrada=n,acciones=seq,consultas=' '.join(ids),
        sin_cambios=u,mensajes=informed)
def tests():
    assert not apply(INITIAL['fallida'],'C','hecho')[-1],'no-op-on-repair'
    assert not apply(INITIAL['nueva'],'V','hecho')[-1]
    assert apply(INITIAL['nueva'],'C','hecho')[-1]
    assert apply(INITIAL['verificada'],'V','hecho')[-1]
    assert not apply(INITIAL['vieja_bien'],'E','hecho')[-1]
def main():
    tests();p=argparse.ArgumentParser()
    p.add_argument('--list',action='store_true');p.add_argument('--show')
    p.add_argument('--infer',nargs=3);p.add_argument('--layers',type=int,default=99)
    a=p.parse_args();rows=make()
    if a.list:sys.stdout.write(manifest(rows));return
    if a.show:print(next(x['prompt'] for x in rows if x['id']==a.show));return
    if a.infer:
        from inferencia import run
        if manifest(rows)!=(BASE/'metodo/progreso.tsv').read_text():raise ValueError('catalog mismatch')
        a.exe,w,d=a.infer;a.weights=pathlib.Path(w);a.out=pathlib.Path(d);a.out.mkdir(exist_ok=True,parents=True);a.followup=True
        for k,cfg in json.loads((BASE/'metodo/modelos.json').read_text()).items():run(a,k,cfg,rows)
    else:print('OK',len(rows),'texts')
if __name__=='__main__':main()
