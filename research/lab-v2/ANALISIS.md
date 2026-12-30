# Análisis de Resultados — Laboratorio Controlado v2

**Fecha de ejecución:** 2026-12-29  
**Contrato evaluado:** [Contrato de la 5-Tupla v2](../contrato-5-tupla.md)  
**Entorno:** Linux · Node.js `v24.15.0` · Git `2.56.1` · Cero dependencias npm  
**Evidencia cruda:** [resultados.json](resultados.json) (ejecución completa en `1,446 ms`, resultado `OK`)

---

## 1. Veredicto Ejecutivo

El ensayo controlado **verificó satisfactoriamente** el contrato v2 en las tres baterías diseñadas:

| Batería | Resultado | Qué evalúa |
|---|---:|---|
| Ensayos en Git real ([git-trials.ts](git-trials.ts)) | **9 / 9** | Separación `pre`/`post`, vigencia de evidencia sobre `git write-tree` y confirmación independiente de `HEAD^{tree}`. |
| Propiedades formales ([properties.ts](properties.ts)) | **5 / 5** | Matriz exhaustiva de 16 guiones, determinismo sin dependencia de orden, presupuesto en frontera, detector de repeticiones y validación de snapshot. |
| Controles de defecto inducido ([controls.ts](controls.ts)) | **10 / 10** | Mutantes aislados en copias temporales de [engine.ts](engine.ts) que confirman poder refutador real (cero pruebas tautológicas). |

**Conclusión:** Todos los defectos identificados sobre la v1 en [Dictamen.md](../Turing-Hook-Engine-2026-12-28/contrato/Dictamen.md) quedaron resueltos y verificados de forma reproducible en el núcleo puro. El diseño lógico v2 es apto para promoverse a `src/core/`, **siempre manteniendo acotado su alcance**: este laboratorio todavía no prueba persistencia atómica concurrente en disco ni comportamiento en vivo en los clientes de IA objetivo (ver §7).

---

## 2. Hallazgos en Ensayos de Git Real (9/9)

Cada escenario se ejecutó en un repositorio Git local desechable con fechas e identidades deterministas, sin remotos y sin modificar el repositorio del proyecto. El árbol probado tras corregir `compra.json` (`total: 30`) fue idéntico en todos los casos base: `bd28164bc54b9515b6559393d4a2766dc05b3a7a`.

| Escenario | Árbol probado | Árbol solicitado | Estado `pre` | Efecto en Git (`HEAD^{tree}`) | Estado final | Disposición final |
|---|---|---|---|---|---|---|
| `normal` | `bd28164b` | `bd28164b` | `COMMITTING` | `bd28164b` (commit creado) | `DONE` | `HALT_ACCEPT` |
| `git_rechaza` | `bd28164b` | `bd28164b` | `COMMITTING` | `null` (exit 1 en `commit-msg`) | `EDITING` | `RECORD` |
| `nota_externa` | `bd28164b` | `34bf0371` | `EDITING` | `null` (sin intento) | `EDITING` | `DENY` |
| `nota_externa_y_retest` | `34bf0371` | `34bf0371` | `COMMITTING` | `34bf0371` (commit creado) | `DONE` | `HALT_ACCEPT` |
| `cambio_de_suite` | `bd28164b` | `bd28164b` | `EDITING` | `null` (sin intento) | `EDITING` | `DENY` |
| `working_tree_sucio_indice_limpio` | `bd28164b` | `bd28164b` | `COMMITTING` | `bd28164b` (commit creado) | `DONE` | `HALT_ACCEPT` |
| `commit_desenlace_incierto` | `bd28164b` | `bd28164b` | `COMMITTING` | `null` (desenlace `unknown`) | `REVIEW` | `NEEDS_REVIEW` |
| `commit_arbol_observado_distinto` | `bd28164b` | `bd28164b` | `COMMITTING` | `b1af5f92` (distinto al aprobado) | `REVIEW` | `NEEDS_REVIEW` |
| `post_tardio_e_intento_concurrente` | `bd28164b` | `null` | `—` | `null` (sin intento) | `EDITING` | `IGNORE` |

