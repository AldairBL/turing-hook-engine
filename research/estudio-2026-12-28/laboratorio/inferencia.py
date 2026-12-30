"""Reproduce the binary classification with a local llama.cpp executable and already downloaded weights."""
import argparse,hashlib,http.client,json,pathlib,socket,subprocess,tempfile,time
from casos import make,manifest
BASE=pathlib.Path(__file__).resolve().parents[1]
def call_local(sock,path,payload=None):
    c=http.client.HTTPConnection("localhost",timeout=60)
    try:
        c.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM)
        c.sock.settimeout(60); c.sock.connect(str(sock))
        c.request("POST" if payload is not None else "GET",path,None if payload is None else json.dumps(payload).encode(),{"Content-type":"application/json"})
        r=c.getresponse(); data=r.read()
        if r.status!=200:raise RuntimeError(str(r.status)+' '+data[:155].decode(errors='ignore'))
        return json.loads(data)
    finally:c.close()
def run(args,key,cfg,rows):
    letters='ABCD' if args.followup else 'AB'
    grammar='root ::= '+' | '.join(json.dumps(k) for k in letters)
    for f in cfg['weights']:
        path=args.weights/f['filename']
        with path.open('rb') as data:
            if f['size']!=path.stat().st_size or f['sha256']!=hashlib.file_digest(data,'sha256').hexdigest():raise ValueError(str(path))
    gguf=args.weights/cfg['weights'][0]['filename']
    with tempfile.TemporaryDirectory(prefix='qw-') as tmp:
        sock=pathlib.Path(tmp)/'eval.sock'
        cmd=[args.exe,'--offline','--no-ui','--no-ui-mcp-proxy','--host',str(sock),'-t','3','-tb','4',
             '-c','4096','-np','1','-ngl',str(args.layers),'-m',str(gguf)]
        print(key,'starting server',flush=True)
        proc=subprocess.Popen(cmd,stdin=subprocess.DEVNULL)
        try:
            for _ in range(180):
                if proc.poll() is not None:raise RuntimeError('server exited early')
                try:
                    if call_local(sock,'/health')['status']=='ok':break
                except (OSError,RuntimeError):pass
                time.sleep(0.5)
            else:raise TimeoutError("Server not ready")
            out=args.out/f'{key}.jsonl'
            with out.open('x',encoding='utf8') as f:
                for i,a in enumerate(rows,1):
                    ids=call_local(sock,'/tokenize',dict(content=a['prompt'],add_special=False,parse_special=True))['tokens']
                    if len(ids)>4000 or ids.count(151644)!=3 or ids.count(151645)!=2:raise ValueError("ChatML boundaries")
                    r=call_local(sock,'/completion',dict(prompt=ids,grammar=grammar,n_predict=1,
                              temperature=0,seed=2812,cache_prompt=False,stream=False))
                    if r['content'] not in tuple(letters) or r['tokens_predicted']!=1 or r['truncated'] or r['tokens_evaluated']!=len(ids):
                        raise ValueError(repr({k:r.get(k) for k in ['content','tokens_evaluated','tokens_predicted','truncated']}))
                    rec=dict(id=a['id'],sha256=a['sha256'],model=key,answer=r['content'],tokens=len(ids),generated=1)
                    f.write(json.dumps(rec,separators=(',',':'))+'\n');f.flush()
                    if i%48==0 or i==1:print(key,i,time.strftime('%H:%M:%S',time.gmtime()),flush=True)
                    time.sleep(.018)
        finally:
            proc.terminate()
            try:proc.wait(12)
            except subprocess.TimeoutExpired:
                proc.kill();proc.wait()
def main():
    p=argparse.ArgumentParser()
    p.add_argument('exe');p.add_argument('weights',type=pathlib.Path);p.add_argument('out',type=pathlib.Path)
    p.add_argument('--layers',type=int,default=99);p.add_argument('--model',choices=['1.5B','7B'])
    p.add_argument('--followup',action='store_true')
    p.add_argument('--paraphrase',action='store_true')
    args=p.parse_args();args.out.mkdir(exist_ok=True,parents=True)
    models=json.loads((BASE/'metodo/modelos.json').read_text())
    if args.paraphrase:
        from parafrasis import make_para
        args.followup=True
        rows=make_para()
    elif args.followup:
        from respuesta import make_followup
        rows=make_followup()
    else:rows=make()
    saved='metodo/respuestas.tsv' if args.followup else 'metodo/prompts.tsv'
    if args.paraphrase:saved='metodo/parafrasis.tsv'
    if manifest(rows)!=(BASE/saved).read_text():raise ValueError('Prompt drift')
    for key,cfg in models.items():
        if args.model and args.model!=key:continue
        run(args,key,cfg,rows)
if __name__=='__main__':main()
