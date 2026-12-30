# Protocolo 2. Un solo permiso y una entrega observable

## Hipótesis y dominio

¿Se puede impedir que se registre una revisión sin que la última verificación aplicable termine con éxito, sin negar registros válidos? Una entrega es un registro local observable y reversible. Vigilaré el efecto de la acción por un camino diferente al del monitor. Este contrato permite distinguir si falló el ejecutor, si decidió mal el monitor o si se comprobó el objeto equivocado.

La hipótesis H1 predice que, con mediación completa, operaciones seriales y resultados de prueba confiables, una bandera persistente que se borra con cada modificación o fallo basta para esta política. H2 predice que esa bandera deja de bastar si el candidato o la suite pueden cambiar sin notificación. En ese caso predigo que comparar la identidad actual con la cubierta por el último éxito permitirá distinguir las historias. Una discrepancia basta para refutar cada afirmación sobre su universo.

## Prueba del mecanismo

Fijo todas las historias de longitud de cero a seis inclusive. Después de cada una se solicita una entrega. El alfabeto base tiene cuatro símbolos. E edita de manera observada, P termina una prueba correcta, F termina una fallida y R reinicia conservando el registro. En la ampliación, X cambia la revisión sin evento de edición y C cambia el contrato de la prueba sin notificación. Cada cambio crea una nueva identidad. Cada prueba en este modelo es atómica. El oráculo busca hacia atrás el primer elemento distinto de R. Solo P admite. El programa bajo evaluación avanza hacia delante.

Compararé paso libre, denegación constante, memoria del último resultado sin invalidación por edición, bandera con invalidación y recibo que identifica artefacto y suite. La primera alternativa corresponde a una capa sin veto cuando se solicita la entrega. No representa la frecuencia de errores de una persona o un modelo. Reportaré autorización indebida sobre casos inválidos y rechazo indebido sobre válidos. El criterio es cero en ambas columnas. Los conteos son propiedades de este espacio enumerado, nunca estimaciones de producción. Se deberá hallar un testigo mínimo para cada diferencia. La complejidad se justifica si elimina un testigo que la alternativa más pequeña falla.

## Controles y evidencia de efecto

Usaré un repositorio Git local desechable sin remoto. El objeto bajo prueba será el contenido preparado para aparecer en el commit. Las pruebas incluirán éxito sin cambios, ausencia de verificación, verificación fallida, revisión posterior, cambio de regla, contenidos del directorio y del índice diferentes, reinicio y un desenlace con resultado pendiente. La decisión y el cambio real de la referencia local se registran por separado. Se comparará el árbol aceptado con el observado en el commit. Se incluirá como referencia volver a probar el candidato en cada entrega.

En copias desechables se cambiará una sola condición por control, incluidas identidad de revisión, identidad de suite y resultado fallido. Cada mutación debe provocar un fallo con el nombre del caso esperado y el programa intacto debe volver a pasar. No se permiten pruebas omitidas en el entorno de referencia. Los cambios simultáneos durante una entrega y la confiabilidad de la fuente del resultado son obligaciones adicionales. Ninguna prueba implicará autorización para repositorios reales.

## Reintentos

Separaré detectar un patrón de imponer un límite. Los casos controlados incluirán una lectura pendiente que después termina, un fallo que persiste, alternancia, argumentos variables, un desenlace en el límite y persistencia entre reinicios. El máximo contará solicitudes admitidas al ciclo de decisión, incluso si el intento es denegado. La observación posterior no podrá decidir con efecto retroactivo. Se debe distinguir pausar para revisar de rechazar una tarea para siempre.