### Detalle por hallazgo

1. **Separación real entre autorización y consumación (`normal` vs `git_rechaza`):**
   - En `normal`, `pre(GIT_COMMIT)` transiciona a `COMMITTING` (nunca `DONE`) y solo `post(GIT_COMMIT, ok)` tras confirmar `HEAD^{tree} === bd28164b` cierra en `DONE`.
   - En `git_rechaza`, el hook `commit-msg` falla con código `1`, Git no crea commit (`HEAD^{tree} === null`), y la máquina registra el fallo volviendo a `EDITING` con el recibo invalidado. Esto refuta directamente el falso `DONE` observado en v1.
2. **Vigencia de evidencia ante cambios fuera de banda (`nota_externa` y `nota_externa_y_retest`):**
   - Al añadir y preparar `nota.txt` fuera del canal `EDIT_FILE`, el índice pasa de `bd28164b` a `34bf0371`. En `pre(GIT_COMMIT)`, el núcleo detecta la discrepancia, responde `DENY` (`stale_receipt`), limpia el recibo obsoleto y regresa a `EDITING` sin invocar Git.
   - En `nota_externa_y_retest`, tras volver a ejecutar `RUN_TESTS` sobre `34bf0371`, el recibo se renueva y el segundo commit sí se autoriza y registra exactamente `34bf0371` $\rightarrow$ `DONE`. Esto prueba que la regla no bloquea por exceso, sino que recupera el flujo con evidencia fresca.
3. **Vigencia ligada también al criterio de prueba (`cambio_de_suite`):**
   - Incluso con el mismo árbol `bd28164b`, cambiar `scopeId` de `suite:multiplicacion:v1` a `suite:multiplicacion:v2` produce `DENY` (`stale_receipt`). Una verificación válida para una suite antigua no autoriza una política más estricta.
4. **Identidad exacta del candidato sin falsos rechazos (`working_tree_sucio_indice_limpio`):**
   - Al escribir un archivo local no preparado (`borrador-no-staged.txt`), el árbol del índice (`git write-tree`) sigue siendo `bd28164b`. El motor permite y confirma exactamente `bd28164b` sin rechazar indebidamente por ruido fuera del índice.
5. **Escalamiento seguro ante incertidumbre o discrepancia post-efecto (`commit_desenlace_incierto` y `commit_arbol_observado_distinto`):**
   - Cuando el adaptador reporta `outcome: 'unknown'`, el motor cierra el intento pendiente y deriva a `REVIEW` (`NEEDS_REVIEW`, `humanReviewRequired: true`) en lugar de asumir éxito o fallo.
   - Cuando un efecto paralelo altera el árbol realmente commiteado (`b1af5f92` vs aprobado `bd28164b`), la verificación `requireObservedMatch` impide llegar a `DONE` y deriva a `REVIEW` (`observed_target_mismatch`).
6. **Bloqueo de concurrencia lógica e inmunidad ante `post` tardíos (`post_tardio_e_intento_concurrente`):**
   - Mientras `RUN_TESTS` mantiene un `pendingAttempt` abierto en `TESTING`, una segunda solicitud `pre` recibe `DENY` (`pending_attempt`) con `executableActions: []`.
   - Un `post` tardío/duplicado correspondiente al `attemptId` anterior que llega después de una edición posterior devuelve `IGNORE` (`unmatched_post`) sin restaurar el recibo ni alterar el estado `EDITING`.

---

## 3. Hallazgos en Propiedades Formales (5/5)

1. **`matriz_16_guiones` (exhaustiva $2^4$ combinaciones de `ok`/`fail` para leer, editar, probar y commitear):**
   - **0 de 8** guiones con fallo en `READ_FILE` alcanzaron `DONE` (permanecen en `IDLE`, sin marcar `CTX_OK`).
   - **0 de 8** guiones con fallo en `RUN_TESTS` alcanzaron `DONE`.
   - **0 de 8** guiones con fallo en `GIT_COMMIT` alcanzaron `DONE`.
   - Solo **2 de 16** alcanzaron `DONE` (ambos con `READ_FILE`, `RUN_TESTS` y `GIT_COMMIT` exitosos; incluye el caso donde `EDIT_FILE` falló pero la suite posterior sobre el candidato vigente pasó, conforme a la regla explícita `r8` de mantener `EDITING`).
