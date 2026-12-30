"""Comprueba los dos cortes completos sin acceso a red ni acceso al repositorio del usuario."""
import sys,subprocess,pathlib
root=pathlib.Path(__file__).resolve().parent
if not __debug__:raise SystemExit('Se requieren aserciones de Python.')
if len(sys.argv)!=1:raise SystemExit('Uso: python3 -B verificar.py')
for file in ('laboratorio/verificar.py','contrato/verificar.py'):
    print('Comprobando',file,flush=True)
    subprocess.run([sys.executable,'-B',file],cwd=root,check=True)
print('OK. Se reprodujeron los dos cortes, 42 + 4 archivos y 19 + 13 controles.')

