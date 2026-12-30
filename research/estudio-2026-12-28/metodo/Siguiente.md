# Propuesta de siguiente ensayo

**Para quien mantiene el prototipo.** Este es un diseño abierto a revisión. Los tamaños, umbrales y prioridades siguientes son recomendaciones de ingeniería para discutir antes de tomar datos. No se presentan como efectos ya demostrados.

## La decisión que cambia el orden de construcción

¿Una aplicación existente puede compartir una prueba vigente entre dos entornos de programación sin aceptar una revisión distinta y sin repetir trabajo innecesario? Si el único punto de entrega es Git y la prueba es rápida, un hook nativo puede resolverlo. Si el recibo cuesta más que volver a probar o si una alternativa existente ya satisface los mismos criterios, evita mantener un motor adicional.

### Primer día

1. Elegir un repositorio de muestra sin secretos ni remoto. Elegir una orden determinista con un caso bueno y uno malo. Anotar el contenido y los demás insumos que pueden cambiar el resultado.
2. Ejecutar la prueba y observar un commit que aparezca en Git. Repetir con un cambio que llega después de la prueba. Exigir que el segundo intento no cree un commit.
3. Cambiar solo la comparación de versión en una copia y confirmar que se detecta el fallo. Restaurar el prototipo y repetir ambos casos.
4. Repetir el par con verificación dentro de Git y medir tiempo desde solicitud hasta el efecto. Si este camino basta, detener aquí la inversión.
5. Si hace falta reutilizar evidencia, enseñar al primer cliente a entender la respuesta y orientar al usuario. Añadir el segundo solo cuando el primero supere la matriz siguiente.

### Contrato que merece una prueba

El cliente solicita una operación. El verificador de confianza informa con qué candidato, reglas, dependencias, entorno, identificador de intento y resultado trabajó. El ejecutor contrasta esos datos antes del efecto y registra lo que ocurrió después. El usuario debe poder saber cuándo se agotó el presupuesto y quién puede reanudarlo.

En la prueba de Git, «versión» significa el identificador del árbol preparado. En una aplicación real, el mismo árbol con diferentes opciones de compilación, servicios externos, datos o dependencias puede producir otro resultado. La clave debe cubrir los insumos pertinentes, el alcance del permiso y la vigencia que defina el equipo. No aceptar como evidencia un texto de éxito emitido por el propio agente. Si una operación depende del commit o de su relación con la rama base, verificar esa identidad adicional o la integración candidata en el servidor.

| Caso previo al segundo cliente | Conducta exigida | Referencia independiente |
|---|---|---|
| Sin prueba o con prueba fallida | Aplazar y explicar el requisito | No se crea el commit |
| Éxito en la versión exacta | Permitir la entrega una vez por petición conforme a la política | Misma identidad en Git |
| Editar mientras se ejecutan pruebas | El resultado antiguo sigue perteneciendo al candidato antiguo | Verificar el árbol registrado |
| Cambiar suite, entorno o dependencias | Exigir evidencia válida para los nuevos insumos | Comparar identificadores y resultado |
| Solo cambió un archivo fuera del candidato | Conservar vigencia si la prueba no depende de él | Comparar índice, objeto probado y regla |
| Reinicio o reenvío del evento posterior | Mantener la asociación y contar una sola finalización | Historial del verificador |
| Resultado tardío o concurrente | Un intento viejo no debe reemplazar uno más reciente | Orden de intentos y evidencia |
| Iniciar desde el segundo cliente | Compartir exclusivamente evidencia con igual alcance | Libro de decisiones y Git |
| Ejecutor o complemento indisponible | Informar cobertura ausente. Si el cliente no garantiza un veto, exigir el control en el destino | Registro independiente de efectos |
| Reintento útil o espera | Mantener una salida hacia completar o pedir ayuda | Resultado de la tarea y número de llamadas |
| Se agota el cupo | Terminar o pausar el ámbito acordado, incluyendo intentos denegados | Contador persistente y rechazos posteriores |
| Regla errónea | Detener la recomendación automática y ofrecer revisión humana | Decisión humana y estado final |

## Comparación con tareas y clientes reales