2. **`determinismo_y_empates`:**
   - El cruce incomparable `(from: 'TESTING', outcome: undefined, read: '_')` vs `(from: '*', outcome: 'ok', read: '_')` es rechazado en tiempo de carga (`validateDefinition`) con `ambiguedad_transicion` en **ambos órdenes** del arreglo `transitions`.
   - La dominancia estricta con `from: '*'` + `to: '$KEEP'` (por ejemplo, lecturas globales con `opensAttempt: false`) se resuelve determinísticamente en ambos órdenes: `IDLE` elige `r1` (`READING`), mientras `CONTEXT_READ` aplica `$KEEP`.
   - Se rechazan los tokens reservados `'*'` y `'$KEEP'` en `states` y `tapeAlphabet`, así como cualquier regla `pre` con `opensAttempt !== false` que apunte a `acceptStates`.
3. **`presupuesto_en_frontera`:**
   - Con `maxRequests = 4`, las 4 solicitudes `pre` (`READ_FILE`, `EDIT_FILE`, `RUN_TESTS`, `GIT_COMMIT`) agotan el presupuesto en el 4º `pre`, pero el 4º `post(GIT_COMMIT, ok)` **no es bloqueado** y cierra correctamente en `DONE`.
   - Con `maxRequests = 3`, tras cerrar el 3º `post` en `VERIFIED`, `structuralAllowedActions` sigue informando `GIT_COMMIT`, pero `executableActions` ya devuelve `[]`; al intentar el 4º `pre`, transiciona a `HALT_MAX_REQUESTS` (`budget_exhausted`).
4. **`detector_repeticiones`:**
   - **Separación `PERMIT` vs `DENY` en configuración idéntica:** en una máquina donde `pre(INSPECT)` sobre `_` da `PERMIT` dejando `(IDLE, 0, [CTX_OK])` y un segundo `pre(INSPECT)` sobre `CTX_OK` da `DENY` dejando exactamente el mismo `(IDLE, 0, [CTX_OK])`, el primer `DENY` devuelve `DENY` (`out_of_order`) y **no** `HALT_LOOP` con `repeatThreshold = 2`. Solo una segunda denegación idéntica dispara `HALT_LOOP`.
   - **Correlación de `attemptId` con intento activo:** un `post` de la misma acción `READ_FILE` pero con `attemptId` ajeno (`att-viejo` frente a `att-real`) retorna `IGNORE` y preserva `pendingAttempt`.
   - **Políticas `WARN`, `REVIEW` y `HALT`:** `WARN` emite `warning: { code: 'repeat_detected', count: 2, threshold: 2 }` sin impedir recuperación posterior; `REVIEW` deriva a `NEEDS_REVIEW`; `HALT` deriva a `HALT_REJECT`.
   - **Exención de sondeos (`exemptFromRepeatDetector: true`):** 4 llamadas idénticas a `POLL_STATUS` pasan sin falsa alarma de bucle y la 5ª queda acotada por `maxRequests = 4`.
5. **`validacion_snapshot`:**
   - `validateSnapshot` rechaza `definitionId` distinto, `head` fuera de rango, símbolos fuera de $\Gamma$ y `pendingAttempt.sessionId` inconsistente con `snapshot.sessionId`.

---

## 4. Hallazgos en Controles de Defecto Inducido (10/10)

Cada control mutó **una sola línea/condición** en una copia temporal de [engine.ts](engine.ts), verificó que el patrón objetivo apareciera exactamente 1 vez, ejecutó la suite correspondiente en un subproceso aislado y exigió fallo **en la aserción específica prevista**.

