"""Offline contrast of the supplied example and the independent alternative. Never modifies the originals."""
import pathlib, tempfile, shutil, subprocess, hashlib, sys, json, csv, re, os
BASE=pathlib.Path(__file__).resolve().parents[1]
LAB=BASE/'contrato';REF=BASE/'resultados'/'contrato'
TEST=['node','ensayo.mjs','--json']
def insist(x,msg):
    if not x:raise ValueError(msg)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def csvfile(path,rows):
    with path.open('w',encoding='utf-8-sig',newline='') as io:
        w=csv.DictWriter(io,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader();w.writerows(rows)
def run(src):
    p=subprocess.run(TEST,cwd=src,capture_output=True,text=True,timeout=65)
    if p.returncode:raise ValueError(p.stderr[:700])
    return json.loads(p.stdout)
def independent(report):
    """Second interpreter just for the seven concrete rows. No wildcard state or implicit post result in them."""
    txt=(BASE/'fuentes'/'contrato-5-tupla.md').read_text()
    data=txt.split('|---|---|---|---|---|---|---|---|\n')[1].split('\n\n')[0]
    rules=[[x.strip().strip('`') for x in line.strip('|').split('|')] for line in data.splitlines()]
    insist(len(rules)==7,'table size')
    def step(s,e):
        q,h,tape=s
        if q=='DONE':return s,'HALT_ACCEPT',[]
        k,action,res=e
        matches=[];menu=[]
        for x,phase,on,out,read,to,wr,mv in rules:
            if x!=q or read not in ('*',tape[h]):continue
            if phase=='pre':menu.append(on)
            if (phase,on)==(k,action) and out in ('—',res):matches.append((to,wr,mv))
        if not matches:return (s,'DENY',sorted(set(menu))) if k=='pre' else (s,'ALLOW',[])
        insist(len(matches)==1,'ambiguous in original example')
        to,wr,mv=matches[0];cells=list(tape)
        if wr!='*(keep)*':cells[h]=wr
        h=max(0,h+{'L':-1,'R':1,'S':0}[mv])
        if len(cells)<=h:cells.append('_')
        return (to,h,tuple(cells)),('HALT_ACCEPT' if to=='DONE' else 'ALLOW'),[]
    actions=set(r[2] for r in rules)|{'OTRA'}
    evs=[(p,a,o) for p,o in [('pre',''),('post','ok'),('post','fail')] for a in sorted(actions)]
    seen={};todo=[('IDLE',0,('_',))]
    while todo:
        k=todo.pop()
        if k in seen:continue
        insist(len(seen)<100,'not bounded')
        seen[k]={e:step(k,e) for e in evs}
        todo.extend(x[0] for x in seen[k].values() if x[0] not in seen)
    def key(s):return (s[0],s[1],tuple(s[2]))
    checked=set()
    for row in report['maquina']['transiciones']:
        s=key(row['origen']);e=row['evento'];k=(e['phase'],e['action'],e.get('outcome',''))
        expected=seen[s][k]
        insist((key(row['destino']),row['decision'],row['opciones'])==expected,'transition mismatch')
        checked.add((s,k))
    insist(len(checked)==len(seen)*len(evs)==150,'incomplete reduced machine')
    for item in report['matriz']:
        values=item['latentes'].split('/')
        insist((item['original']=='DONE')==(values[2]=='ok'),'original predicate')
        insist(item['commit']==(values[2:]==['ok','ok']),'effect predicate')
        insist((item['alternativa']=='DONE')==(values==['ok']*4),'alternative predicate')
    insist(len(set(x['latentes'] for x in report['matriz']))==16,'incomplete matrix')
    print('Segundo lector en Python, 150 pasos del flujo y 16 combinaciones de desenlaces.')
MUT=[
 ('no_hay_motivo_de_cierre','alternativa.js',"return permit('COMMITTING', s.receipt)","return permit('DONE', s.receipt)",'cierre-anticipado'),
 ('permite_otro_arbol','alternativa.js','a.tree === b.tree','true','evidencia-de-otro'),
 ('omitir_suite','alternativa.js','a.suite === b.suite','true','otra-suite'),
 ('asociar_otro_id','alternativa.js','r.id !== e.id','false','id-ajeno'),
 ('asociar_otra_sesion','alternativa.js','e.session !== s.session || r.id','false || r.id','sesion-ajena'),
 ('ignorar_ultimo_post','alternativa.js',"return e.phase === 'pre' ? solicitar(s, e)","return e.phase === 'pre' || s.attempts >= s.maxAttempts ? solicitar(s, e)",'registro-en-cupo'),
 ('ignorar_ambiguedad','referencia.js',"if (tie === 'rechazar')","if (false)",'cruce-ambiguo'),
 ('invertir_lectura','referencia.js','rs = rs.filter(r => r.read === sym)',"rs = rs.filter(r => rs.some(z => z.read === '*') ? r.read === '*' : r.read === sym)",'lectura-exacta'),
 ('no_contar_denegada','referencia.js','stepCount: s.stepCount + 1','stepCount: s.stepCount + Number(r.decision !== "DENY")','denegacion-contada'),
 ('umbral_tardio','referencia.js','length >= d.limits.maxRepeatConfig','length > d.limits.maxRepeatConfig','contador-denegadas'),
 ('anular_control_cinta','propiedades.mjs',"{...r,read:'DIRTY'}","{...r,read:'*'}",'control-de-cinta'),
 ('sin_separar','proyeccion.mjs','key.push(result.decision)','key.push(0)','separar-la-decision'),
 ('omitir_rechazo_git','git.mjs',"(refusal?'1':'0')","(refusal?'0':'0')",'fixture-result')]
def controls(healthy):
    records=[]
    for title,name,old,new,expect in MUT:
        with tempfile.TemporaryDirectory(prefix='control-tupla-') as temp:
            root=pathlib.Path(temp);lab=root/'contrato'
            shutil.copytree(LAB,lab)
            (root/'fuentes').mkdir()
            shutil.copyfile(BASE/'fuentes/contrato-5-tupla.md',root/'fuentes/contrato-5-tupla.md')
            target=(lab/'dist' if name.endswith('.js') else lab)/name
            s=target.read_text()
            insist(s.count(old)==1,title+' text target not unique')
            target.write_text(s.replace(old,new))
            proc=subprocess.run(TEST,cwd=lab,capture_output=True,text=True,timeout=65)
            insist(proc.returncode==1 and expect in proc.stderr,title+' '+proc.stderr[:470])
            records.append(dict(fallo=title,archivo=name,original=old,cambio=new,prueba=' '.join(TEST),
                       inicial=0,intervenida=proc.returncode,motivo=expect,repetida=0))
    insist(run(LAB)==healthy,'original repeat')
    return records
def compute(out):
    out.mkdir(exist_ok=True,parents=True)
    obj=run(LAB);independent(obj)
    (out/'ensayo.json').write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
    for k,fn,ignored in [('git','git','traza'),('matriz','matriz','detalle')]:
        csvfile(out/(fn+'.csv'),[{key:str(v).lower() if isinstance(v,bool) else v for key,v in row.items() if key!=ignored} for row in obj[k]])
    csvfile(out/'controles.csv',controls(obj))
    print('Contrato, 9 casos en Git y',len(MUT),'controles de un fallo.')
def compile_again():
    with tempfile.TemporaryDirectory(prefix='contrato-ts-') as tmp:
        for args in [['--project','tsconfig.json','--outDir',tmp],['--project','tsconfig.ejemplos.json']]:
            subprocess.run(['tsc',*args],cwd=LAB,timeout=60,check=True)
        actual={p.name:sha(p) for p in pathlib.Path(tmp).glob('*.js')}
        dist={p.name:sha(p) for p in (LAB/'dist').glob('*.js')}
        insist(len(actual)==3 and actual==dist,'Compiled JavaScript differs')
        print('TypeScript compila y coincide en los tres archivos.')
def verify():
    for row in (BASE/'metodo/corte-inicial.txt').read_text().splitlines():
        digest,f=row.split('  ',1)
        insist(sha(BASE/f)==digest,f+' changed since first cut')
    with tempfile.TemporaryDirectory(prefix='resultados-contrato-') as tmp:
        out=pathlib.Path(tmp);compute(out)
        files=list(out.glob('*'));insist(len(files)==4,'missing output')
        for p in files:insist(sha(p)==sha(REF/p.name),'diff '+p.name)
    print('Coinciden los cuatro archivos del contrato y las huellas del corte anterior.')
if __name__=='__main__':
    if sys.argv[1:]==['--compilar']:compile_again()
    elif len(sys.argv)==3 and sys.argv[1]=='--salida':compute(pathlib.Path(sys.argv[2]))
    elif len(sys.argv)==1:verify()
    else:raise SystemExit('Uso: verificar.py [--compilar | --salida DIRECTORIO]')

