# Laboratorio Controlado — Contrato 5-Tupla v2

Ensayo autónomo, reproducible y sin dependencias externas (requiere Node 24+ y Git en Linux) para verificar el [Contrato de la 5-Tupla v2](../contrato-5-tupla.md) **antes** de construir `src/core/`, adaptadores o CLI.

- **Informe de hallazgos:** [ANALISIS.md](ANALISIS.md)
- **Resultados crudos (JSON):** [resultados.json](resultados.json)

## Qué verifica

1. **9 escenarios en Git real (`git-trials.ts`)** en repositorios temporales desechables (sin remotos ni hooks en el repositorio del proyecto):
   - `normal`: `VERIFIED -> COMMITTING -> DONE` tras confirmar `HEAD^{tree}` igual al árbol probado.
   - `git_rechaza`: `commit-msg` falla con salida 1 $\rightarrow$ vuelve a `EDITING` sin commit (nunca `DONE`).
   - `nota_externa`: edición externa tras las pruebas $\rightarrow$ `DENY` (`stale_receipt`), sin intento de commit.
   - `nota_externa_y_retest`: re-ejecutar prueba sobre el nuevo árbol permite completar y registrar el commit válido.
   - `cambio_de_suite`: cambio de `scopeId` invalida el recibo aunque el árbol no haya cambiado.
   - `working_tree_sucio_indice_limpio`: archivo no preparado (*unstaged*) no invalida el árbol exacto preparado en el índice (`git write-tree`).
   - `commit_desenlace_incierto`: `post` con `outcome: 'unknown'` pasa a `REVIEW` (`NEEDS_REVIEW`).
   - `commit_arbol_observado_distinto`: si el árbol confirmado difiere del aprobado, pasa a `REVIEW` (`observed_target_mismatch`).
   - `post_tardio_e_intento_concurrente`: intento concurrente denegado (`pending_attempt`) y `post` tardío ignorado (`IGNORE`).

2. **5 familias de propiedades formales (`properties.ts`)**:
   - Matriz exhaustiva de los 16 guiones (`ok`/`fail` para leer, editar, probar y commitear).
   - Rechazo determinista de reglas incomparables en ambos órdenes, dominancia estricta con `from: '*'` + `to: '$KEEP'`, tokens reservados (`'*'`, `'$KEEP'`) y prohibición de `pre -> F_accept`.
   - Presupuesto `maxRequests` aplicado únicamente a `pre` (el último `post` siempre puede cerrar) y separación de `structuralAllowedActions` vs `executableActions`.
   - Separación de `PERMIT` y `DENY` en `repeatHistory`, política graduada `WARN | REVIEW | HALT`, exención de sondeos y correlación de `attemptId`.
   - Validación de `MachineSnapshot` restaurado.

3. **10 controles de defecto inducido (`controls.ts`)**:
   - Cada control copia el laboratorio a un directorio temporal, introduce **una sola mutación** en `engine.ts` y verifica que la suite falle **por la aserción exacta prevista**, comprobando que las pruebas no son tautológicas.

## Cómo ejecutar

```sh
node lab-v2/run.ts
```

Para salida JSON completa o solo los ensayos positivos:

```sh
node lab-v2/run.ts --json
node lab-v2/run.ts --skip-controls
```