| Control | Defecto inducido | Suite | Aserción que lo detectó |
|---|---|---|---|
| `m01_permitir_pre_a_accept` | Quitar guarda que prohíbe `pre` con `opensAttempt` hacia `acceptStates` | `properties` | `pre_done: prohibido cerrar en acceptStates en pre con opensAttempt` |
| `m02_ignorar_artifact_id` | Ignorar comparación de `artifactId` en `targetsMatch` | `git` | `nota_externa: debe denegar commit` |
| `m03_ignorar_scope_id` | Ignorar comparación de `scopeId` en `targetsMatch` | `git` | `cambio_de_suite: debe denegar` |
| `m04_ignorar_observed_match` | Omitir verificación de `observedTarget` en `post` | `git` | `arbol_distinto: debe ir a REVIEW, nunca DONE` |
| `m05_ignorar_attempt_id_en_post` | No verificar `attemptId` al correlacionar `post` | `properties` | `post_attempt_ajeno: debe ignorar attemptId distinto` |
| `m06_bloquear_post_por_presupuesto` | Aplicar `maxRequests` también a `post` | `properties` | `budget4: 4to post cierra en DONE sin ser bloqueado por maxRequests` |
| `m07_mezclar_permit_y_deny` | Sustituir `dispositionClass` por constante `'MIXED'` en `buildRepeatKey` | `properties` | `rep_sep_exact: 1ra denegación con igual post-configuración debe ser DENY, no HALT_REJECT` |
| `m08_omitir_deteccion_empates` | Devolver `maxima[0]` en lugar de lanzar error de ambigüedad | `properties` | `empates: reglas incomparables deben rechazarse sin importar orden` |
| `m09_permitir_intento_concurrente` | Deshabilitar rechazo de `pendingAttempt !== null` en `evaluatePre` | `git` | `concurrente: motivo pending_attempt` |
| `m10_ignorar_presupuesto_en_menu` | No vaciar `executableActions` al agotar `maxRequests` | `properties` | `menu: executableActions vacío al agotar presupuesto` |

### Incidente metodológico registrado y corregido durante la prueba

En la **primera ejecución** del laboratorio, `m09_permitir_intento_concurrente` falló el control porque **el mutante no fue detectado** (`el ensayo no detectó el defecto`). La causa raíz fue doble e instructiva:
1. El patrón `if (snapshot.pendingAttempt !== null) {` aparecía **dos veces** en `engine.ts` (primero en `validateSnapshot` y luego en `evaluatePre`), por lo que `String.prototype.replace` parcheó la validación del snapshot en lugar de la guarda de concurrencia en `evaluatePre`.
2. Como remedio estructural en [controls.ts](controls.ts), se añadió una aserción obligatoria de **unicidad de patrón (`occurrences === 1`)** antes de aplicar cada mutación, se ancló `m09` exactamente a la guarda de `evaluatePre` y se probó un intento concurrente con `RUN_TESTS`. En la re-ejecución, los 10/10 controles fueron detectados por su aserción exacta.

---

## 5. Matriz Comparativa: Defectos de v1 vs Verificación en v2