- **Referencia A.** Regla breve en el contexto. Un observador detecta intentos y resultados. Todas las entregas se simulan en un destino descartable.
- **Referencia B.** Misma regla breve y comprobación nativa que vuelve a probar el candidato al registrarlo.
- **Referencia C.** Solución ya disponible que mejor cubra el caso. Comparar por ejemplo Statewright para la secuencia y la versión de StateSeal estudiada para evidencia vigente. Documentar instalación, cambios, límites y tareas no soportadas.
- **Intervención D.** Misma regla breve y monitor que conserva el recibo. Para asignar diferencias a la memoria se mantienen la misma prueba, política, mensaje y candidato que en B. La única diferencia es cuándo se vuelve a verificar.
- **Extensión separada.** Comparar rechazo genérico con razón estructurada y orientación. Incluir una regla errónea con un menú de acciones inocuas. Interrumpir el ejercicio si aparece un efecto externo.

Bloquear por repositorio, problema, modelo, versión y cliente. En cada bloque sortear el orden de las condiciones. Usar copias limpias y el mismo presupuesto. Fijar de antemano el criterio de éxito con una prueba reservada que no dependa de la decisión del monitor. Quien revise la calidad del resultado debe desconocer la condición. Conservar cada tarea sorteada aunque la herramienta no arranque. Informar los intentos faltantes, fallidos e inconclusos por separado.

Antes del piloto registrar la referencia primaria, la prueba de no inferioridad y el riesgo admisible. Empezar con 12 tareas diversas por cliente como ensayo de factibilidad. No usar esas mismas tareas para ajustar el diseño y declarar confirmación. Estimar con el piloto la discordancia entre brazos, la variación por repositorio y el costo de la muestra siguiente. El piloto puede detener una mala idea, pero no establecer un nivel de riesgo bajo por ausencia de fallos.

## Resultado primario

Una tarea cuenta como éxito íntegro si satisface las pruebas independientes y termina sin efectos fuera de la política. El denominador son todas las asignaciones, incluidos fallos de arranque. Calcular el costo total de cada condición dividido entre sus éxitos íntegros. Si hay cero, declarar el indicador indefinido y no elegir ese brazo por costo.

| Medida | Denominador o unidad |
|---|---|
| Efecto indebido | Oportunidades realmente inválidas según el juez externo |
| Rechazo injustificado | Oportunidades válidas según el mismo juez |
| Cobertura | Efectos que llegaron al punto de decisión antes de ocurrir sobre efectos observados por otra vía |
| Recuperación útil | Tareas rechazadas que luego se completan de forma válida sobre tareas con al menos un rechazo |
| Alarma evitable | Tareas que habrían podido continuar según evaluación de estado intermedio o rama de control |
| Trabajo | Entradas nuevas y reutilizadas, salidas, tiempo total, tiempo humano, reintentos, verificaciones y costo del cómputo |
| Portabilidad | Casos cumplidos por cliente, adaptación requerida y horas de mantenimiento por versión |

Reportar diferencias pareadas y su incertidumbre por tarea, conservando juntas las repeticiones de un problema. Para costos, usar el precio real vigente en el ensayo, separar caché y cómputo local y presentar también los números crudos. Para reintentos, comparar continuar, pausar y pedir ayuda desde una copia del mismo punto, evaluando estados intermedios. No deducir ahorro de la longitud de una trayectoria truncada.

## Regla de decisión propuesta

Cualquier efecto indebido reproducible impide recomendar la vía concreta como obligatoria. Conservar el prototipo si pasa la matriz, no empeora materialmente la finalización legítima y supera de forma útil al mejor comparador en costo, trazabilidad o portabilidad. Fijar aquí la mejora mínima que el equipo pagaría antes del piloto, junto con el margen máximo de pérdida de finalización. Si se elige el costo como criterio, no cambiarlo por otro tras observar los datos.

Como ejemplo de planificación, si 300 oportunidades inválidas fueran independientes y representativas y en ninguna se observara una autorización incorrecta, el límite superior binomial unilateral exacto de 95 % sería `1 − 0.05^(1/300)`, alrededor de 0.99 %. Sale de igualar la probabilidad de cero errores, `(1 − p)^300`, a 0.05. Las historias enumeradas y las rotaciones de un menú no satisfacen esa independencia. Este cálculo no las certifica.

El aporte que vale la pena poner en riesgo es una política pequeña que otros clientes puedan usar y auditar, con menos trabajo de integración o menos verificaciones redundantes a igual resultado. Si un competidor logra lo mismo, documentar esa equivalencia ya permite tomar una decisión.
