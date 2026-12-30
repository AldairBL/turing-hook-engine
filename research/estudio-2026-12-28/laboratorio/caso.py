"""Reconcile the anonymized Case C in Pang et al. with version-sensitive admission."""
from pathlib import Path
import argparse,csv,datetime as dt,hashlib,io,tarfile
from tablas import save,dump,read,BASE
SHA='7ec9094bf184a1e1b02320ed84ea61178cbac8d7b7132982a925d1b22a82c1a1'
URL='https://arxiv.org/src/2611.18571v1'
LEX={'plan_persisted':'plan','plan_approval_rejected':'rechazo_plan','plan_approval_accepted':'permiso_plan',
     'implementation_committed':'revision','review_record_created':'abrir_revision','review_completed':'revisada',
     'test_lock_issued':'reserva','test_approval_accepted':'permiso_prueba','test_runtime_verified':'servicio_verificado',
     'new_revision_committed':'revision','replacement_preview_created':'vista','current_merge_evidence_rejected':'sin_evidencia_actual',
     'human_controlled_merge':'fusion_humana'}
def extract(path,out):
    buf=path.read_bytes()
    if hashlib.sha256(buf).hexdigest()!=SHA:raise ValueError('Different arXiv archive')
    with tarfile.open(fileobj=io.BytesIO(buf),mode='r:gz') as tar:
        def table(filename):
            record=tar.getmember('data/'+filename+'.csv')
            assert record.isfile() and record.size<50000
            return list(csv.DictReader(io.StringIO(tar.extractfile(record).read().decode('utf8'))))
        raw=table('sanitized-events')
        totals={x['metric']:int(x['value']) for x in table('aggregate-evidence')}
    assert sum(totals[k+'_markers'] for k in ('plan','status','review_ledger','test_lock','test_evidence'))==totals['marker_instances']
    assert totals['test_release_candidates']==totals['stopped_test_releases']+totals['verified_test_releases']
    seq=[]
    assert len(raw)==13
    for j,x in enumerate(raw):
        assert x['case_id']=='C' and int(x['event_order'])==j+1
        if j:assert x['state_before']==raw[j-1]['state_after']
        seq.append(dict(paso=j+1,utc=x['timestamp_utc'],evento=LEX[x['event_type']],version=x['artifact_version'],
          humano=int(x['actor_class']=='human'),contraste={'prior_evidence_stale':'obsoleta','stopped':'parada',
          'human_completed':'cierre_humano','test_authorized':'aprobada','test_verified':'verificada'}.get(x['state_after'],'')))
    save(out/'eventos.csv',seq)
    dump(out/'agregados.json',dict(marcadores=totals['marker_instances'],asuntos=totals['unique_work_items'],
      candidatas=totals['test_release_candidates'],pruebas_verificadas=totals['verified_test_releases'],detenidas=totals['stopped_test_releases']))
def project(seq):
    target=permit=verified=None;events=[]
    for e in seq:
        action=e['evento'];version=e['version']
        if action=='revision':target=version
        if action=='permiso_prueba':permit=version
        if action=='servicio_verificado':verified=version
        events.append(dict(paso=int(e['paso']),objetivo=target or '',permiso=permit or '',prueba=verified or '',
            permiso_general=int(bool(permit)),permiso_vigente=int(bool(permit and target==permit)),
            prueba_vigente=int(bool(verified and verified==target))))
    return events
def check(seq,out=None):
    times=[dt.datetime.fromisoformat(r['utc'].replace('Z','+00:00')) for r in seq]
    assert times==sorted(times) and len(set(times))==len(times)==13,'chronology'
    events=project(seq)
    assert events[7]['permiso_vigente']==1 and seq[7]['contraste']=='aprobada'
    assert events[8]['prueba_vigente']==1 and seq[8]['contraste']=='verificada'
    assert events[9]['permiso_general'] and not events[9]['permiso_vigente'] and not events[9]['prueba_vigente'],'version-drift'
    assert seq[9]['contraste']=='obsoleta' and seq[11]['contraste']=='parada' and seq[12]['contraste']=='cierre_humano'
    assert all(not r['permiso_vigente'] and not r['prueba_vigente'] for r in events[9:])
    altered=[dict(r) for r in seq];altered[9]['version']=altered[8]['version']
    z=project(altered)
    assert z[9]['permiso_vigente'] and z[9]['prueba_vigente'],'control-same-object'
    if out:
        save(out/'vigencia.csv',events)
        dump(out/'tiempos.json',dict(verificacion_a_cambio_s=int((times[9]-times[8]).total_seconds()),
          cambio_a_parada_s=int((times[11]-times[9]).total_seconds()),parada_a_cierre_s=int((times[12]-times[11]).total_seconds())))
    print('Case C, version drift and unchanged-version control verified')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path,nargs='?');p.add_argument('--archive',type=Path)
    a=p.parse_args();inp=BASE/'resultados/caso'
    if a.archive:
        if not a.out:raise SystemExit('provide output directory')
        inp=a.out;extract(a.archive,inp)
    check(read(inp/'eventos.csv'),a.out)
