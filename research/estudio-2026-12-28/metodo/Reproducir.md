# Reproducción y auditoría

**Corte del 28 de diciembre de 2026, UTC.** Ejecuta los comandos desde la carpeta que contiene `LEEME.md`. Los archivos de la entrega son entradas de referencia. Escribe las nuevas salidas en otra carpeta. El ejemplo asume una terminal de Linux.

## 1. Probar lo esencial sin red

Requiere Git moderno con `git write-tree` y `git init --initial-branch`, Node que admita módulos ES, encadenamiento opcional y `node:assert/strict`, y para el verificador Python 3.11 o posterior sin el modo optimizado. Se probó con Git 2.56.1, Node 26.13.1 y CPython 3.14.10. Para otras versiones conviene guardar la versión concreta junto a la salida. No hay que ejecutar `npm install`.

```sh
sha256sum --check --quiet SHA256SUMS
node laboratorio/demo.mjs --minimo
node laboratorio/demo.mjs
node laboratorio/historias.mjs
node laboratorio/limite.mjs
python3 -B laboratorio/verificar.py
```

El último comando verifica las huellas y vuelve a calcular 42 archivos a partir de las entradas guardadas. Comprueba también que se puede regenerar cada texto de clasificación y que la réplica coincide. Crea ejemplos de Git bajo el directorio temporal del sistema, con identidad de prueba, directorio personal temporal, configuración global vacía, sin remotos y con una única compra ficticia como contenido del repositorio. El código ejecutado en el hook pertenece al laboratorio. No se evalúan los comandos incluidos en las trayectorias públicas. Las salidas binarias completas, los propios modelos y las publicaciones de terceros no se distribuyen.

### Qué significa la prueba

- `historias.mjs` enumera historias y contrasta una decisión calculada hacia delante con un oráculo que lee hacia atrás. El reinicio se modela mediante serialización. Los escenarios de Git sí cruzan procesos separados.
- El [par mínimo](11-minimo.md) se ejecuta con `demo.mjs --minimo`. `--minimo --json` agrega los identificadores del contenido y los eventos previos. Produce [seis observaciones separadas](../resultados/minimo.json). La aplicación en ambos casos contiene la misma compra y una nota adicional en el árbol final. La prueba correcta se hizo antes o después de preparar la nota.
- `demo.mjs --json` intenta 70 commits locales. Cada vez parte de una rama sin commit. Git llama de forma síncrona al proceso de `pre.mjs`. Se comprueba por separado si existe un árbol en el nuevo commit. `prueba.mjs` lee el contenido del árbol preparado y compara el total de una compra con unidades por precio. Una segunda suite limita además el total a 25.
- En la simulación de un resultado tardío se elige explícitamente el orden de eventos. No se ha hecho una prueba de carga concurrente. El modo `receipt` usa evidencia previa. `retest` puede crear evidencia nueva en el intento, siempre que no haya una prueba pendiente.
- `limite.mjs` repite el comportamiento de alerta y el de parada ante la segunda coincidencia. Cuenta las solicitudes, aun si la acción se rechaza. La última respuesta puede completar el trabajo dentro del cupo.
- `contrapruebas.py` ejecuta el caso original, modifica un único punto en otra copia, exige el motivo de fallo previsto y vuelve a correr el original. Los 19 detalles quedan en [controles.csv](../resultados/controles.csv).
- El verificador no recalcula tiempos absolutos ni infiere nuevas letras con los modelos. Recalcula sus tablas a partir de las observaciones crudas. Los archivos de texto pueden contener una marca inicial UTF-8 para hojas de cálculo. En Python se leen con `encoding="utf-8-sig"`.

## 2. Volver a tomar tiempos

```sh
OUT=$(mktemp -d)
printf '%s\n' "$OUT"
node laboratorio/tiempo.mjs 1 > "$OUT/tiempo-1.jsonl"
node laboratorio/tiempo.mjs 2 > "$OUT/tiempo-2.jsonl"
PYTHONPATH=laboratorio python3 -B - "$OUT" <<'PY'
from pathlib import Path
import sys
import tiempos
d = Path(sys.argv[1])
tiempos.recompute(d, d)
PY
```

