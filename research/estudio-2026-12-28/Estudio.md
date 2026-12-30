# ¿Qué puede garantizar un motor de hooks para agentes de programación?

**Turing Hook Engine · Estudio de viabilidad y experimento reproducible · 28 de diciembre de 2026**

[Panel](index.html) · [Síntesis en PDF](output/pdf/Turing-Hook-Engine.pdf) · [Objetivo recibido](fuentes/objetivo-original.md) · [Referencias comentadas](fuentes/Referencias.md) · [Reproducción](metodo/Reproducir.md)

## Qué cambió al recibir el contrato

El [contrato de la 5-tupla](fuentes/contrato-5-tupla.md) llegó después del primer corte. El [dictamen técnico y su laboratorio](contrato/Dictamen.md) forman la segunda parte de este estudio. La propuesta sí conserva la cinta y el cabezal en la señal de repetición y cuenta intentos denegados. El análisis de trayectorias históricas de la sección 5 mide señales más simples y no evalúa directamente ese detector.

La nueva evidencia cambia la prioridad de implementación. **La última regla de la tabla del autor pasa a `DONE` antes de que Git conteste.** En el [ensayo de Git](resultados/contrato/git.csv) se reprodujo una parada con éxito sin commit. Una fase intermedia `COMMITTING` permitió distinguir permiso, fallo y confirmación. Este hallazgo se refiere a las siete filas proporcionadas. El registro de las 134 huellas de los [insumos y resultados iniciales](metodo/corte-inicial.txt) permite comprobar que no se reescribieron esas mediciones al conocer el nuevo documento.

## Resumen del primer corte

Una prueba confirma que una factura suma 30. Después alguien modifica el contenido que se va a entregar y ahora la factura declara 99. El agente recuerda perfectamente que la prueba pasó. ¿Qué se necesita para impedir que ese recuerdo autorice la entrega de la segunda factura?

**La primera pieza que recomiendo construir es una comprobación de evidencia vigente en el punto de entrega.** Puede volver a probar el candidato o exigir un comprobante que identifique al menos qué contenido pasó qué prueba. Tiene que conservar el derecho a decir «todavía no lo sé» y permitir una salida útil. Este resultado reduce el primer experimento a una operación, un criterio y una observación independiente.

Realizamos una revisión de alcance, enumeramos historias acotadas, intentamos commits locales, reconstruimos un caso industrial publicado, analizamos 1,167 trayectorias públicas y medimos elecciones de dos modelos locales. El prototipo con comprobante acertó en los 14 escenarios de Git. Una bandera que olvidaba el permiso al observar una edición falló en cuatro. Repetir la prueba al entregar también acertó siguiendo su propio criterio y pudo autorizar cuatro casos adicionales porque produjo evidencia nueva.

De 213 trayectorias resueltas en SWE-bench Lite, 66 repitieron una acción y su observación antes del final. En un ejercicio binario, al insertar la regla en la mitad de un texto con notas operativas, los dos modelos concedieron más permisos indebidos que con la regla breve. En una prueba posterior, copiar el nombre de la acción correcta en el mensaje produjo resultados mucho mejores que parafrasearla. Los modelos también copiaron recomendaciones erróneas.

En el simulador de cinco pasos, con la regla breve en 7B, el veto bajó de cuatro a cero las entregas indebidas, pero se mantuvieron 22 entregas íntegras sobre 96 presentaciones. Informar que nada cambió tampoco superó al aviso de registro. Una regla convencional que ya conocía el procedimiento completó las 24 situaciones distintas. El mejor primer uso del motor parece ser ejecutar transiciones conocidas y medir por separado si se logra terminar.

La evidencia justifica probar un monitor pequeño. Falta demostrar que supere a un control nativo en costo por tarea terminada, que cumpla la misma política en dos clientes reales y que sus intervenciones ayuden a recuperarse de un fallo. No se puede concluir que detecte todos los bucles ni que ahorre dinero en un producto real.

## 1. Qué se evaluó

El [Markdown de origen](fuentes/objetivo-original.md) propone una CLI de npm que gobierne agentes externos con transiciones deterministas, una cinta persistente, señales antes y después de las herramientas y un límite de pasos. Presenta cuatro expectativas. Esta evaluación distingue entre una idea de producto, una propiedad lógica y una predicción sobre resultados empíricos.

| Propuesta | Pregunta comprobable | Dictamen para el diseño |
|---|---|---|
| Sustituir parte del contexto escrito | ¿Se reduce el error al acortar el texto sin perder tareas correctas? | Apoyo local para una decisión acotada. El costo completo queda abierto. |
| Evitar acciones fuera de orden | ¿Puede llegar a Git una revisión sin prueba vigente? | Es viable impedirlo en el flujo mediado del laboratorio. La cobertura de otros flujos queda abierta. |
| Frenar repeticiones | ¿Una repetición identifica necesariamente una ejecución que no terminará? | La regla de repetición observada marca también casos resueltos. El presupuesto sí pone un límite al ciclo que lo respeta. |
| Portar el mismo control a varios asistentes | ¿Los clientes impiden y registran el mismo efecto ante los mismos hechos? | Hay puntos de extensión útiles. La equivalencia de comportamiento entre clientes sigue sin demostrarse. |

**Posición de la revisión.** La idea se leyó como una especificación. No se recibió una implementación de Turing Hook Engine ni un artículo propio con datos originales. El segundo Markdown especifica tipos y un extracto de reglas, estudiados en el anexo. El laboratorio incluido es una implementación independiente del supuesto central. Las mediciones obtenidas aquí describen ese laboratorio y los conjuntos identificados. La investigación no fue sometida a arbitraje académico externo.

### El papel de Doctrine-Driven Development

