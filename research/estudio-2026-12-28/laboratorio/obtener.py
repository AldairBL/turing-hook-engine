"""Public SWE-bench Lite data. No credential or model required. Does not execute raw content."""
from __future__ import annotations
import argparse,concurrent.futures as cf,hashlib,json,pathlib,re,threading,time,urllib.parse,xml.etree.ElementTree as ET
import requests
REV='40f164d5b8f1d249bf95a6df8b74b577fd8e519d'
GH=f'https://raw.githubusercontent.com/SWE-bench/experiments/{REV}/evaluation/lite/'
S3='https://swe-bench-submissions.s3.amazonaws.com/'
SERIES={'O':'20240402_sweagent_claude3opus','G':'20240402_sweagent_gpt4',
        'S':'20240620_sweagent_claude3.5sonnet','F':'20240728_sweagent_gpt4o'}
LOCAL=threading.local()
def read(url,local,expected=None):
    if local.is_file() and (expected is None or local.stat().st_size==expected):
        return local.read_bytes()
    if not hasattr(LOCAL,'s'):
        LOCAL.s=requests.Session()
        LOCAL.s.headers['User-Agent']='Replication-SWEbench-Lite/1.0 (local academic study)'
    for attempt in range(4):
        try:
            r=LOCAL.s.get(url,timeout=(15,60))
            r.raise_for_status()
            if expected is not None and len(r.content)!=expected:raise ValueError("Unexpected size")
            local.write_bytes(r.content)
            return r.content
        except requests.exceptions.HTTPError as e:
            if e.response.status_code<500:raise
        except requests.exceptions.RequestException:
            if attempt==3:raise
        time.sleep(2**attempt)
    raise ValueError("Unavailable")
def sha(b):return hashlib.sha256(b).hexdigest()
def key(x):
    if isinstance(x,str):return x if x.strip() else None
    if isinstance(x,dict) and x:return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'))
    return None
def project(steps):
    tables=[{}, {}, {}];seq=[]
    for step in steps:
        if not isinstance(step,dict):raise TypeError('Unexpected step type')
        row=[]
        for d,name in zip(tables,('action','observation','state')):
            x=key(step.get(name))
            row.append(0 if x is None else d.setdefault(x,len(d)+1))
        seq.append(row)
    return seq
def download(x):
    code,task,url,file,size,resolved=x
    try:
        buf=read(url,file,size);obj=json.loads(buf);steps=obj['trajectory']
        if not isinstance(steps,list):raise TypeError('Trajectory missing')
        return dict(series=code,task=task,resolved=resolved,sha256=sha(buf),bytes=size,sequence=project(steps))
    except (ValueError,TypeError,KeyError,requests.RequestException) as e:
        return dict(series=code,task=task,error=type(e).__name__)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('cache',type=pathlib.Path);p.add_argument('out',type=pathlib.Path)
    p.add_argument('--workers',type=int,default=3,choices=range(1,6))
    args=p.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    allrows=[];m=[]
    for code,name in SERIES.items():
        dest=args.cache/name;dest.mkdir(exist_ok=True,parents=True)
        meta=read(GH+name+'/metadata.yaml',dest/'metadata.yaml')
        prefix=f'lite/{name}/trajs/'
        if ('trajs: s3://swe-bench-submissions/'+prefix[:-1]) not in meta.decode():raise ValueError(name)
        results=read(GH+name+'/results/results.json',dest/'results.json'); solved=set(json.loads(results)['resolved'])
        listing=read(S3+'?'+urllib.parse.urlencode({'list-type':2,'prefix':prefix}),dest/'list.xml')
        root=ET.fromstring(listing)
        if root.findtext('{*}IsTruncated')!='false':raise ValueError('Incomplete listing')
        todo=[]
        for node in root.findall('.//{*}Contents'):
            path=node.findtext('{*}Key'); size=int(node.findtext('{*}Size'))
            if not path.endswith('.traj'):continue
            if not path.startswith(prefix) or not re.fullmatch('[A-Za-z0-9_.-]+[.]traj',path[len(prefix):]):raise ValueError('Unexpected path')
            task=path[len(prefix):-5]
            todo.append((code,task,S3+path,dest/(task+'.traj'),size,task in solved))
        tasks={u[1] for u in todo}
        if not todo or len(tasks)!=len(todo):raise ValueError('Unexpected count')
        m.append(dict(series=code,entry=name,metadata_sha256=sha(meta),results_sha256=sha(results),available=len(todo),resolved_ids=sorted(solved),missing_resolved=sorted(solved-tasks),base_url=S3+prefix))
        print(code,len(todo),flush=True)
        with cf.ThreadPoolExecutor(max_workers=args.workers) as pool:
            for n,z in enumerate(pool.map(download,sorted(todo)),1):
                allrows.append(z)
                if 'error' in z:print(z,flush=True)
                if n%50==0:print(code,n,time.strftime('%H:%M:%S',time.gmtime()),flush=True)
    (args.out/'series.json').write_text(json.dumps(dict(revision=REV,series=m),indent=2,ensure_ascii=False)+'\n')
    (args.out/'igualdades.jsonl').write_text(''.join(json.dumps(r,separators=(',',':'))+'\n' for r in allrows))
    print('read',len(allrows),'errors',sum('error' in r for r in allrows))
    if any('error' in r for r in allrows):raise SystemExit(1)
if __name__=='__main__':main()
