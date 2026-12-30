# Cómo se selecciona la evidencia externa

Esta revisión de alcance se dirige a una decisión de diseño. La exploración inicial ya encontró trabajos candidatos y guio los ensayos. Abro ahora un segundo carril reproducible de búsqueda antes de examinar sus resultados. No es un registro prospectivo ni una revisión sistemática exhaustiva. La actividad de una sola persona o asistente de investigación no equivale a cribado doble ciego.

## Alcance

Incluyo resultados en agentes de programación o de uso de herramientas si estudian al menos una de estas preguntas. ¿Cómo se aplica una regla de secuencia? ¿Qué ocurre con la evidencia que caduca? ¿Qué significa detenerse? ¿Qué se sabe de longitud, ubicación e instrucciones? Para el marco formal incluyo textos sobre verificación, registros e indecidibilidad. Para compatibilidad incluyo documentación o interfaces oficiales por versión. Marco prepublicaciones, artículos con sede confirmada y materiales técnicos por separado.

Excluyo del grupo principal trabajos donde el agente sea solo un tema lateral, la restricción se limite al formato del texto, la iteración pertenezca solo al entrenamiento, no se observe el mecanismo pertinente o no haya información suficiente para sostener una afirmación distinta. Registro los candidatos de la consulta acotada aun si solo ofrecen contexto, ya están representados por otra versión o no alteran la decisión. Consolidar un artículo y su prepublicación evita contar dos veces el mismo experimento.

## Dos vías de búsqueda

1. Búsqueda dirigida en web y literatura académica de texto completo, rastreo de la fuente original y de evidencia contraria. Se documentan las familias de búsqueda y los documentos decisivos, sin presentar como exhaustivo el total de resultados de un motor cambiante. El inventario explica qué puede y qué no puede sostener cada fuente.
2. Muestra complementaria reproducible por la API de OpenAlex, hasta 15 resultados por consulta ordenados por relevancia de título y resumen, 2023 a la fecha de corte inclusive. Registro identificadores, títulos, fechas, DOI, enlaces y conteos del motor. Deduplicación inicial por identificador OpenAlex. La cobertura y el orden cambian con el índice. La muestra guardada es la referencia para la auditoría. Las cadenas exactas se conservan en `laboratorio/indice.py`. La elección y el rechazo de títulos se harán explícitos.

La validez de una afirmación depende de la tarea, la comparación y su diseño. Se mantendrán separados los datos de los autores, las mediciones locales, los razonamientos formales y las hipótesis para el proyecto. No se sumarán tasas de bancos incompatibles. La ausencia de un trabajo en este conjunto no prueba prioridad ni novedad.

## Desviación registrada antes del cribado

OpenAlex respondió HTTP 429 en la primera consulta prevista. Una consulta preliminar más corta había confirmado la disponibilidad de la ruta. No usé cuentas, ampliaciones de cuota ni sustituciones de identidad. Conservo el diseño original y tomo como muestra acotada la API pública de arXiv con las mismas expresiones sobre título o resumen. Se limita a los 15 primeros de cada grupo. El identificador base de arXiv agrupa sus revisiones. La muestra describe prepublicaciones de un índice, aunque algunos trabajos tengan también versión en revista o congreso. La cesión de datos del proyecto al índice es nula.