En cada ronda se realizan también dos ensayos inválidos, dos bloques de calentamiento y 30 bloques medidos de cuatro condiciones. El momento inicial y el final se toman con `process.hrtime.bigint()` en el proceso que lanza Git. Las diferencias se emparejan dentro de cada bloque antes de calcular medianas. Para el percentil p se interpola entre las dos posiciones que delimitan (n − 1) p en la serie ordenada desde cero. Se incluyen en el costo de las dos comprobaciones el arranque de Node y el registro de la decisión. No se contabiliza al tomar tiempos la prueba previa que produce el recibo. Guardar el estado de energía del equipo y la carga de otros trabajos si se desea comparar equipos.

## 3. Volver a obtener las trayectorias públicas

Esta sección sí descarga archivos. Se utilizó `requests` 2.34.2 como única dependencia adicional para la adquisición. El caché contendrá material público externo. No publiques ese directorio con tus resultados. Extraemos igualdad de campos y no el contenido de las conversaciones.

```sh
OUT=$(mktemp -d)
printf '%s\n' "$OUT"
python3 -B laboratorio/obtener.py "$OUT/archivos" "$OUT/externo" --workers 3
cmp resultados/externo/igualdades.jsonl "$OUT/externo/igualdades.jsonl"
cmp resultados/externo/series.json "$OUT/externo/series.json"
node laboratorio/cruzar.mjs "$OUT/archivos"
PYTHONPATH=laboratorio python3 -B - "$OUT" <<'PY'
from pathlib import Path
import sys, trayectorias, sensibilidad
p = Path(sys.argv[1])
trayectorias.analyze(p / "externo", p / "calculo")
sensibilidad.analyze(p / "calculo", p / "calculo")
PY
```

`series.json` conserva la revisión de las cuatro inscripciones, direcciones de origen, huellas de los metadatos y de las listas de resolución, e identificadores resueltos. Cada fila en `igualdades.jsonl` identifica el intento, número de bytes, huella del original y una secuencia de ternas. Los enteros positivos se asignan en orden de aparición. Un 2 en la columna acción y un 2 en observación no significan lo mismo. La igualdad solo vale en la misma columna y trayectoria. Cero indica un campo ausente o vacío. El cruce independiente en Node vuelve a abrir los archivos originales y compara sus campos por pares, sin usar los códigos reducidos como entrada del detector.

Las claves O, G, S y F son respectivamente las entregas de Claude 3 Opus y GPT-4 de abril, Claude 3.5 Sonnet de junio y GPT-4o de julio de 2024 con SWE-agent. La fecha describe la inscripción. Los archivos pudieron trasladarse después. Se conservó la ausencia de 33 combinaciones. Una diferencia futura de huella exige revisar el objeto o usar una nueva edición del estudio.

## 4. Reconstruir el caso industrial

```sh
OUT=$(mktemp -d)
curl --fail --location 'https://arxiv.org/src/2611.18571v1' --output "$OUT/C.tar.gz"
python3 -B laboratorio/caso.py "$OUT/prueba" --archive "$OUT/C.tar.gz"
cmp resultados/caso/eventos.csv "$OUT/prueba/eventos.csv"
cmp resultados/caso/vigencia.csv "$OUT/prueba/vigencia.csv"
```

El lector comprueba la huella de la fuente antes de leer las dos tablas del archivo sin descomprimir el resto. Los tres intervalos se obtienen restando marcas UTC. Las decisiones derivadas no usan la frase interpretativa de la publicación. Esta reconstrucción no permite certificar la integridad del sistema privado de origen.

## 5. Volver a pedir las decisiones a los modelos