| Defecto detectado en v1 (`Dictamen.md`) | Corrección en Contrato v2 | Verificación en `lab-v2` |
|---|---|---|
| `pre(GIT_COMMIT) -> DONE` dejaba `DONE` cuando Git rechazaba | Estado intermedio `COMMITTING`; prohibido cerrar en `pre` con efecto externo; cierre solo en `post` confirmado | `git_rechaza`, `normal`, `m01` |
| `pre(READ_FILE)` marcaba `CTX_OK` sin observar resultado | Estado intermedio `READING`; `CTX_OK` solo en `post ok` | `matriz_16_guiones` (0/8 con `READ fail` en `DONE`) |
| Edición externa o cambio de suite pasaban sin invalidar permiso | `ArtifactTarget` (`artifactId`, `scopeId`) y recibo verificado en `pre` y `post` | `nota_externa`, `nota_externa_y_retest`, `cambio_de_suite`, `m02`, `m03` |
| Resultado tardío o ajeno podía adjudicarse al estado actual | `sessionId`, `attemptId` y `pendingAttempt`; `post` ajeno retorna `IGNORE` | `post_tardio_e_intento_concurrente`, `post_attempt_ajeno`, `m05`, `m09` |
| Árbol realmente commiteado diferente o resultado incierto sin vía segura | Desenlace `'unknown'` y `requireObservedMatch` derivan a `REVIEW` (`NEEDS_REVIEW`) | `commit_desenlace_incierto`, `commit_arbol_observado_distinto`, `m04` |
| `maxSteps` impedía cerrar el `post` del último `pre` aprobado | `maxRequests` aplica exclusivamente a `pre`; `post` nunca consume cupo | `presupuesto_en_frontera`, `m06` |
| Empate entre `from: '*'` + `outcome: 'ok'` y `from: q` + `outcome: undefined` | Validación exhaustiva en carga con dominancia estricta; rechaza incomparables | `determinismo_y_empates`, `m08` |
| Mezcla de `ALLOW` y `DENY` en `configHistory` disparaba falso `HALT_LOOP` | `repeatKey` incluye `dispositionClass` (`PERMIT \| DENY \| RECORD`) y `repeatThreshold >= 2` | `detector_repeticiones` (`rep_sep_exact`), `m07` |
| Repeticiones legítimas (esperas/sondeos) bloqueaban tareas resolubles | Política graduada `WARN \| REVIEW \| HALT` + `exemptFromRepeatDetector` | `detector_repeticiones` |
| Menú `allowedActions` ofrecía acciones no ejecutables sin cupo | Separación explícita `structuralAllowedActions` vs `executableActions` | `presupuesto_en_frontera`, `m10` |

---

## 6. Qué Quedó Demostrado vs Qué NO Quedó Demostrado

### Demostrado dentro de `lab-v2`
- La lógica pura del contrato v2 (5-tupla + registros `PendingAttempt` y `EvidenceReceipt` + supervisor) es determinista, consistente y cumple los 9 escenarios críticos en Git local y las 5 familias de propiedades formales.
- Las pruebas del laboratorio detectan activamente las 10 regresiones aisladas más críticas del diseño.

### NO demostrado todavía (riesgos abiertos antes de producción)
1. **Persistencia atómica y concurrencia real entre procesos OS (`FileStore`):** el laboratorio mantiene `MachineSnapshot` en memoria dentro de un solo proceso. Falta probar bloqueos/escritura atómica (`tmp` + `rename` + lockfile) cuando un agente dispara dos hooks simultáneos en subprocesos separados.
2. **Caída del agente entre `pre` y `post`:** si un cliente muere o cancela una herramienta sin emitir `post`, `pendingAttempt` queda abierto y bloqueará futuros `pre` hasta una política explícita de conciliación/expiración en el adaptador o mediante `turing status` / `turing reconcile` / `turing reset`.
3. **Integración en vivo con clientes reales (0/4 probados aún):** falta medir cómo mapean exactamente `PreToolUse` / `PostToolUse` / `PostToolUseFailure`, `call_id` y códigos de salida en al menos un cliente real (Claude Code, Antigravity, OpenCode o Codex).
4. **Latencia de extremo a extremo con disco + CLI y costo real frente a `pre-commit` nativo:** el laboratorio no mide el costo total por tarea completada ni demuestra todavía ventaja económica frente a re-ejecutar pruebas rápidas en un hook nativo de Git.

---

## 7. Siguiente Paso Recomendado

Antes de implementar cuatro adaptadores y toda la CLI:
1. **Promover [engine.ts](engine.ts) y [preset-refactor.ts](preset-refactor.ts) a `src/core/`** conservando su carácter 100% puro (0 I/O) y portando las pruebas y mutantes a la suite del proyecto.
2. **Construir un segundo micro-laboratorio (corte 2) enfocado en `FileStore` + un solo cliente real**, probando específicamente:
   - dos procesos compitiendo por actualizar `.turing/state.json`,
   - recuperación cuando un proceso muere tras `pre` sin enviar `post`,
   - y verificación de que el cliente elegido realmente bloquea la herramienta cuando el hook responde `DENY`.

---

## Reproducción

```sh
node lab-v2/run.ts
node lab-v2/run.ts --json > lab-v2/resultados.json
```
