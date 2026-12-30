"""Functions shared by the private, offline analyses."""
import csv,json,hashlib,pathlib,statistics,math
BASE=pathlib.Path(__file__).resolve().parents[1]
def save(path,rows):
    rows=list(rows)
    if not rows:raise ValueError('Empty table: '+str(path))
    path.parent.mkdir(exist_ok=True,parents=True)
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader();w.writerows(rows)
def read(path):
    with path.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def lines(path):
    with path.open(encoding='utf-8') as f:return [json.loads(x) for x in f if x.strip()]
def dump(path,obj):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def percent(num,den):
    return round(100*num/den,3) if den else ''
def quantile(v,p):
    vals=sorted(v);j=(len(vals)-1)*p;a=math.floor(j);b=math.ceil(j)
    return vals[a]+(j-a)*(vals[b]-vals[a])