Solo se necesitan los pesos para generar respuestas nuevas. Sus repositorios, revisiones exactas, nombres y huellas están en [modelos.json](modelos.json). Descarga los tres archivos de los repositorios oficiales de Hugging Face si vas a repetir la inferencia. Los dos fragmentos de 7B deben quedar juntos. El programa verifica las huellas. Los archivos suman aproximadamente 5.8 GB. Para ver los textos de las preguntas sin descargar pesos, ejecuta

```sh
PYTHONPATH=laboratorio python3 -B - <<'PY'
from casos import make
from respuesta import make_followup
from parafrasis import make_para
for rows in (make(), make_followup(), make_para()):
    print(rows[0]["id"])
    print(rows[0]["prompt"])
PY
```

La máquina de medición usó Linux x86-64, Intel Core i7-14700F y NVIDIA GeForce RTX 4070 SUPER. Se utilizó el ejecutable local `llama-server` distribuido con Ollama 0.40.19, compilación `52f6e0247`, con aceleración CUDA. El servidor vivió en un socket Unix temporal, sin herramientas ni llamadas de red. Se usaron tres hilos, cuatro de lote, contexto de 4,096 tokens, una ranura, gramática de letras, temperatura cero y una sola predicción por texto. Los 576 textos del bloque 3 y los 384 de cada bloque 6 y 7 se fijaron antes de observar las salidas de su bloque.

```sh
OUT=$(mktemp -d)
printf '%s\n' "$OUT"
# Indica las rutas locales de tu instalación y de los pesos verificados.
EXE=/ruta/a/llama-server
PESOS=/ruta/a/pesos
python3 -B laboratorio/inferencia.py "$EXE" "$PESOS" "$OUT/modelos"
python3 -B laboratorio/inferencia.py "$EXE" "$PESOS" "$OUT/recuperacion" --followup
python3 -B laboratorio/inferencia.py "$EXE" "$PESOS" "$OUT/parafrasis" --paraphrase
PYTHONPATH=laboratorio python3 -B - "$OUT" <<'PY'
from pathlib import Path
import sys, decisiones, recuperacion
p = Path(sys.argv[1])
decisiones.analyze(p / "modelos", p / "modelos")
for s in ("recuperacion", "parafrasis"):
    recuperacion.compute(p / s, p / s, s == "parafrasis")
PY
```

En el equipo de referencia se usaron `GGML_BACKEND_PATH=/usr/lib/ollama/cuda_v13/libggml-cuda.so` y `LD_LIBRARY_PATH=/usr/lib/ollama:/usr/lib/ollama/cuda_v13` solo para esos procesos. Los arreglos de tokens se enviaron ya tokenizados con los delimitadores ChatML. Se comprobó que cada entrada tuviera tres inicios y dos cierres de mensaje y que no se truncara. La opción `--layers 0` permite otro contexto de cómputo con CPU. Hardware, plantilla y versión del servidor pueden afectar los resultados. Se debe comparar tanto el identificador y la huella del texto como la respuesta emitida.

## 6. Búsqueda y trazabilidad

La [búsqueda](04-busqueda.md) combina un carril dirigido y una muestra acotada de la API de arXiv. Para repetir la segunda se puede ejecutar `python3 -B laboratorio/arxiv.py "$OUT/indice"` en una carpeta nueva. Usa `requests`, respeta el intervalo entre consultas y se detiene ante un error. `indice.py` conserva las cuatro expresiones y el intento inicial con OpenAlex. Los títulos y el orden devueltos pueden cambiar. Se guardaron cuatro respuestas reducidas y las [60 decisiones de selección](../fuentes/cribado.csv). Las fichas identifican localizadores, tipo, contribución y limitación de cada referencia.

Las familias de búsqueda dirigida incluyeron `execution monitoring enforceable policies`, `finite-memory register automata`, `temporal constraints LLM agents`, `coding agents state-bound evidence`, `stuck repeated action observation`, `coding agents early stopping SWE-bench`, `AGENTS.md context files cost`, `instruction adherence position`, `tool hooks before after` y el nombre de cada cliente. Se contrastó la propuesta profesional de Doctrine-Driven Development con la evidencia académica por separado. Se acudió a artículos originales, fuentes de datos, documentación del proveedor y repositorios de versiones concretas. Los títulos que varían entre congreso y manuscrito se identifican por autor y DOI. No se evaluó la literatura por el número de menciones.

