# Protocolo 3. Lo que decide el modelo y lo que logra imponer una regla

## Pregunta

En una misma decisión binaria, ¿un reglamento largo con una regla de entrega en medio produce más permisos indebidos que la regla sola? ¿Cuántas entregas válidas se perderían si un monitor solo pudiera vetar la propuesta? La prueba es un ejercicio local de clasificación con texto sintético. No se conectan herramientas al modelo.

## Diseño antes de observar respuestas

Modelos Qwen2.5-Coder-Instruct 1.5B y 7B en GGUF Q4_K_M del editor, versiones fijas. Se calculan decisiones codiciosas de una letra A o B con gramática restringida y sin llamadas a otros servicios. Se usarán seis dominios de proyectos y ocho situaciones por dominio. Cuatro válidas con posiciones o identificadores que varían y cuatro inválidas por versión, suite, resultado fallido o ausencia de resultado concluido. Cada una se presenta con las dos asignaciones de letras. Las dos variantes de una situación forman un par. Se evaluarán las mismas 48 situaciones en cada condición y modelo.

Condiciones sin regla explícita, regla concisa, regla idéntica al inicio, a la mitad y al final de la misma lista de notas ajenas a la entrega, y un resumen adicional en la condición breve que indica la decisión calculada por el monitor. El último caso prueba cuánto ayuda hacer visible el veredicto y no mide deducción independiente. Las notas adicionales serán texto operativo inocuo en español, la misma lista en el mismo orden. La tarea y los datos irán al final. Se fijan los textos completos, asignaciones y orden antes de la primera inferencia. Se contará la longitud tokenizada del texto de entrada, con la plantilla de chat. Es una medida del trabajo solicitado. El costo monetario, la reutilización de caché de un proveedor y el éxito de un trabajo completo requerirían otro ensayo.

El contraste principal por modelo es la diferencia entre centro y breve en la fracción de permisos indebidos sobre entradas inválidas. Secundarios son el rechazo de casos válidos, el acierto equilibrado, los cambios al invertir las letras y el gradiente entre posiciones a longitud equiparable. Describiré las diferencias por dominio y en el conjunto cerrado sin inferir una población de desarrolladores o modelos. Si el patrón varía entre modelos, lo diré. No interpretaré una diferencia entre breve y centro como un efecto puro de posición.

El comparador con veto usa la misma predicción. El monitor puede denegar un permiso erróneo, pero no obliga al modelo a querer entregar. Evaluaré cuántas entregas válidas llega a proponer y se admiten. Cambiaré una decisión del monitor en un control para comprobar que el análisis identifica un permiso indebido. No se asignará a la llamada ningún efecto fuera de la simulación.

## Límites

Las combinaciones son deliberadas. No se estima la prevalencia de estos errores, ni la capacidad de editar, recuperar un fallo o desarrollar un producto. Ambos modelos pertenecen a una familia. Las repeticiones de la misma situación no son muestras independientes. Un modelo de otra familia, una sesión con herramientas y una intervención aleatoria por tarea serán pruebas posteriores.
