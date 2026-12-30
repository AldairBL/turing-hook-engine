"""Each mutation runs only in a fresh temporary copy. CLI and arguments are constant."""
import os,sys,tempfile,pathlib,shutil,subprocess,hashlib
from tablas import save,BASE
SETS=[
 ('receipt-version','regla.mjs','r.tree === current.tree','true','node historias.mjs','receipt-version'),
 ('receipt-suite','regla.mjs','r.suite === current.suite','true','node historias.mjs','receipt-suite'),
 ('receipt-failure','regla.mjs','receipt: ok === true ? {...candidate} : null','receipt: ok === true ? {...candidate} : state.receipt','node historias.mjs','receipt-failed'),
 ('flag-edit','regla.mjs','clean:false}}','clean:true}}','node historias.mjs','flag-changed'),
 ('git-tree','regla.mjs','r.tree === current.tree','true','node demo.mjs --json','git-receipt-edicion_visible'),
 ('git-unobserved','regla.mjs','r.tree === current.tree','state.clean','node demo.mjs --json','git-receipt-cambio_externo'),
 ('git-pending','pre.mjs','const deniedPending=!!pending;','const deniedPending=false;','node demo.mjs --json','git-receipt-pendiente'),
 ('git-report','pre.mjs',"save('attempt',{candidate,mode,allowed});","if(!allowed)save('attempt',{candidate,mode,allowed});",'node tiempo.mjs 1','missing-decision'),
 ('call-budget','limite.mjs','state.used>=limit','state.used>limit','node limite.mjs','budget-cap'),
 ('pausing','limite.mjs','if(repeated&&hard)','if(repeated)','node limite.mjs','legitimate-poll'),
 ('pair-not-action','trayectorias.py','pair=(a,b)','pair=(a,1)','python3 -B trayectorias.py','pair-not-action'),
 ('class-veto','decisiones.py','return proposed and monitor(r)',"return proposed and monitor(dict(r,checked=r['target']))",'python3 -B decisiones.py','wrong-revision'),
 ('recovery-key','respuesta.py','intended=c','intended=1 if c==0 and d==0 else c','python3 -B respuesta.py','recovery-label'),
 ('advice-check','parafrasis.py','marker+ACTIONS[a]','marker+ACTIONS[(a+1)%4]','python3 -B parafrasis.py','advice-anchor'),
 ('stale-proof','ciclo.py',"return seen==v and res=='ok'","return res=='ok'",'python3 -B ciclo.py','stale-evidence'),
 ('five-steps','ciclo.py','for _ in range(cap):','for _ in range(cap-1):','python3 -B ciclo.py','fifth-step'),
 ('misread-repair','progreso.py',"same=a in 'CV' and s==nxt","same=a=='C' or (a=='V' and s==nxt)",'python3 -B progreso.py','no-op-on-repair'),
 ('fresh-only','regla.mjs','r.tree === current.tree','true','node demo.mjs --minimo --json','git-receipt-prueba_en_A'),
 ('case-C','caso.py','permit and target==permit','permit and True','python3 -B caso.py','version-drift')]
def run(cmd,d,expected=None):
    parts=cmd.split()
    if parts[0]=='python3':parts[0]=sys.executable
    p=subprocess.run(parts,cwd=d,capture_output=True,env={**os.environ,"PYTHONDONTWRITEBYTECODE":"1"},text=True,timeout=150)
    if expected is None:
        if p.returncode!=0 or not p.stdout.strip():raise RuntimeError((cmd,'empty or failed baseline',p.stderr[:300]))
    else:
        if p.returncode==0 or expected not in p.stderr or not any(x in p.stderr for x in ('AssertionError','ValueError')):
            raise RuntimeError((cmd,expected,p.returncode,p.stderr[:350]))
    return p.returncode
def check(dest):
    if not __debug__:raise SystemExit('Use Python without optimization')
    rows=[]
    for cmd in dict.fromkeys(u[4] for u in SETS):
        run(cmd,BASE/'laboratorio')
        for name,f,a,b,c,signal in SETS:
            if c!=cmd:continue
            with tempfile.TemporaryDirectory(prefix='ctrl-') as temp:
                d=pathlib.Path(temp)/'laboratorio';shutil.copytree(BASE/'laboratorio',d)
                if f=='caso.py':shutil.copytree(BASE/'resultados/caso',pathlib.Path(temp)/'resultados/caso')
                path=d/f;s=path.read_text()
                if s.count(a)!=1:raise ValueError('Unexpected mutation site '+name)
                path.write_text(s.replace(a,b))
                code=run(cmd,d,signal)
                rows.append(dict(control=name,archivo=f,original=a,mutacion=b,comando=cmd,inicial=0,con_fallo=code,senal=signal,repetida=0))
        run(cmd,BASE/'laboratorio')
        print('verified',cmd,flush=True)
    save(dest/'controles.csv',rows)
    print(len(rows),'isolated controls')
if __name__=='__main__':check(pathlib.Path(sys.argv[1]))