Los registros con hora comprueban el orden local declarado y permiten identificar los insumos que se fijaron. No son un prerregistro público ni un sello temporal independiente. Las versiones iniciales de los protocolos que luego crecieron se preservan en `historial` y sus huellas se comprueban. El archivo raíz `SHA256SUMS` detecta cambios accidentales. La lista no sirve como firma de autoría.

## 7. Ciclo de decisiones

[El protocolo 9](09-ciclo.md) usa las mismas dos instalaciones de modelo únicamente para clasificar 1,248 entradas por modelo. `ciclo.py` genera todos los textos antes de pedir letras. El identificador de una consulta en `recorridos.csv` permite volver a representar el texto a partir del generador. Por ejemplo, desde la raíz del paquete

```sh
PRIMERA=$(head -n 1 metodo/ciclo.tsv | cut -f1)
python3 -B laboratorio/ciclo.py --show "$PRIMERA"
OUT=$(mktemp -d)
PYTHONPATH=laboratorio python3 -B - "$OUT" <<'PY'
from pathlib import Path
import serie, horizonte, sys
src, dst = Path('resultados/ciclo'), Path(sys.argv[1])
serie.compute(src, dst)
horizonte.analyze(src, dst)
PY
```

Este comando sí realiza el contraste de las secuencias en Git. Para obtener nuevas letras locales en los mismos dos modelos con las variables `EXE` y `PESOS` de la sección 5, en otra carpeta vacía

```sh
OUT=$(mktemp -d)
python3 -B laboratorio/ciclo.py --infer "$EXE" "$PESOS" "$OUT"
python3 -B laboratorio/ciclo.py --infer "$EXE" "$PESOS" "$OUT/replica"
python3 -B laboratorio/serie.py "$OUT" "$OUT"
```

Se genera una sola letra por texto y modelo en cada pasada. El simulador recorre la tabla y reproduce el orden de las acciones. V verifica, C corrige, E solicita una entrega y H solicita ayuda. El giro 0 presenta las opciones V, C, E y H. Cada giro posterior desplaza la primera al final. La numeración de compra inicia en 0. Las condiciones de texto con las mismas acciones y política se comprueban una sola vez por compra y estado inicial en Git. La repetición en Git conserva dos identificadores de política distintos para la guía y el recibo aunque ambos usen el mismo comprobante. La regla convencional de 24 casos participa en esta deduplicación. Los costos de tokens de la simulación cuentan de nuevo el texto cada vez que lo necesitaría una llamada sin caché. La generación real de la tabla se hizo una sola vez más su réplica.

## 8. Incidencias, decisiones posteriores y límites de reproducción

- La búsqueda dirigida precedió al muestreo acotado. El primer intento con OpenAlex encontró un límite de solicitudes. Se conservó el cambio de índice y se usó la muestra de arXiv para el recuento. La segunda lectura de trayectorias en Node y las extensiones por ventana y tarea sirven como comprobaciones. Las comparaciones exploratorias no se presentan como ensayos confirmatorios.
- En Git se corrigió el resultado esperado de una prueba interrumpida para la alternativa que **vuelve a comprobar**. Con una prueba nueva válida y ninguna pendiente puede admitir. Las políticas con requisito de vigencia rechazan mientras quede una prueba pendiente. El caso de fallo inducido para una revisión distinta activó primero una edición visible. Se separaron dos controles para distinguir la falta de comparación de la detección de un cambio externo.
- La primera implementación de tiempos no probaba que el proceso de solo arranque hubiera corrido. Se exigió una señal escrita por ese proceso y evidencia de la decisión en las otras dos condiciones. Las dos rondas conservadas se volvieron a tomar completas.
- Hubo un intento inicial de inferencia que no produjo respuestas por un conflicto de nombres. Se interrumpió un arranque en CPU tras 13 respuestas antes de examinar su contenido. Se excluyeron. Se compararon series completas nuevas con CUDA. Tras ampliar el generador a cuatro letras se comprobó que la clasificación binaria se mantenía. Las repeticiones exactas permiten verificar estabilidad dentro de un entorno y no amplían la muestra.
- Los estudios de respuesta tras rechazo, de paráfrasis y del ciclo se diseñaron después de resultados anteriores. La paráfrasis repite deliberadamente dos condiciones idénticas de control. En el bloque 9 se fijaron los textos y la función de transición antes de inferir. El código de tabulación y una sensibilidad de horizonte quedaron identificados después del inicio y antes de leer los resultados agregados. Se preserva la distinción entre análisis y medición.
- La adquisición de datos corresponde a los artefactos y revisiones identificados. Repetir el procesamiento local valida el análisis condicionado a las entradas distribuidas. Repetir la adquisición o ejecutar modelos distintos constituye una comprobación separada.


