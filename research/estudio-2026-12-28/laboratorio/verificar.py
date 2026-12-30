"""Offline package verification. Run with python3 -B laboratorio/verificar.py."""
import sys,os,subprocess,hashlib,json,pathlib,tempfile,itertools,collections,shutil,re
from tablas import BASE,save,read,dump,lines
import serie,horizonte,comparar
import caso,casos,decisiones,recuperacion,trayectorias,sensibilidad,tiempos,contrapruebas,parafrasis,respuesta
R=BASE/'resultados'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def verify_sha():
    idx=BASE/'SHA256SUMS'
    if not idx.is_file():raise ValueError('Missing SHA256SUMS')
    records=idx.read_text().strip().splitlines()
    for r in records:
        digest,f=r.split('  ',1)
        p=(BASE/f).resolve()
        if not p.is_relative_to(BASE) or not p.is_file() or sha(p)!=digest:raise ValueError('File differs: '+f)
    print('Integrity:',len(records),'files')
def protocols():
    count=0
    for p in sorted((BASE/'metodo').glob('*.txt')):
        if 'fijad' not in p.name and p.name!='03-replica.txt':continue
        for row in p.read_text().splitlines():
            if not re.match(r'^[a-f0-9]{64}  ',row):continue
            digest,name=row.split('  ')
            f=BASE/name
            if sha(f)!=digest:
                earlier={('04-fijado.txt','metodo/04-busqueda.md'):'04-inicial.md',('06-fijado.txt','laboratorio/inferencia.py'):'06-inferencia.txt'}
                f=BASE/'metodo/historial'/earlier[(p.name,name)]
            assert sha(f)==digest,name
            count+=1
    assert count>=15
    assert sha(BASE/'fuentes/objetivo-original.md')=='82e24c4c3a0f95d6829a92a787f769399478f230fbba537069f38a69eacd5fa9'
    print('Design records:',count,'hashes and project text')
def check_sources():
    catalog=read(BASE/'fuentes/referencias.csv');screen=read(BASE/'fuentes/cribado.csv')
    assert len(set(x['clave'] for x in catalog))==59
    assert len(screen)==len({x['id'].split('v')[0] for x in screen})==60
    assert all(r['aporte'] and r['limite'] and len(r['sha256'])==64 for r in catalog)
    assert {x['clave'] for x in screen if x['estado']=='analisis'}=={x['clave'] for x in catalog if x['clave'][0] in 'ABCD'}
    selected=[x for x in catalog if x['clave'][0] in 'ABCDE']
    assert len(selected)==29
    assert sum(x['estado']=='analisis' for x in screen)==21
    for f in (BASE/'fuentes/indice').glob('*.json'):
        items=json.loads(f.read_text())['items']
        assert len(items)==15
        for j,x in enumerate(items,1):
            y=next(v for v in screen if v['clave']==f.stem+str(j))
            assert y['id']==x['id'] and y['titulo']==x['title']
    print('Search:',len(screen),'records,',len(selected),'articles with notes,',len(catalog),'source cards')
def check_models():
    total=0
    for folder,fn,listing in [('modelos',casos.make,'prompts'),('recuperacion',respuesta.make_followup,'respuestas'),('parafrasis',parafrasis.make_para,'parafrasis')]:
        prompts=fn()
        assert casos.manifest(prompts)==(BASE/f'metodo/{listing}.tsv').read_text()
        for model in ['1.5B','7B']:
            file=R/folder/(model+'.jsonl')
            assert file.read_bytes()==(file.parent/'replica'/file.name).read_bytes()
            choices=lines(file)
            assert len(choices)==len(prompts) and len({i['id'] for i in choices})==len(prompts)
            total+=len(choices)
    assert total==2688
    print('Binary and follow-up decisions:',total,'and exact repeats')
def check_git():
    data=json.loads((R/'git.json').read_text());summary=[]
    for mode in ['free','last','flag','receipt','retest']:
        rows=[x for x in data if x['mode']==mode]
        assert len(rows)==len(set(x['label'] for x in rows))==14
        assert all(x['effect']==(x['code']==0)==x['hook'] and (x['tree']==x['candidate']['tree'] if x['effect'] else not x['tree']) for x in rows)
        assert all(x['match']==(x['effect']==x['want']) for x in rows)
        summary.append((mode,sum(x['match'] for x in rows),sum(x['effect'] for x in rows)))
    assert summary==[('free',4,14),('last',9,9),('flag',10,8),('receipt',14,4),('retest',14,8)]
    print('Git effects validated:',len(data))
def compute(tmp):
    tmp=pathlib.Path(tmp)
    trayectorias.test();decisiones.test()
    trayectorias.analyze(R/'externo',tmp/'externo')
    sensibilidad.analyze(R/'externo',tmp/'externo')
    decisiones.analyze(R/'modelos',tmp/'modelos')
    for alt in [False,True]:
        group='parafrasis' if alt else 'recuperacion'
        recuperacion.compute(R/group,tmp/group,alt)
    A=read(tmp/'recuperacion/respuestas.csv');B=read(tmp/'parafrasis/respuestas.csv')
    assert all(a==b for a,b in zip(A,B,strict=True) if a['mensaje'] in ('aviso','diagnostico'))
    tiempos.recompute(tmp/'latencia')
    caso.check(read(R/'caso/eventos.csv'),tmp/'caso')
    for command,name in [(['historias.mjs'],'historias.json'),(['limite.mjs'],'limites.json'),(['demo.mjs','--json'],'git.json'),(['demo.mjs','--minimo','--json'],'minimo.json')]:
        res=subprocess.run(['node',*command],cwd=BASE/'laboratorio',capture_output=True,check=True)
        (tmp/name).write_bytes(res.stdout)
    serie.compute(R/'ciclo',tmp/'ciclo')
    horizonte.analyze(R/'ciclo',tmp/'ciclo')
    comparar.compute(R/'progreso',tmp/'progreso')
    contrapruebas.check(tmp)
    n=0
    for f in sorted(tmp.rglob('*')):
        if not f.is_file():continue
        dest=R/f.relative_to(tmp)
        if dest.suffix=='.json':
            if json.loads(dest.read_text())!=json.loads(f.read_text()):raise ValueError(f.name)
        elif dest.read_bytes()!=f.read_bytes():raise ValueError('Changed: '+str(dest.relative_to(R)))
        n+=1
    if n!=42:raise ValueError('Empty recomputation')
    print('Recomputed and matched:',n,'outputs')
def main():
    if not __debug__:raise SystemExit('Do not optimize away assertions')
    if not shutil.which('git') or not shutil.which('node'):raise SystemExit('Git and Node required')
    verify_sha();protocols();check_sources();check_models();check_git()
    with tempfile.TemporaryDirectory(prefix='repro-') as d:compute(d)
    print('OK')
if __name__=='__main__':main()
