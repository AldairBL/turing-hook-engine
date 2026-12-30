# Protocolo 1. Una repetición dentro de una tarea resuelta

## Pregunta y predicción

¿Puede una trayectoria de programación que termina resuelta volver a emitir la misma acción y recibir la misma observación antes de su último paso? Bastaría una sola para refutar la propuesta de que ese par repetido siempre permite terminar la tarea sin interrumpir la trayectoria observada. La señal sirve como aproximación observable. No equivale a repetir el estado interno de un agente.

## Corte y criterio de selección

Fijo la edición Lite de SWE-bench. Elijo todas las entregas públicas identificadas en el nombre de su directorio por `sweagent` durante 2024 en la revisión `40f164d5b8f1d249bf95a6df8b74b577fd8e519d` de SWE-bench/experiments. La comparación conserva la familia de agente y las mismas 300 tareas por entrega. Las cuatro usan un archivo .traj por intento y un enlace inequívoco al directorio en metadata.yaml. Hay dos entregas de abril, una de junio y una de julio. Antes de analizar se inspeccionaron listados, tipos de campos y metadatos. Excluyo las dos de 2025 porque figuran invertidas las rutas de logs y trayectorias, y una cambia la fecha del directorio. Son otra estructura y hay que resolver la correspondencia primero. No buscaré un subconjunto que favorezca la hipótesis.

Incluyo todo archivo individual con lista trajectory y tarea identificable. Registro vacíos, lecturas fallidas, ausencias y duplicados. El resultado observado es la pertenencia a resolved en results/results.json de cada entrega. Fuera de esa lista significa sin resolución registrada. Un vacío o un paso sin información no se imputa como texto repetido. Una ausencia de archivo queda fuera del análisis principal. Las otras entregas permiten comprobar la sensibilidad al restringir a las mismas tareas con datos en las cuatro.

## Definiciones congeladas antes del conteo

Cada fila es una trayectoria de una tarea en una entrega. Mantengo la igualdad exacta del texto decodificado con espacios y saltos. Una cadena vacía o solo con espacios se considera ausente. Los estados que son objetos se comparan por JSON con claves ordenadas. Cada paso conserva tres identificadores de igualdad dentro de su propia trayectoria. No se guardan los comandos ni los pensamientos, las respuestas o el contenido del código.

- Regla primaria P2. El primer paso t en que se repite cualquier par no vacío de acción y observación de un paso anterior. Una alarma temprana exige t menor que la longitud de la trayectoria. La señal llega después del paso t.
- Sensibilidades. Acción sola antes de actuar, par en dos pasos consecutivos, par en tres pasos consecutivos, tercera aparición no necesariamente consecutiva y terna con el estado registrado. El estado del entorno registrado en el archivo es una aproximación parcial. No representa la memoria del modelo.
- Comparadores de recursos. Presupuestos de 10, 20, 40 y 80 pasos. Si hay más pasos, el límite corta después de consumirlos. Ninguna regla prueba que haya un bucle infinito.
- Recuento por entrega y agregado. Trayectorias con señal, resueltas con señal sobre resueltas, resueltas sobre alarmas, tareas únicas, y pasos restantes hasta el final registrado. Comparar también oportunidades iguales en los primeros diez pasos entre trayectorias de más de diez pasos. El sufijo no equivale a ahorro realizable.
- La unidad para la sensibilidad al muestreo será la tarea, con las entregas de una misma tarea juntas y semilla 2812. Los datos describen un banco finito. No impondré independencia entre sus pasos ni entre cuatro intentos del mismo problema.

## Comprobación y límite

Un conjunto artificial cubre una repetición separada, una consecutiva, valores faltantes y el último paso. Un control con una sola modificación debe confundir la acción con el par y ser detectado. Contrastaré el recuento por otra implementación. Si el detector no identifica el fallo del control, queda invalidado hasta corregirlo. Que una ejecución haya terminado con éxito no establece que cada paso haya sido necesario ni que la misma ejecución con una intervención habría fracasado. Esta es una reproducción retrospectiva de alarmas, sin ejecución de código ajeno y sin intervención sobre los agentes.