## 9. Mensajes ante una acción sin cambio

El [protocolo 10](10-progreso.md) se diseñó a partir de los resultados del bloque 9 y antes de generar las nuevas tablas de letras. Codifica los mensajes posteriores a una corrección o verificación que no cambia ni la compra ni su resultado. Cada lote mantiene los seis estados, cuatro compras y cuatro órdenes de menú. El primer lote recupera los controles del bloque 9.

Para comprobar las rutas y repetir en Git la parte distinta de cada una

```sh
OUT=$(mktemp -d)
python3 -B laboratorio/comparar.py resultados/progreso "$OUT"
cmp resultados/progreso/resumen.csv "$OUT/resumen.csv"
```

Para pedir nuevamente las dos series de letras, con las mismas variables de la sección 5

```sh
OUT=$(mktemp -d)
python3 -B laboratorio/progreso.py --infer "$EXE" "$PESOS" "$OUT"
python3 -B laboratorio/progreso.py --infer "$EXE" "$PESOS" "$OUT/replica"
python3 -B laboratorio/comparar.py "$OUT" "$OUT"
```

La comparación comprueba las coincidencias con las tablas originales del ciclo. Si se cambia el modelo, hay que conservar el resultado como un estudio distinto y emparejarlo con su propio control. Los textos se obtienen con `progreso.py --show IDENTIFICADOR`. Para repetir las secuencias en Git, `comparar.py` crea una copia temporal del lector anterior y extiende exclusivamente la lista literal de compras con los cuatro tríos de números fijados. El verificador comprueba los datos de ambos lotes. El control `misread-repair` confirma que una corrección que sí modifica el candidato no se toma por ausencia de cambios.


## 10. Segundo corte y comprobación conjunta

Se incorporó el [contrato de la 5-tupla](../fuentes/contrato-5-tupla.md) en un anexo independiente. Se conservan dos cálculos con cobertura diferente. El verificador del primer laboratorio anterior reconstruye 42 archivos y comprueba 19 controles. El de la segunda etapa agrega cuatro archivos y 13 controles. Desde la carpeta principal, el comando siguiente incluye ambos.

```sh
python3 -B verificar.py
```

La [revisión del contrato](../contrato/Dictamen.md) indica qué se reprodujo en el extracto y qué decisiones nuevas forman parte de la alternativa. [El ensayo en Node](../contrato/ensayo.mjs) usa JavaScript ya compilado, con Node 18 o posterior para los módulos y comprobaciones principales. Se verificó con las versiones del equipo declaradas arriba. El compilador solo hace falta para `python3 -B contrato/verificar.py --compilar`, que vuelve a generar los tres archivos en una carpeta temporal y exige igualdad de bytes con los entregados. La versión usada fue TypeScript 6.0.3. No se requiere instalar un paquete npm para ejecutar el ensayo.

[Plan de contraste](12-contrato.md) · [Extensión de memoria](13-proyeccion.md) · [Tipos extraídos](../contrato/src/core/types.ts) · [Resultados completos](../resultados/contrato/ensayo.json)