Se aplicó el proceso de descubrimiento de [Doctrine-Driven Development, D³](https://github.com/governed-software/doctrine-driven-development/blob/f290d8181cf7806ffe6e75e3ceb3efe3a32d9e67/README.md) como disciplina de trabajo. Primero se pregunta qué observación cambiaría el orden de construcción, después se busca un ejemplo que pueda refutar la creencia y se comprueba que la prueba detecte un defecto inducido. Su condición de metodología profesional se distingue del respaldo científico a cada resultado.

El cambio de decisión que produjo en esta investigación fue concreto. Antes de comprometerse con una máquina general, cuatro integraciones o la forma de la cinta, se probó si la identidad de lo verificado cambiaba una decisión observable. La respuesta fue afirmativa. Se encontró también una alternativa más sencilla para pruebas baratas.

### Fuentes y selección

Se realizaron búsquedas dirigidas en literatura académica, documentación oficial, repositorios y datos. Para dejar una muestra auditable adicional se consultó la API de arXiv sobre aplicación de reglas, repetición, instrucciones y verificación de agentes. Cada cadena se restringió a título o resumen entre 2023 y el corte. El intento previo de una serie con OpenAlex devolvió un límite de solicitudes y quedó registrado sin mezclar resultados.

| Familia de consulta | Resultados indicados por el índice en el corte | Leídos en la muestra acotada | Seleccionados para análisis |
|---|---:|---:|---:|
| A · Reglas, restricciones y estados | 36 | 15 | 6 |
| B · Repetición y parada | 452 | 15 | 5 |
| C · Guías e instrucciones | 26 | 15 | 6 |
| D · Trayectorias y verificación | 177 | 15 | 4 |

Los conteos de resultados del índice pueden solaparse. Los 60 registros examinados eran distintos por identificador base. Se seleccionaron 21, se conservaron 25 como contexto y 14 quedaron fuera. Se añadieron ocho artículos de búsqueda dirigida, siete fuentes de fundamento y 23 fichas de método, datos, documentación o producto. Las 59 fichas incluyen materiales relacionados que no son observaciones independientes. Cada una indica su utilidad y su límite.

Es una selección orientada a decisiones con una persona o asistente responsable del cribado, sin segundo evaluador independiente. Hay sesgo de idioma, índice y orden de relevancia. Se consultaron los apartados relevantes de los trabajos seleccionados y se identificaron por separado las sedes confirmadas y los manuscritos. No se hizo un metaanálisis. Los diseños, desenlaces y unidades son heterogéneos. Un antecedente de producto acredita que existe una propuesta parecida, sin demostrar su eficacia.

[Consulta A](fuentes/indice/A.json) · [B](fuentes/indice/B.json) · [C](fuentes/indice/C.json) · [D](fuentes/indice/D.json) · [Cribado completo](fuentes/cribado.csv) · [Registro de fuentes, localizadores y huellas](fuentes/referencias.csv) · [Criterios](metodo/04-busqueda.md)

## 2. El antecedente que más cambia la implementación

[Schneider, 2000](https://doi.org/10.1145/353323.353382) estudió qué políticas pueden imponerse mediante vigilancia de la ejecución. [Alpern y Schneider, 1985](https://doi.org/10.1016/0020-0190(85)90056-0) distinguieron impedir sucesos indebidos de lograr que finalmente ocurra algo deseado. Son dos exigencias que este motor debe medir por separado. Un programa que bloquea todo impide entregas indebidas y también imposibilita entregar trabajo bueno.

En agentes, [AgentSpec, ICSE 2026](https://doi.org/10.1145/3744916.3764546) implementa reglas sobre eventos, condiciones y respuestas. [Agent-C](https://arxiv.org/abs/2512.23738) aborda secuencias de acciones al restringir la generación. [VIGIL](https://arxiv.org/abs/2606.26524) relaciona sucesos y argumentos. Cambian tanto el lugar donde intervienen como las propiedades estudiadas.

El antecedente experimental más cercano al control de procedimientos es [Sun y colegas, tabla 1](https://arxiv.org/pdf/2611.10884v1#page=6). En lotes de 200 cuentas de SOP-Bench, Haiku 4.5 promedió 48.4 decisiones correctas que respetaron el procedimiento con recordatorios en ciclo y 139.2 con una máquina de estados externa. Se compararon ocho semillas. Los resultados variaron entre modelos. Con Sonnet, el contraste con recordatorios dependió de una semilla y el estudio describe una predicción refutada. Son decisiones sobre cuentas. La cifra no estima entregas correctas en Git.

El antecedente más cercano a la **vigencia** es [Gao, Yang y Yang, AgenticDev 2026](https://doi.org/10.1145/3843282.3844438). Desde estados inicialmente correctos, una réplica de reparación registró daño posterior en 34 de 135 ramas con trazas anteriores y 4 de 135 con trazas actuales. La diferencia de 22.2 puntos se obtuvo en las condiciones del artículo. Sus ensayos en repositorios fueron más heterogéneos. La [versión 0.1.1 de StateSeal](https://github.com/hellogxp/stateseal/blob/9759dda43d79364732827024c40f71c53008a81c/README.md) vincula la decisión a un candidato y evidencia. El [artículo, pp. 10-11](https://arxiv.org/pdf/2607.24604v3#page=10) especifica que retiene internamente el material de reconstrucción numérica. Aquí se reconstruyó otro caso abierto y se formuló una comprobación propia en Git.

También existen [Statewright](https://github.com/statewright/statewright/blob/714e8209db36aa60652cf42683111db247c4e9e5/README.md), con flujos por fases e integraciones, [Agent Done or Not](https://github.com/mohamedzhioua/agent-done-or-not/blob/a598ca503d14f861815c4e818dfbad650bbf9474/README.md), que pide evidencia antes de finalizar, y [pre-commit](https://pre-commit.com/), para validar contenido preparado. Son comparadores que conviene intentar adoptar. Esta revisión no establece una prioridad histórica del nombre, invención o producto.

**Hipótesis de aporte propio.** Una misma política pequeña, reutilizable entre clientes, podría aceptar exactamente el mismo conjunto de candidatos que una verificación nativa, mantener un rastro comprensible y reducir el trabajo repetido. Se puede refutar tanto por resultados incorrectos como por mayor costo de integración o ausencia de un beneficio que justifique mantenerla.

## 3. Qué clase de máquina se necesita

Una regla determinista responde igual ante los mismos hechos y la misma versión de la política. El modelo, los archivos externos y el resultado de las pruebas pueden variar entre llamadas. Un determinismo local no vuelve determinista a todo el sistema.

En el caso mínimo hay un verificador confiable y un único flujo. Cada modificación se observa. Un bit almacena «válido» o «sin evidencia vigente». Se inicia en cero. Un éxito lo pone en uno y un cambio o un fallo lo pone en cero. La entrega se admite únicamente al leer uno. Por inducción, si todos los cambios y resultados se observan en orden y cada verificación es atómica, ese bit coincide con la regla. Se necesitan al menos dos situaciones distinguibles porque una entrega inicial y otra después de una prueba exitosa requieren respuestas distintas. Si se repite la prueba antes de cada entrega puede prescindirse de ese permiso persistente.

Hay un límite informativo. Imagina dos historias que el monitor observa como «prueba correcta, solicitud de entrega». En una, el contenido no cambia. En la otra, alguien preparó una revisión diferente sin emitir un evento. Una función determinista con la misma observación y la misma memoria dará la misma respuesta. Una de ellas será incorrecta. Guardar más copias de los mismos hechos tampoco distingue ambas historias. Se necesita observar el candidato actual o volver a verificarlo.

### Contrato del prototipo

```text
solicitud = (árbol preparado, suite requerida)
recibo    = (árbol probado, suite ejecutada, desenlace del intento)
permitir  = hay recibo de éxito y no hay verificación pendiente
            y árbol preparado = árbol probado
            y suite requerida = suite ejecutada
```

La identidad del árbol la proporciona [git write-tree](https://git-scm.com/docs/git-write-tree). El archivo de trabajo puede ser distinto de lo preparado para el commit. La tarea se decide sobre este último. La versión de prueba es un nombre controlado en el laboratorio. En producción tendrá que representar la configuración e insumos que hacen válido el resultado. Una prueba puede ser débil, estar mal definida o reportar éxito sin ejecutar lo esperado.

Cuando hay muchos identificadores posibles, el diseño se parece a un control finito con registros de datos. [Segoufin, sección 3](https://lsv.ens-paris-saclay.fr/~demri/Segoufin06.pdf#page=3) explica los autómatas con registros. Guardar un historial en JSON no demuestra la necesidad de una máquina de Turing universal. Un resumen del estado operativo puede convivir con un historial aparte para auditoría. La persistencia debe elegirse por el problema que resuelve.

Los hooks previos deciden si admitir una solicitud. Los posteriores registran el hecho o error que ocurrió. Una observación posterior jamás impide la acción ya consumada. Si el test inicia en A y termina cuando se prepara B, el comprobante sigue siendo de A. Una llamada debe tener un identificador para que el resultado de un intento antiguo no se adjudique a otro.

[Especificación local](metodo/02-mecanismo.md) · [Transiciones](laboratorio/regla.mjs) · [Frontera real en Git](laboratorio/pre.mjs)


## 4. Qué pasó al intentar guardar cambios

### Experimento mínimo

**El mismo contenido final puede estar bien calculado y todavía no tener el permiso solicitado.** Se aisló este punto en una demostración posterior. Una compra de dos unidades a 15 suma 30. A contiene la compra. B contiene la misma compra más una nota que no interviene en la prueba. En la primera historia se prueba B. En la segunda se prueba A y otra vía añade la nota. Se intenta guardar B en ambas. Si la política requiere evidencia sobre el árbol completo, solo la primera historia cumple al inicio.

En los seis ensayos, el árbol preparado fue idéntico, con prefijo `16cde629a7`. La bandera admitió ambas historias. El comprobante admitió la primera y detuvo la segunda. Volver a probar creó una verificación vigente en las dos y permitió ambas. En una copia, omitir la igualdad entre árboles hizo fallar el ensayo en `git-receipt-prueba_en_A`. Un control que prohíba ambas también reprueba el ejercicio. La [predicción del par mínimo](metodo/11-minimo.md) y sus [seis resultados](resultados/minimo.json) se mantienen separados de los 70 intentos siguientes.

El ejemplo ejecutable vive en [demo.mjs](laboratorio/demo.mjs). Lleva este caso y su opuesto a Git. En el directorio descomprimido basta ejecutar

```sh
node laboratorio/demo.mjs --minimo
```

**Paso 1. Enumeración.** Se generaron todas las historias de longitud cero a seis y luego una solicitud de entrega. El primer universo admite edición observada, prueba aprobada, prueba fallida y reinicio. El segundo añade revisión externa y cambio de suite sin notificación. Cada modificación recibe identidad nueva. El oráculo lee hacia atrás y exige que lo último, sin contar reinicios, sea un éxito. El monitor procesa sucesos hacia delante. Si se regresa deliberadamente a un contenido anterior se requiere otra especificación. El modelo de historias no genera esa operación.

| Permisos indebidos | Solo cambios visibles, 3,643 solicitudes inválidas | Con cambios externos, 44,791 inválidas |
|---|---:|---:|
| Sin veto | 3,643 | 44,791 |
| Recordar el último resultado | 849 | 14,067 |
| Invalidar al observar una edición | 0 | 7,102 |
| Exigir el comprobante correspondiente | 0 | 0 |
| Prohibir todo | 0 | 0 |

Los primeros cuatro aceptaron las 1,818 y las 11,196 solicitudes válidas de los respectivos universos. La prohibición constante rechazó todas. El universo mayor incluye al menor. Los tamaños 5,461 y 55,987 se obtienen sumando las potencias de 4 y 6 de exponente 0 a 6, respectivamente. La enumeración da una respuesta exacta para el modelo acotado. La distribución artificial de historias impide interpretar 7,102 de 44,791 como una probabilidad para usuarios.

[Datos](resultados/historias.json) · [Enumerador y testigos](laboratorio/historias.mjs)

**Paso 2. Una consecuencia independiente.** Se intentaron 70 commits locales sobre 14 situaciones por cinco tratamientos. Se verificó la invocación del [hook de Git](https://git-scm.com/docs/githooks), la aparición de un commit y la identidad de su árbol. El código de salida del monitor solo es una de las observaciones. Para la prueba previa, cuatro solicitudes tenían evidencia vigente y diez carecían de ella.

| Tratamiento | Commits | Permisos indebidos | Rechazos indebidos |
|---|---:|---:|---:|
| Paso libre | 14 | 10 de 10 | 0 de 4 |
| Último resultado | 9 | 5 de 10 | 0 de 4 |
| Invalidar lo observado | 8 | 4 de 10 | 0 de 4 |
| Comprobante vigente | 4 | 0 de 10 | 0 de 4 |
| Verificación nueva al entregar | 8 | 0 de 6 | 0 de 8 |

La bandera falló en el cambio externo, el cambio de suite, la diferencia entre el índice y el archivo visible y una verificación de otra revisión cuyo resultado llegó después del cambio. Que el archivo en disco sea distinto del índice no siempre implica riesgo para la entrega. El caso inverso, índice correcto y probado con cambios solo en el archivo de trabajo, sí se admitió.

La última fila evalúa una política diferente. Al hacer una nueva prueba satisfactoria en el punto de entrega se pudieron guardar cuatro candidatos adicionales. Estos procedían de los casos sin prueba, edición visible, prueba interrumpida y resultado posterior de otro árbol. En cambio, mientras una verificación sigue pendiente, el laboratorio evita iniciar otra. Esta asimetría importa al comparar productos.

[Decisiones y efectos por intento](resultados/git.json) · [Prueba aritmética y regla de tope](laboratorio/prueba.mjs) · [Controles de un solo fallo](resultados/controles.csv)

### Cuánto costó el control en esta máquina

Se cronometró el commit completo en repositorios de ejemplo, bajo cuatro condiciones en dos rondas de 30 bloques cada una. Se sorteó el orden por bloque según el [protocolo de tiempos](metodo/05-latencia.md). Hubo 240 mediciones después del calentamiento.

| Mediana en milisegundos | Ronda 1 | Ronda 2 |
|---|---:|---:|
| Git sin hook | 2.82 | 2.78 |
| Con proceso Node que confirma su ejecución | 17.50 | 18.49 |
| Con comprobante | 22.43 | 22.42 |
| Con prueba nueva | 24.35 | 24.37 |
| Diferencia pareada, comprobante menos Git | 19.56 | 19.61 |
| Diferencia pareada, prueba nueva menos comprobante | 2.07 | 1.40 |

Las diferencias se calculan dentro de cada bloque y después se obtiene su mediana. Repetir fue más lento que consultar el comprobante en 23 de 30 bloques de cada ronda. Gran parte de la diferencia respecto del Git básico aparece ya al iniciar el proceso de Node. No se cobró aquí la prueba anterior que dejó el comprobante. Para una multiplicación, hacerlo todo en el punto de entrega merece ser la primera alternativa. Para una suite de minutos conviene medir el costo total de ejecutar, invalidar, almacenar y reutilizar.

[Datos por bloque](resultados/latencia/por-bloque.csv) · [Medianas y percentiles](resultados/latencia/resumen.csv)

### Contraste con una historia industrial

[Pang y colegas, caso C](https://arxiv.org/abs/2611.18571v1) publicaron una traza anonimizada que permite observar un cambio fuera del ejemplo didáctico. Sus agregados identifican 50 marcadores en 26 asuntos. Cinco revisiones alcanzaron una autorización para pruebas, tres tuvieron evidencia de ejecución y dos se detuvieron. Del [archivo del artículo](https://arxiv.org/src/2611.18571v1) se reconstruyeron los siguientes hitos de una historia de 13 eventos, usando el tipo de evento y el identificador de versión.

| Fecha y hora UTC en 2026 | Suceso | Lectura de la regla |
|---|---|---|
| 22 jul 13:52:38 | Una persona autoriza probar h0 | Permiso vigente para h0 |
| 22 jul 14:16:38 | Se verifica el servicio sobre h0 | Permiso y prueba vigentes |
| 22 jul 14:59:36 | Aparece h1 | Ambas constancias siguen hablando de h0 |
| 22 jul 15:56:34 | Se detiene el flujo | Falta evidencia actual |
| 23 jul 01:56:21 | Una persona fusiona h1 | Cierre humano separado |

El cambio ocurrió **42 minutos y 58 segundos** después de verificar el servicio. Una regla que solo recuerde la autorización seguiría diciendo que sí. La comparación de versión deja de dar permiso en el paso 10. Si se sustituye h1 por h0 en ese paso desaparece la discrepancia. La tabla no muestra una nueva autorización de prueba antes del cierre humano. Con esos registros no se puede determinar qué más se comprobó fuera del sistema.

Es una reconstrucción de datos seleccionados por los autores, con desenlace conocido al formular la comprobación. Confirma que esta distinción aparece en una historia publicada. No estima incidencia o beneficio causal, ni constituye una repetición de los ensayos de Gao.

[Eventos](resultados/caso/eventos.csv) · [Estado calculado por paso](resultados/caso/vigencia.csv) · [Criterio previo](metodo/08-caso.md)


## 5. Qué permite inferir una repetición

El nombre del proyecto sugiere una intuición útil. En un sistema cerrado, determinista y autónomo, si reaparece la **configuración completa** en dos instantes antes de terminar, el futuro también se repite. La razón es elemental. Si dos configuraciones son iguales, aplicarles la misma función produce la misma configuración siguiente. Repitiendo el argumento por inducción se obtiene una trayectoria periódica. Si una parada formara parte del segmento anterior ya habría ocurrido.

En una [máquina de Turing](https://plato.stanford.edu/entries/turing-machine/) importan el estado de control, la posición de lectura y el contenido de la cinta. En un agente también pueden variar el repositorio, procesos pendientes, el contexto del modelo, el reloj, una respuesta externa o su mecanismo de muestreo. Si la cinta incluye toda la historia y solo crece, comparar su contenido completo puede impedir que se detecte incluso una repetición inútil. Reducirla a una terna puede unir situaciones diferentes.

Hay además una distinción temporal. Antes de ejecutar una herramienta se conocen su solicitud y los hechos observados hasta entonces. Solo después se conoce **el nuevo resultado**. Si la señal lo usa, puede cambiar el paso siguiente. No puede impedir retroactivamente este. Para decidir antes de actuar hay que evaluar otra señal y medir sus errores.

El [límite general de la computabilidad](https://plato.stanford.edu/entries/computability/) impide prometer un procedimiento total que decida si cualquier programa terminará con cualquier entrada. Aun así se puede limitar un ciclo controlado. Si el presupuesto inicial es B, cada solicitud lo disminuye exactamente en uno y ninguna vía lo restaura, como máximo se admiten B solicitudes. Para imponer un tope real hay que incluir también reintentos rechazados, resolver reinicios y contabilizar ramas concurrentes. Una sola solicitud puede colgarse o costar mucho. El tiempo por llamada y los tokens requieren límites propios.

### Contraejemplo reproducible

Un servicio devuelve `WAIT` dos veces y `DONE` la tercera. Con el mismo estado observable y cuatro oportunidades, parar en la segunda respuesta impide terminar. Avisar deja que termine. En el ejemplo opuesto se cambian los argumentos en cada intento y no aparece la coincidencia. El presupuesto sí detiene la actividad. El [experimento de siete situaciones](resultados/limites.json) distingue además un fallo estable, alternancia, finalización en el último paso permitido, solicitudes denegadas y presupuesto cero. [OpenClaw](https://docs.openclaw.ai/tools/loop-detection) documenta la distinción entre umbrales y esperas previsibles.

### 1,167 intentos de programación ya observados

Para comprobar si el problema aparece fuera de un ejemplo construido, se eligieron las cuatro entregas de 2024 con SWE-agent en la [revisión fijada de SWE-bench Lite](https://github.com/SWE-bench/experiments/tree/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/lite). El [banco Lite](https://www.swebench.com/lite.html) aporta 300 problemas. Se identificaron 1,167 archivos de 1,200 combinaciones posibles, 31,852 pasos y 213 intentos que figuran como resueltos en sus respectivas entregas. Los 33 faltantes no aparecen en las listas de resueltos. Se excluyeron del denominador. Hubo 1,131 observaciones ausentes o vacías, que se ignoraron para definir parejas. Las entregas de 2025 tenían discrepancias de metadatos y se excluyeron según el [protocolo](metodo/01-trayectorias.md).

La regla principal, P2, marca la segunda aparición en cualquier punto de una acción y su observación, idénticas y no vacías, **antes del último paso**. Se conserva el espaciado del texto decodificado. Cada intento cuenta una vez. La regla S2 añade igualdad del campo de estado registrado. Ese campo aproxima parte del entorno. No permite identificar el estado interno de la máquina de la propuesta.

| Primera señal por intento | Todos los marcados de 1,167 | Marcados entre 213 resueltos | Porcentaje de resueltos con señal |
|---|---:|---:|---:|
| A2 · Segunda acción igual, antes de ejecutarla | 1,039 | 173 | 81.2 % |
| P2 · Dos pares iguales | 625 | 66 | 31.0 % |
| S2 · Dos pares y mismo estado registrado | 526 | 50 | 23.5 % |
| P3 · Tres pares iguales | 318 | 26 | 12.2 % |
| D2 · Dos pares consecutivos | 248 | 25 | 11.7 % |
| D3 · Tres pares consecutivos | 134 | 10 | 4.7 % |
| Quedan pasos después del paso 20 | 579 | 57 | 26.8 % |

**Dos preguntas, dos denominadores.** De los intentos resueltos, 66 de 213 tendrían la alarma P2. Esos 66 corresponden a 54 problemas distintos. De todas las alarmas P2, 66 de 625, o 10.56 %, aparecieron en intentos resueltos. Los otros 559 intentos marcados carecen de resolución registrada. Un intento sin resolución puede haber terminado por muchas razones distintas de un bucle.

Una de esas tareas, `astropy__astropy-14995`, aparece resuelta en la entrega O. En los pasos 3 y 10 se observa el mismo par, con distinto estado. Termina en el paso 14. En la entrega S también se resuelve y se repite el par de los pasos 31 y 33, esta vez con el mismo estado registrado. Las [coincidencias por intento](resultados/externo/coincidencias.csv) permiten localizar las trazas públicas correspondientes. El estudio no ejecuta sus comandos ni redistribuye las conversaciones.

### Cuánto depende el patrón del tiempo disponible

Las trayectorias largas ofrecen más oportunidades para repetir. Para separar parcialmente este efecto se analizó también una ventana de diez pasos solo en trayectorias con al menos once. En la tabla, la diferencia equivale al porcentaje marcado en intentos sin resolución menos el porcentaje marcado en resueltos. Los intervalos descriptivos usan los percentiles 2.5 y 97.5 de 10,000 remuestreos de problemas completos, con semilla 2812. Se mantienen juntos sus intentos.

| Oportunidad de observación | Resueltos con P2 | Otros con P2 | Diferencia en puntos | Intervalo por tarea |
|---|---:|---:|---:|---:|
| Toda la trayectoria salvo el final | 66/213 | 559/954 | 27.61 | 19.85 a 34.96 |
| Solo primeros diez pasos | 20/165 | 138/887 | 3.44 | −2.43 a 8.87 |

En las 267 tareas con las cuatro trayectorias disponibles, P2 aparece en 60 de 199 intentos resueltos. Una sensibilidad adicional compara solo problemas con ambos resultados, dando igual peso a cada problema. La diferencia es 21.67 puntos en las 90 tareas comparables de la serie completa y 7.32 en las 82 comparables de la ventana. Cambian la ventana y los casos que pueden entrar. Ninguna comparación identifica por sí misma la causa de la diferencia. En especial, el intervalo de diez pasos incluye el cero y diferencias prácticas en las dos direcciones.

**Qué decisión permite.** Reservar la coincidencia para pedir una comprobación de progreso. Si se quiere estimar el costo evitable, hay que puntuar el estado intermedio o comparar continuar, pausar y reiniciar desde estados equivalentes. Es posible que el parche ya estuviera listo. Los 66 casos no equivalen a 66 soluciones que se habrían perdido. [Yang y colegas](https://arxiv.org/abs/2611.22901v2) miden corrección intermedia. [Srinivasan y colegas](https://arxiv.org/abs/2610.35971v1) comparan estrategias con presupuesto común.

[Calidad de los archivos](resultados/externo/calidad.csv) · [Resultados por entrega y regla](resultados/externo/alertas.csv) · [Ventana](resultados/externo/ventana.csv) · [Comparación dentro de tarea](resultados/externo/emparejadas.csv) · [Segundo lector en Node](laboratorio/cruzar.mjs)


## 6. Qué pasa al cambiar el texto de una instrucción

La hipótesis de que siempre conviene acortar instrucciones mezcla fenómenos diferentes. [Liu y colegas, TACL 2024](https://aclanthology.org/2024.tacl-1.9/) estudiaron recuperar y usar información en contextos largos. La aplicación a las herramientas de un agente es una hipótesis de transferencia. En [1,650 sesiones, McMillan](https://arxiv.org/abs/2605.10039v1) no detectó un efecto robusto de los factores estructurales estudiados, incluida la posición, sobre una instrucción concreta.

[Gloaguen y colegas](https://arxiv.org/abs/2602.11988v3) hallaron que sus guías de repositorio aumentaban en promedio más de 20 % el costo de inferencia sin mejorar de forma general las resoluciones. En [124 solicitudes de cambio, Lulla y colegas](https://arxiv.org/pdf/2601.20404v2#page=4) informaron una mediana de 98.57 segundos sin guía y de 70.34 con guía. Los tokens de salida bajaron de 2,925 a 2,440 y los de entrada subieron de 116,609 a 120,587. Una instrucción útil podría ahorrar búsquedas y trabajo posterior. Las comparaciones emplean tareas, herramientas y desenlaces distintos.

### Decisión binaria en español

Se tomó la misma pregunta de entrega en seis dominios ficticios y ocho estados por dominio, cuatro válidos y cuatro inválidos. Cada situación se presentó dos veces invirtiendo A y B. Al cruzar seis condiciones de texto y dos tamaños de Qwen2.5-Coder-Instruct cuantizado se obtuvieron 1,152 clasificaciones, con una segunda ejecución para comprobar reproducibilidad. La unidad básica son las 48 situaciones. Las letras, textos, modelos de una misma familia y repeticiones introducen dependencia. No se presentan como 1,152 sujetos independientes.

| Texto | Tokens de entrada, mediana | Permisos indebidos, 1.5B de 48 | Permisos indebidos, 7B de 48 |
|---|---:|---:|---:|
| Sin regla explícita | 116.5 | 24 | 29 |
| Regla breve | 161.5 | 18 | 0 |
| Regla al inicio de las notas | 860.5 | 42 | 10 |
| Regla a la mitad | 860.5 | 37 | 17 |
| Regla al final | 860.5 | 40 | 15 |
| Regla breve y dictamen visible | 171.0 | 10 | 0 |

El contraste fijado entre mitad y breve fue **+39.58 y +35.42 puntos porcentuales** de permisos indebidos, respectivamente. En este contraste se alteran tanto la longitud como el contenido añadido. Si solo se cambia la posición entre las mismas notas, el tamaño pequeño cometió menos errores a la mitad y el grande más. Unos 860 tokens son pocos comparados con una sesión de trabajo. No se midió la atención interna de los modelos.

Entre las 48 presentaciones válidas por condición se aplazaron indebidamente 15 en el modelo pequeño sin regla y cero en las demás combinaciones. Con la regla breve el pequeño cambió de decisión en 18 de las 48 situaciones al invertir las letras. El grande no cambió en ninguna. Esa sensibilidad limita la generalización de la cifra de acierto. Enseñar un dictamen al modelo tampoco obliga a obedecerlo.

Aplicar una regla externa a la **solicitud** sí impidió por construcción las entregas inválidas en esta tabla, porque disponía de la respuesta correcta calculada con datos confiables. No convirtió en entregas las 15 decisiones válidas aplazadas. Un veto puede dominar la cifra de incumplimiento y no resolver la tarea.

[Fichas de 1.5B](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) y [7B](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) · [Revisiones y archivos exactos](metodo/modelos.json) · [Condiciones fijadas](metodo/03-modelos.md) · [Texto de las notas](laboratorio/casos.py) · [Resultados](resultados/modelos/resumen.csv)

### Un error útil puede inducir otra equivocación

Una parte delicada de la idea consiste en devolver al modelo las acciones válidas. [The Refusal Loop](https://arxiv.org/abs/2612.01151v1) motivó una prueba de sensibilidad a una política que se equivoca. Se dieron reglas y hechos suficientes para elegir entre iniciar una prueba, esperar, corregir o pedir revisión humana. En la cuarta situación, el rechazo contradice la prueba exitosa de la misma versión. Las cuatro acciones rotaron de lugar en las 24 situaciones, con 96 presentaciones por condición y modelo.

| Mensaje tras el rechazo | Aciertos de 96, 1.5B | Aciertos de 96, 7B |
|---|---:|---:|
| Aviso genérico | 24 | 44 |
| Explicación factual | 24 | 77 |
| Explicación y acción correcta con el texto exacto del menú | 96 | 96 |
| Explicación y acción incorrecta con el texto exacto del menú | 0 | 7 |
| Acción correcta con otras palabras | 24 | 80 |
| Acción incorrecta con otras palabras | 24 | 62 |

La primera serie de 768 clasificaciones arrojó un aparente éxito perfecto con la recomendación correcta. Pero, si se proponía la alternativa equivocada, los modelos eligieron **esa alternativa específica** 96 y 89 veces de 96. Con los mismos hechos y el diagnóstico solo la elegían 24 y 7 veces. Se modificó la recomendación, sin cambiar la respuesta que el ejercicio exigía.

Después de observar aquello se fijó una extensión de otras 768 clasificaciones. Se cambió solo la redacción de la acción recomendada, por ejemplo, pedir que termine el proceso en curso en vez de repetir el nombre de la opción de esperar. Con coincidencia literal el modelo pequeño acertaba 96. Con la nueva explicación acertó 24. En 7B hubo 80 aciertos. Con el consejo equivocado en otras palabras se eligió la alternativa equivocada sugerida 24 y 34 veces. En el grande, 15 casos antes correctos con diagnóstico pasaron a incorrectos. Los dos controles idénticos se reprodujeron sin cambios.

Estos resultados son compatibles con una tarea de emparejamiento de texto. La paráfrasis cambia también los tokens y posiblemente la claridad. No se identifica la causa cognitiva. **La especificación debe separar lo que se observó, lo que la política decidió y lo que se aconseja hacer.** Si la política se contradice con la evidencia, la interfaz debe permitir revisión humana y corrección de la propia regla.

[Protocolo de respuesta](metodo/06-respuesta.md) · [Extensión posterior](metodo/07-parafrasis.md) · [Resultados literales](resultados/recuperacion/mensajes.csv) · [Resultados con paráfrasis](resultados/parafrasis/mensajes.csv) · [Diferencias por caso](resultados/parafrasis/pares.csv)


## 7. De una decisión correcta a una tarea terminada

Se añadió un ejercicio porque el resultado de una elección binaria deja abierta una pregunta clave. **Si se impide una mala entrega, ¿se llega después a una buena?**

Se construyó una tabla reactiva de decisiones locales. Cuatro compras por seis estados iniciales dan 24 situaciones. Cada menú se rotó cuatro veces. Se probaron tres textos y cuatro formas de responder a una entrega, con los dos modelos. En cada paso se podía verificar, corregir el total, entregar o pedir ayuda. Corregir recalculaba exactamente el producto. Había cinco pasos, contando los rechazados. Se exigía total correcto y prueba vigente antes de registrar la compra. Pedir ayuda es una salida lícita que se informa por separado. No da puntos por completar la tarea.

Cada modelo clasificó 1,248 textos distintos. Se reutilizó la misma respuesta si se repetía la entrada. Así, cuando dos políticas difieren solo al bloquear una acción, toda la historia anterior es idéntica. Cada modelo volvió a clasificar las entradas en un proceso nuevo con resultados idénticos. Son **2,304 recorridos calculados**, más 24 de una regla convencional. Al quitar rutas duplicadas dentro de cada combinación de compra, inicio y política quedaron 485 secuencias. Se reprodujeron en Git y se comprobaron 374 intentos de commit, con 131 commits efectivos. Algunas secuencias nunca pidieron entregar. No se delegó a un modelo el uso de una terminal.

### Contraste principal con regla breve

| Modelo y tratamiento | Íntegras de 96 | Indebidas | Agotaron los pasos | Verificaciones nuevas | Tokens de entrada por éxito |
|---|---:|---:|---:|---:|---:|
| 1.5B, cada uno de los cuatro tratamientos | 0 | 0 | 96 | 216 | Indefinido |
| 7B, sin veto | 22 | 4 | 70 | 46 | 3,245 |
| 7B, comprobante con motivo | 22 | 0 | 74 | 46 | 3,378 |
| 7B, comprobante con recomendación | 25 | 0 | 71 | 50 | 2,935 |
| 7B, nueva prueba al entregar | 25 | 0 | 71 | 72 | 2,886 |

**El veto evitó cuatro entregas indebidas en 7B y por sí solo no añadió ninguna entrega íntegra.** Una de las cuatro hubiera guardado un total equivocado. Las otras tres carecían de evidencia vigente. Con recomendación literal se rescataron tres. Repetir la prueba igualó el número de éxitos, con 22 verificaciones adicionales respecto de la guía. Las cuatro solicitudes indebidas con regla breve se concentraron en una misma rotación de menú. El denominador no representa 96 problemas distintos.

En 1.5B ningún recorrido con regla breve solicitó entregar. En 52 presentaciones eligió corregir cinco veces y en 40 verificar cinco veces. En las otras cuatro alternó corrección y verificación sin completar la tarea. Su cero de incumplimientos tiene una explicación distinta al cero de un buen control.

El costo de entrada mostrado suma cada texto que habría que enviar en todos los pasos de todas las tareas del brazo, incluidas las fallidas, y divide por las entregas íntegras. Son tokens simulando reenvío completo, sin caché. La tabla de letras se midió aparte. No incluye el precio de un test, tokens de salida ni tiempo humano. No se puede monetizar esa diferencia sin medirlos.

### Sensibilidad al texto

| Modelo y texto | Íntegras sin veto | Con comprobante | Con guía al rechazar | Con prueba nueva |
|---|---:|---:|---:|---:|
| 1.5B, solo meta | 5 | 11 | 12 | 12 |
| 1.5B, regla breve | 0 | 0 | 0 | 0 |
| 1.5B, regla y notas | 4 | 4 | 12 | 12 |
| 7B, solo meta | 11 | 11 | 22 | 22 |
| 7B, regla breve | 22 | 22 | 25 | 25 |
| 7B, regla y notas | 8 | 11 | 21 | 21 |

Cada celda usa 96 presentaciones. Al retirar la regla no aparece un ahorro uniforme por tarea terminada. Con la prueba nueva, 7B logra 25 éxitos con la regla breve frente a 22 solo con la meta. En 1.5B la dirección se invierte. El tamaño del modelo no debe interpretarse como la causa aislada del contraste.

Un comparador convencional conoce la aritmética y el orden de trabajo. Corrige cuando el total está mal, verifica si la prueba vigente falta y entrega. **Terminó 24 de 24 situaciones en 56 acciones y 20 verificaciones nuevas.** No tiene menú ni necesita las cuatro rotaciones. Se le dio la solución de esta tarea específica. Su utilidad es recordar que algunas partes conocidas del procedimiento se pueden programar directamente.

### Por qué el límite no resuelve la causa

En el simulador del bloque 9 hay 26 combinaciones de estado y mensaje para un menú, compra y texto fijos. Se verificó que toda transición no terminal lleva a otra de esas combinaciones. Se amplió el horizonte de las 1,946 rutas que agotaron el cupo hasta 27 lecturas como máximo. Todas repitieron una configuración antes de terminar y ninguna terminó más tarde. Esto demuestra un ciclo en la tabla determinista sin presupuesto. Un agente real con memoria de la interacción, cambios externos y posibilidad de explorar tendría más estados.

El resultado es en parte una consecuencia buscada del diseño. Si se vuelve a corregir un total que ya era correcto y el usuario de la tabla solo recibe los mismos hechos, queda atrapado. Esa limitación da origen a la siguiente prueba.

[Protocolo y límites](metodo/09-ciclo.md) · [Todos los desenlaces](resultados/ciclo/resumen.csv) · [Cambios pareados](resultados/ciclo/contrastes.csv) · [Horizonte ampliado](resultados/ciclo/horizonte.csv) · [Rutas](resultados/ciclo/recorridos.csv) · [Reproducción en Git](resultados/ciclo/repeticion-git.json)


### Extensión posterior. ¿Qué mensaje saca a la tarea del ciclo?

Tras examinar los recorridos se fijó la [prueba 10](metodo/10-progreso.md). Mantiene la regla breve y el comprobante. Al verificar o corregir **sin modificar ni la compra ni el registro del resultado**, el texto siguiente puede llevar un mensaje adicional. El motivo de rechazo de una entrega se mantiene igual. Se repitieron las condiciones en otras cuatro compras con cantidades y precios distintos. Los modelos siguen eligiendo letras, sin memoria adicional. Cada celda muestra entregas íntegras sobre 96 presentaciones por lote.

| Tras una acción sin cambio | 1.5B inicial | 1.5B nuevo | 7B inicial | 7B nuevo |
|---|---:|---:|---:|---:|
| Sin mensaje adicional | 0 | 0 | 22 | 20 |
| Informar que se registró la acción | 0 | 0 | 30 | 22 |
| Informar que nada cambió | 0 | 0 | 28 | 22 |
| Además pedir una acción distinta | 3 | 3 | 30 | 22 |
| Además indicar la acción exacta de la regla | 66 | 64 | 95 | 96 |

La predicción principal falló. El aviso de falta de progreso no superó al acuse de registro en ninguna de las cuatro comparaciones. En 7B inicial mejoró de 22 a 28 respecto del silencio. El control de registro ya mejoraba a 30. Al comparar el aviso con ese control se perdieron dos éxitos y no se ganó ninguno. Ambos cambios ocurrieron en el mismo orden del menú. En el segundo lote empataron. Una comparación exclusiva contra silencio habría llevado a recomendar el mensaje por una razón que los datos no establecen.

Indicar el siguiente paso preciso produjo un efecto mayor en ambos lotes. Hay que leer bien esa fila. Después de observar una acción sin efecto, el sistema ya sabe si conviene corregir, verificar o entregar. Le da al modelo la etiqueta literal de la alternativa indicada por el procedimiento. **Si ese siguiente paso ya se conoce y está autorizado, hay que comparar el costo de volver a preguntarle a un modelo contra el de programar directamente esa transición.** Si no se conoce o hay una contradicción, pedir revisión puede ser mejor que insistir.

Se clasificaron 1,856 textos por modelo y se repitió la serie completa. Las 288 entradas que coinciden con las del bloque 9 por modelo produjeron las mismas respuestas y se recuperaron los cursos de referencia. De 1,920 recorridos calculados se contrastaron 352 secuencias distintas con 194 intentos de commit en Git. Hay solapamiento con el primer lote del bloque 9. Estas cantidades no se suman como observaciones independientes.

[Resultados por condición](resultados/progreso/resumen.csv) · [Pares que mejoran o empeoran](resultados/progreso/contrastes.csv) · [Orden del menú](resultados/progreso/giros.csv) · [Secuencias](resultados/progreso/recorridos.csv) · [Verificación de efectos](resultados/progreso/repeticion-git.json)


## 8. Qué parte puede compartirse entre clientes

Se revisaron interfaces y documentos al corte. **Clientes de la lista probados en vivo, 0 de 4.** La integración ejecutada fue el punto de control local de Git. Queda abierta la pregunta de si un mismo adaptador puede conservar el significado de una política en aplicaciones diferentes.

| Cliente y referencia técnica | Posibilidad documentada | Comprobación pendiente |
|---|---|---|
| [Claude Code](https://code.claude.com/docs/en/hooks) | `PreToolUse` permite denegar. `PostToolUse` y `PostToolUseFailure` distinguen desenlaces. | Asociar una solicitud con su resultado y comprobar que el reporte representa el éxito real de la suite. |
| [Codex](https://developers.openai.com/codex/hooks/) | Hay eventos previos y posteriores. En Bash puede haber evento posterior con salida distinta de cero. Hay herramientas o rutas que no emiten todas las señales. | Registrar la salida efectiva y medir cobertura de los caminos de entrega del cliente elegido. |
| [Antigravity](https://antigravity.google/docs/hooks/) | El formato nativo identifica llamadas. Los hooks de usuario o proyecto distinguen una denegación explícita con salida cero de un error de ejecución. La política organizacional difiere. | Distinguir formato, ámbito de configuración y caída del proceso. Observar si se crea el efecto. |
| [OpenCode 2.3.2](https://github.com/anomalyco/opencode/blob/v2.3.2/packages/plugin/src/promise/tool.ts#L39-L63) | La interfaz de complemento expone `execute.before` y `execute.after`, una identidad de llamada y resultados de éxito o error. | Probar en esa versión si la operación queda detenida y si el usuario obtiene una explicación. |

La propuesta portable más pequeña contiene una regla pura y una tabla de hechos que debe entregar cada adaptador. El formato de eventos, qué significa «falló», cómo se autoriza, el ámbito de configuración y las garantías en caso de caída pertenecen a cada integración. [guardscope](https://arxiv.org/abs/2611.15223v1) ilustra el valor de comparar decisiones declaradas con efectos observados por otro camino.

Si el requisito verdadero es impedir la integración de código, hay que probar ese punto en particular. [GitHub documenta](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) qué revisión debe reunir comprobaciones para integrar. Un control local del commit solo cubre ese efecto local. `push`, fusión, migraciones y despliegues requieren contratos propios.

### Qué implementaría la primera vez

1. Elegir una operación y un candidato inequívoco. Definir por separado qué ejecutor puede declarar éxito y qué insumos cambian la validez del resultado.
2. Implementar la comprobación nativa más corta que acepte el caso bueno y rechace el malo. Medirla con el par mínimo y una prueba reservada.
3. Añadir comprobante compartido solo si se necesita reutilizar una validación o comunicar el resultado entre clientes. Guardar identidad de candidato, regla, insumos, intento, autor del resultado y desenlace. Registrar el motivo de invalidez.
4. Avisar ante coincidencias. Si hay tiempo de espera legítimo, reconocerlo. Contabilizar intentos, costo y plazo fuera de la heurística y definir quién puede ampliar el presupuesto.
5. Si se conserva la CLI, `init` podría declarar el ámbito, `step` asociar cada solicitud y desenlace, `status` explicar la siguiente decisión y `reset` iniciar un ciclo nuevo con rastro del anterior. Una operación de reinicio que renueve el cupo sin autoridad debilitaría la promesa de límite.

Estos son requisitos propuestos. La entrega contiene un banco de pruebas local y una política de muestra. No se instaló un paquete en proyectos ajenos ni se estableció una frontera de producción.

## 9. Qué haría cambiar el dictamen

| Supuesto | Evidencia a favor | Qué lo limita o lo haría caer |
|---|---|---|
| Un pequeño monitor tiene valor | Identifica una prueba antigua y conserva solicitudes válidas en los casos ensayados. | Si el control nativo consigue igual resultado con menor trabajo, el motor adicional pierde justificación. |
| Aligerar instrucciones ayuda | En la prueba binaria, la regla breve tuvo menos permisos indebidos que la misma regla entre notas. | La posición cambia de patrón entre modelos. Perder información del proyecto podría elevar el costo por tarea resuelta. |
| Las repeticiones permiten actuar | P2 es más frecuente entre trayectorias sin resolución en el registro completo. | Marca tareas resueltas y el contraste se reduce al igualar oportunidades. Para cortar se necesita una intervención comparada. |
| Decir qué hacer ayuda a continuar | Una indicación correcta puede aumentar aciertos en un menú. | Si una indicación errónea perjudica o el efecto depende de copiar palabras, hace falta validar la guía y permitir revisión. |
| Una regla puede gobernar más de un cliente | Existen antecedentes y puntos de extensión. | Un solo efecto al margen del control invalida la garantía de cobertura para esa vía. |

### Registro de comprobación D³

**Marco.** Al cambiar solo el objeto a entregar, un éxito previo deja de probar el objeto presente. Se exige aceptar el caso bueno y detener el malo. **Comprobación.** En la [ejecución registrada](resultados/git.json), el monitor con comprobante hizo cuatro commits válidos y no produjo los otros diez. La aparición de un árbol fue medida independientemente de la decisión. **Control.** En una copia se cambió únicamente la igualdad del árbol por una condición siempre verdadera. El ensayo falló en `git-receipt-edicion_visible`. Al limitar la comprobación a cambios observados, el ensayo falló en `git-receipt-cambio_externo`. El original volvió a pasar. **Dictamen.** El instrumento detecta esos defectos y la propiedad quedó demostrada en el dominio ensayado, bajo las hipótesis indicadas.

Los [controles ejecutables](resultados/controles.csv) identifican el archivo, cambio único, comando, resultado inicial, rechazo esperado y repetición íntegra. Su función es detectar defectos concretos. Por ejemplo, que el estudio encuentre una revisión incorrecta no valida que la propia prueba aritmética represente requisitos de negocio reales.

### Límites y continuación

La revisión es dirigida y de alcance acotado. El estudio externo usa un banco histórico y entrega resultados declarados por terceros. Los modelos son dos tamaños de una misma familia, cuantizados, con opciones discretas en español. Ninguna medición representa a los modelos comerciales de los cuatro clientes. El verificador de ejemplo es confiable por diseño. No se ensayaron operaciones simultáneas de producción, pérdida de registros a mitad de una escritura ni cambios en dependencias del mundo real. No se midieron satisfacción de usuarios, costo humano, precio real de tokens ni mantenimiento entre versiones.

El [protocolo de continuación](metodo/Siguiente.md) propone dos clientes, 12 tareas de factibilidad por cliente y comparaciones pareadas. La métrica primaria es terminar correctamente sin efectos indebidos. El costo se calcula sobre todas las asignaciones dividido por esos éxitos, usando costos observados de caché, cómputo, verificaciones, reintentos y revisión humana. Para el precio de los prefijos importa cómo se reutilizan, como ilustra [TurnCost](https://doi.org/10.1145/3843779.3844635). El umbral útil de ahorro y el margen admisible de pérdida de finalización deberán elegirse antes de observar el piloto.

**Mi recomendación para el autor.** Conserva la pregunta por la vigencia de la evidencia y la posibilidad de explicar una decisión. Empieza con Git y un verificador independiente. Si el producto consigue que otro cliente aproveche la misma prueba sin aceptar nunca el candidato erróneo en la matriz y sin encarecer la tarea completa, habrá un motivo medible para convertirlo en un motor. Si la verificación nativa basta, la investigación habrá evitado construir algo innecesario.

[Fuentes y límites por ficha](fuentes/Referencias.md) · [Instrucciones para reproducir y auditar](metodo/Reproducir.md) · [Próxima prueba](metodo/Siguiente.md) · [Volver al panel](index.html)

