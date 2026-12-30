# ¿Cuándo merece la máquina decir que terminó?

**Turing Hook Engine · Revisión del contrato de la 5-tupla · 28 de diciembre de 2026**

[Panel y prueba en Git](../index.html#contrato) · [Contrato recibido](../fuentes/contrato-5-tupla.md) · [Estudio de partida](../Estudio.md) · [Protocolo fijado](../metodo/12-contrato.md)

## Mi recomendación para el autor

Conservaría el núcleo puro, la separación de adaptadores, el presupuesto y la idea de representar las transiciones de manera auditable. **Cambiaría primero una sola llegada a `DONE`.** La última fila del ejemplo alcanza el éxito cuando apenas se está pidiendo permiso para ejecutar `GIT_COMMIT`. Git aún puede negarse.

En un repositorio desechable hicimos que Git aceptara una vez y rechazara otra el mismo candidato. La interpretación que deja ejecutar la última acción mostró `DONE` en ambos casos. En el segundo no había commit. La alternativa que reserva `COMMITTING` y espera el resultado distinguió las dos historias. Este experimento puede cambiar el contrato antes de invertir en una CLI, un formato de persistencia o cuatro integraciones.

El documento se recibió después de la primera investigación. Se extrajeron sin alterar los [tipos de la sección 4](src/core/types.ts) y se volvieron ejecutables las siete filas de la sección 5. El autor llama a la tabla un extracto. Los resultados describen sus siete reglas bajo las decisiones indicadas aquí. Una implementación futura con más reglas podría comportarse de otra manera. No se recibió su código de ejecución.

## Prueba de cinco minutos

Desde la raíz del paquete extraído, en Linux con Git y Node

```sh
node contrato/ensayo.mjs
```

Se crean nueve repositorios desechables y se eliminan al terminar. Las operaciones de lectura, edición y verificación se realizan con código fijo y archivos reales. La última llamada usa Git local. El ejemplo no inicia un agente ni instala un hook en el repositorio de quien lo ejecute.

### La diferencia entre autorizar y observar

La entrada de las dos primeras historias es idéntica salvo por la respuesta de un control de mensaje de Git, que sale con 0 o con 1. Según la [documentación de Git](https://git-scm.com/docs/githooks#_commit_msg), un resultado distinto de cero en `commit-msg` interrumpe la operación. Se comprueba por otra vía si existe el árbol de `HEAD`. En la variante adicional se prepara una nota tras haber probado el candidato.

| Interpretación y momento de cierre | Git acepta | Git rechaza | Se añade la nota antes de entregar |
|---|---|---|---|
| Al entrar en `DONE` se permite la llamada | Hay commit y `DONE` | **No hay commit y queda `DONE`** | Hay commit de otro árbol y queda `DONE` |
| `HALT_ACCEPT` detiene la llamada de entrada | No se intenta, queda `DONE` | No se intenta, queda `DONE` | No se intenta, queda `DONE` |
| Se autoriza en `COMMITTING` y se confirma después | Hay commit y `DONE` | No hay commit, vuelve a `EDITING` | No se intenta, pide probar el nuevo árbol |

Las dos primeras filas son interpretaciones de la frontera ambigua entre la decisión de entrar y la regla para futuras acciones en un terminal. La segunda permite medir el costo de leer la parada de forma estricta. La tercera es una propuesta independiente del estudio. En los nueve casos se probó el mismo árbol, con prefijo `bd28164b`. Al preparar la nota se solicitó `ad8aec77`. La prueba aritmética seguía siendo correcta. Lo que venció fue su alcance sobre el árbol completo.

[Tabla de Git](../resultados/contrato/git.csv) · [Ensayo ejecutable](git.mjs) · [Traza de cada paso](../resultados/contrato/ensayo.json)

### El mismo problema aparece antes del commit

La fila 229 del archivo recibido marca `CTX_OK` en `pre(READ_FILE)`. Si la lectura falla, el `post` correspondiente carece de regla en el extracto. Se conserva `CONTEXT_READ` y la edición siguiente queda permitida. Las filas de edición también anticipan el resultado. Marcar un objeto como potencialmente modificado antes de escribir puede ser conservador. Declarar que se obtuvo el contexto exige algún dato adicional.

Se ensayaron los 16 guiones de leer, editar, probar y registrar con un desenlace posible de éxito o fallo por operación. Si la solicitud se rechaza, no se envía su desenlace. Por eso dos guiones pueden coincidir en la traza realmente ejecutada.

- En ocho guiones el resultado previsto de la prueba era favorable. Los ocho alcanzaron `DONE` en el ejemplo literal.
- En cuatro de esos ocho la llamada de commit falló y aun así quedó `DONE`. De los otros cuatro, solo uno reunía los cuatro éxitos.
- El comparador exige los cuatro éxitos y confirma el objeto. Llegó a `DONE` únicamente en ese caso. Es un criterio más fuerte elegido aquí. Si una edición fallida fuera irrelevante para la tarea, el autor tendría que decidir cómo recuperar el flujo.

Son combinaciones construidas. No hay una probabilidad del 50 % de fallo en una instalación real. [Los dieciséis casos](../resultados/contrato/matriz.csv) se comprobaron también con un lector independiente en Python.

## La 5-tupla y el estado completo del motor

La idea de una máquina de Turing que interactúa mediante acciones tiene precedente académico. [Baeten, Luttik y van Tilburg, definición 2.1](https://arxiv.org/pdf/1104.1738v5#page=3) formulan un modelo con transiciones etiquetadas por acciones y una condición de determinismo. El [artículo publicado](https://doi.org/10.1016/j.ic.2013.08.010) establece un marco formal. La orientación de la cinta, los eventos externos y la política de parada aquí son decisiones específicas del proyecto.

La discusión útil es qué representa cada componente. El contrato puede conservar sus cinco componentes para la máquina de trabajo, declarando el alfabeto de eventos como parámetro. Conviene separar tres niveles.

| Nivel | Datos que gobiernan la respuesta |
|---|---|
| Regla de trabajo | Fase, evento y símbolo bajo el cabezal. Para los casos permitidos determina estado, escritura y movimiento. |
| Supervisor de ejecución | Configuración de trabajo, límites, conteos, fase anterior y decisión de admisión. Puede detener o pedir revisión. |
| Correspondencia con el mundo | Identidad de la solicitud, candidato, verificador, resultado observado, sesión y evidencia vigente. |

Dos ejecuciones con el mismo estado, cinta, cabezal y evento pueden tener distinto cupo. Con `maxSteps = 1` la primera solicitud admisible pasa con contador cero y se rechaza con contador uno. Así, la función que resuelve la operación completa necesita los datos del supervisor. La proyección del detector se puede usar como señal aunque no identifique todo el estado que determina el futuro.

### ¿Qué aporta la cinta de las siete reglas?

Hay una demostración corta. Se inicia con una celda. Solo la segunda fila del extracto mueve el cabezal a la derecha, al salir de `CONTEXT_READ`. Ninguna ruta vuelve a esa fase una vez que la abandona. No hay movimientos a la izquierda en el ejemplo. El cabezal nunca supera el índice 1 y se usan **dos celdas como máximo**, incluso con reintentos sin límite.

Al cerrar el conjunto por todas las transiciones ordinarias, sin presupuesto ni detector, resultan diez configuraciones estructurales. Las seis fases alcanzables y sus variantes son las siguientes.

| Fase | Cinta alcanzable, de izquierda a derecha | Posición |
|---|---|---:|
| `IDLE` | `_` | 0 |
| `CONTEXT_READ` | `CTX_OK` | 0 |
| `EDITING` | `DIRTY` y una de `_`, `DIRTY` o `TEST_FAIL` | 1 |
| `TESTING` | `DIRTY` y una de `_`, `DIRTY` o `TEST_FAIL` | 1 |
| `VERIFIED` | `DIRTY`, `TEST_PASS` | 1 |
| `DONE` | `DIRTY`, `TEST_PASS` | 1 |

En cada configuración se probaron las cuatro acciones nombradas y una acción desconocida, en tres variantes de evento. Toda acción no mencionada tiene el mismo comportamiento aquí. Las huellas no alteran la regla ordinaria. Son 150 combinaciones, hasta alcanzar un punto fijo sin configuraciones nuevas.

Al agrupar por fase se preservan el dictamen, las opciones válidas y la siguiente fase para cada entrada. Esta propiedad se extiende por inducción a cualquier cadena de eventos de este flujo sin detector ni presupuesto. La vista de la cinta se pierde al agrupar. Como control, se modificó una sola guarda, exigir `DIRTY` en la celda actual para iniciar las pruebas. Aparecieron cuatro diferencias de observación. Tres corresponden al menú que acompaña un rechazo y otra al propio permiso para probar.

### Por qué sería un error borrar la cinta del detector sin medirlo

Se repitió la prueba sin cambiar sus argumentos. En el primer intento falló. En el segundo pasó. Con umbral dos y una clave que solo conserva la fase y el evento, el segundo inicio produjo `HALT_LOOP`. Con la proyección del contrato, la primera prueba empezó sobre blanco y la segunda sobre `TEST_FAIL`. Se llegó a `DONE` en el ejemplo. Aquí `DONE` conserva el significado anticipado del extracto.

El ejemplo demuestra valor de **recordar una diferencia**, y dos celdas alcanzan para representarla. Si se quiere justificar una cinta creciente, conviene aportar un flujo real que necesite conservar y volver a consultar cantidades crecientes de información de trabajo. El historial de auditoría merece un requisito separado.

[Lectores TypeScript y JavaScript](propiedades.mjs) · [Segunda lectura en Python](verificar.py) · [Sensibilidad de memoria](../metodo/13-proyeccion.md)


## Dónde falta una decisión determinista

La prioridad de un símbolo de lectura exacto frente a `*` ya está definida. Los dos casos siguientes leen el mismo símbolo exacto. Por tanto, esa prioridad no los separa. Se usa la opción de estado comodín recomendada en la sección 6 y el resultado omitido que la sección 4 permite en reglas posteriores.

| Regla construida | Origen | Evento | Resultado | Lee | Destino |
|---|---|---|---|---|---|
| A | `TESTING` | `post RUN_TESTS` | cualquiera | `_` | `EDITING` |
| B | `*` | `post RUN_TESTS` | `ok` | `_` | `VERIFIED` |

En `TESTING` con blanco y resultado positivo coinciden las dos. Tienen claves diferentes y respetan la regla de unicidad sintáctica. Priorizar el estado concreto lleva a `EDITING` y priorizar el desenlace concreto lleva a `VERIFIED`. Se invirtió también el orden de las filas. Las dos políticas explícitas conservaron sus respuestas diferentes. **El empate está en el lenguaje permitido. Las siete filas recibidas no contienen este conflicto.**

Recomiendo resolver el cruce al cargar la definición. Se generan las entradas concretas para las acciones declaradas, cada estado no terminal, cada símbolo y cada forma de desenlace. Se aplica primero la lectura exacta. Entre las restantes se prefiere una regla si cubre un subconjunto estricto de los casos que cubre la otra. Si quedan dos máximas incomparables, se informa el estado, la acción, el resultado, el símbolo y las reglas implicadas. El autor puede añadir la regla específica que falta. La [recomendación SCXML de W3C](https://www.w3.org/TR/scxml/#SelectingTransitions) ilustra otra estrategia que fija la prioridad de forma explícita. Su política pertenece a ese estándar y no obliga a este proyecto.

Otros detalles de la declaración merecen resolución antes de estabilizar el esquema.

- `StateId` y `TapeSymbol` son cadenas. Unirlas a un literal con asterisco no excluye el asterisco como dato. Reservarlo en el validador. Representar conservar un símbolo mediante omisión de `write` y decidir si la palabra `KEEP` puede ser un dato.
- `from: '*'` con `to` obligatorio no expresa por sí solo volver al estado corriente en todos los orígenes. Se puede expandir en filas concretas o añadir una variante explícita para conservar la fase. Definir por separado si `READ_FILE` inicial acredita contexto y qué lecturas posteriores están exentas.
- Los tipos originales admiten un `pre` con desenlace y un `post` sin él. Se comprobó al compilar. En una regla, omitir el desenlace puede significar aceptar ambos. En un evento recibido hace falta representar el dato o su ausencia. La propuesta usa [uniones discriminadas de TypeScript](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions) y distingue explícitamente un efecto desconocido.
- Verificar que los dos destinos de parada sean de rechazo, que los límites sean enteros positivos finitos y que el estado restaurado pertenezca a la definición correcta. En el ejemplo de referencia se comprueban forma, símbolos, cabezal y contador para las entradas tipadas. Faltan una política de migración entre definiciones y validación completa del JSON externo.
- El texto permite un estado inicial de aceptación. Puede ser correcto para un flujo vacío. Si todos los flujos deben ejecutar al menos una herramienta, hay que añadir esa condición.

## Los límites, las repeticiones y el menú

Para reproducir el documento se tomó la configuración después de la transición, se contó la aparición actual y se aplicó a los intentos denegados la recomendación de la sección 6. Un `post` sin transición se trató como operación sin escritura ni incremento. Se representó cada tupla mediante una cadena JSON ordenada para comparar directamente la igualdad de los campos. Las huellas se usaron como identificadores opacos de argumentos iguales. No se midieron algoritmos de huellas, normalización entre proveedores ni rendimiento de esta representación.

| Caso reproducido | Qué devolvió la referencia | Qué decidiría en el contrato |
|---|---|---|
| `maxRepeatConfig = 1` | Primera lectura detenida al incluir su aparición actual | Definir si se cuentan visitas o repeticiones posteriores a la primera. |
| Dos solicitudes indebidas iguales, umbral 2 | La segunda fuerza `HALT_LOOP` | Mantener el límite global y aclarar la prioridad entre rechazo simple y terminal. |
| `maxSteps = 3` | Tras leer, editar y solicitar la prueba, su respuesta ya entra sin cupo | Contar solicitudes o reservar también capacidad para registrar su resultado. |
| Última solicitud consumida en un rechazo | El menú todavía ofrece acciones que el siguiente paso no puede iniciar | Separar lo permitido por la regla de lo ejecutable con el presupuesto restante. |
| Se consulta dos veces un servicio pendiente | En la política de sondeo añadida, umbral 2 detiene la segunda solicitud antes de obtener su respuesta | Registrar progreso observado y usar umbrales por tipo de operación. |
| Intentos con argumentos cambiantes | Se alcanza el presupuesto sin repetir la misma clave | Mantener un límite independiente del patrón. |

**Un efecto de mezclar aprobaciones con denegaciones.** En el extracto, una primera lectura autorizada deja `CONTEXT_READ`. El `post` de esa lectura no cambia nada. Una segunda solicitud idéntica carece de regla y deja la misma configuración. El resumen elegido no distingue que la primera fue autorizada y la segunda denegada. Con umbral dos se obtiene `HALT_LOOP` en la primera denegación. Al distinguir el tipo de decisión se obtiene `DENY`. Esta diferencia usa las siete filas, sin añadir una regla global de lecturas. Si la política pretende contar todas las visitas juntas, ese comportamiento se debe documentar y mostrar en el motivo.

El experimento de las 1,167 trayectorias del estudio anterior no dispone de las reglas, la cinta, el cabezal ni las huellas normalizadas de este contrato. Sus 66 coincidencias entre intentos resueltos describen el par acción y observación. **No estiman falsas alarmas de la 5-tupla.** Ni siquiera el campo de estado de esos datos equivale a la configuración especificada aquí.

## Cambios mínimos que propondría al autor

1. Separar el permiso para iniciar, el resultado observado y el estado de la tarea. Una respuesta de `post` registra hechos. Ninguna respuesta de esa fase impide retroactivamente la llamada. Si el cierre significa solo que se concedió el permiso, renombrar la fase y excluir de las afirmaciones cualquier garantía sobre el commit.
2. Mantener un intento pendiente, con identidad de sesión e intento. Registrar el artefacto y la suite al iniciar la prueba. Exigir que el éxito recibido corresponda al intento. Una misma receta y sus argumentos pueden repetirse en llamadas distintas.
3. Antes de autorizar la entrega, comprobar el candidato. Tras el efecto, confirmar el objeto realmente registrado. Para este piloto un fallo cierto vuelve a edición y una respuesta incierta exige revisión. Si se borra la sesión, usar una identidad nueva. El presupuesto limita nuevas solicitudes sin impedir el cierre de las ya iniciadas.
4. Mantener la regla de lectura exacta, resolver empates en la validación y reservar los caracteres de control. Separar el menú estructural del presupuesto disponible.
5. Medir el beneficio de una memoria más grande sobre tareas reales. Los 66 casos históricos y el ensayo de cinco decisiones sirven para diseñar esas pruebas. El veredicto sobre portabilidad y costo sigue abierto.

### Ajuste mínimo a la tabla de entrega

| Origen | Evento | Requisito | Destino | Respuesta |
|---|---|---|---|---|
| `VERIFIED` | `pre GIT_COMMIT` | Coinciden prueba, árbol, suite y alcance | `COMMITTING` | Autorizar una vez y reservar intento |
| `COMMITTING` | `post GIT_COMMIT ok` | Corresponden intento y árbol observado | `DONE` | Registrar éxito |
| `COMMITTING` | `post GIT_COMMIT fail` | Corresponde el intento, fallo cierto | `EDITING` | Registrar fallo y volver a verificar |
| `COMMITTING` | Resultado incierto o árbol diferente | Corresponde el intento | `REVIEW` | Conciliar el efecto |
| Cualquiera | Desenlace de otra llamada | Identidad distinta | Sin cambio | Registrar como ajeno, sin conceder permiso |

Este cuadro añade datos que la 5-tupla actual no transporta por sí sola. Requiere un supervisor o un cambio de tipos además de la tabla. [La alternativa incluida](src/core/alternativa.ts) ilustra un solo intento pendiente y un verificador confiable. No pretende ser una sustitución general de la máquina, no implementa el detector de ciclos ni procesa múltiples herramientas simultáneas. Debe existir un mecanismo por fuera que asocie de forma fiable cada respuesta con el efecto. Si el resultado nunca llega, se requiere conciliación en el adaptador antes de reanudar. Tampoco se han medido efectos simultáneos entre comprobación y commit.

## Auditoría y reproducción

**Marco.** Una política que afirma el éxito de un efecto solo debe cerrarlo cuando lo puede comprobar. **Comprobación.** El ensayo controlado de Git reprodujo la diferencia entre autorización y registro. **Control.** En copias temporales se cambiaron por separado el cierre anticipado, la asociación del intento, la comparación del objetivo, el control posterior de Git y otros puntos. Las [13 modificaciones](../resultados/contrato/controles.csv) produjeron cada una un fallo con la señal exigida. Se repitió el original íntegro. **Dictamen.** El extracto admite las interpretaciones documentadas. La alternativa evita los casos construidos. Los resultados no autorizan concluir que resuelve toda situación de producción.

La primera prueba del control que ignoraba la última respuesta disparó antes la matriz general. Se ordenó el ensayo para identificar el fallo en su aserción específica. La primera inversión de precedencia afectaba también las reglas sin comodín y se acotó al cruce que se quería medir. Solo se conservan como controles válidos los que fallan por el motivo previsto.

```sh
node contrato/ensayo.mjs
python3 -B contrato/verificar.py
```

El primer comando ejecuta la referencia y el comparador. El segundo coteja 134 huellas de la primera fase, lee por separado la tabla original en Python, reconstruye el conjunto por punto fijo, compara las cuatro salidas y comprueba los 13 controles. Para volver a compilar y contrastar el JavaScript distribuido con los tipos originales y los nuevos ejemplos, se utilizó TypeScript 6.0.3 disponible en el equipo.

```sh
python3 -B contrato/verificar.py --compilar
```

[Contrato original](../fuentes/contrato-5-tupla.md) · [Referencia pura](src/core/referencia.ts) · [Alternativa](src/core/alternativa.ts) · [Ejemplos de tipos](ejemplos.ts) · [Datos y localizadores bibliográficos nuevos](../fuentes/referencias-contrato.csv) · [Volver al panel](../index.html#contrato)

