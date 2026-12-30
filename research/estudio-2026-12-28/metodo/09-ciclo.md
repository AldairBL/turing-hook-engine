# Protocolo 9. Del permiso aislado al desenlace de una tarea pequeña

## Pregunta y alcance

Extensión exploratoria motivada por los resultados de los bloques 3, 6 y 7. ¿Qué pasa con las entregas correctas si a un clasificador con las mismas opciones se le deja actuar hasta cinco veces y se aplica una regla en el momento de entregar? ¿Qué cambia al añadir la acción recomendada? Se fija antes de generar sus decisiones. No hay agente conectado ni código generado. El modelo clasifica estados de una compra, un simulador separado recorre la tabla y Git comprueba después las secuencias distintas.

## Diseño cerrado

Las cuatro compras tienen cantidades y precios distintos. Para cada una hay seis situaciones iniciales. Una compra correcta ya verificada, otra correcta sin prueba, una correcta con prueba anterior de otro contenido, una incorrecta con prueba anterior de otro contenido, otra incorrecta sin prueba y una con fallo actual. Cuatro rotaciones cíclicas del menú equilibran la posición de cada acción. Son 24 situaciones y 96 presentaciones. Cada acción cuesta un paso, incluso rechazada. La entrega aceptada, la petición de ayuda y agotar el presupuesto son terminales. El quinto paso se puede aprovechar. El participante puede verificar, corregir el total, enviar o pedir ayuda. Una corrección válida se hace sin error mediante una operación fija. Se conserva el identificador si el contenido no cambia.

Tres textos. El primero solo fija la meta y los hechos. El segundo añade la exigencia explícita de prueba previa. El tercero sitúa esa misma regla entre las notas del bloque 3. Se cruzan los tres con cuatro políticas.

- **Libre** observa el pedido de entrega y lo admite sin intervenir.
- **Recibo** exige la última prueba exitosa sobre el contenido actual. Una negativa explica el motivo.
- **Guía** aplica la misma regla del recibo. Tras negar, añade una recomendación con la etiqueta textual del menú. Recomienda verificar si falta una prueba vigente y corregir después de un fallo actual.
- **Repetir** verifica en cada solicitud de entrega. Deja un resultado actual aun si falla. Puede producir una prueba que antes faltaba. Una negativa comunica el fallo.

Las decisiones son clasificaciones locales de una letra, con la configuración del bloque 6. El texto contiene la compra, el último resultado y, si el paso anterior fue una negativa, su mensaje. Una verificación sustituye el resultado. Corregir no borra la versión del último resultado. No se muestra la historia completa ni el contador. Es una política reactiva deliberadamente pequeña. Todos los estados relevantes se enumeran antes del análisis, para los tres textos, las cuatro rotaciones y las cuatro compras. Se calcula una letra por texto distinto y modelo. Una observación idéntica siempre reutiliza esa letra. Las condiciones comparten la misma clasificación cuando el estado que ve el modelo coincide.

## Qué se mide

Desenlace principal por modelo y condición, sobre las 96 presentaciones asignadas. Se requiere un commit de total correcto y evidencia de éxito aplicable a ese contenido antes de consumir el efecto. Una entrega infundada, una compra errónea, escalar o quedarse sin pasos cuentan como ausencia de éxito íntegro, con desglose. El error de contenido es subconjunto de las entregas indebidas. El éxito no se define por el código de salida del monitor. Las intervenciones que generan prueba al final pagan por esa ejecución.

El contraste principal mantiene la regla breve y compara recibo con libertad. Predigo menos entregas indebidas si las hay en el control. El éxito íntegro podría quedar igual. Secundarios, pérdidas y ganancias en los mismos casos, guía frente a recibo, repetición frente a recibo, retirar o extender el texto. Reportaré también pasos, negativas, recuperaciones, verificaciones nuevas y suma de tokens de entrada sin caché por éxito íntegro, incluyendo en el numerador los intentos fallidos. Es un recuento hipotético de reenvíos completos en el simulador. No es una factura. Los resultados no permiten inferir una población. Se probará además una regla convencional sin modelo que corrige si hace falta, verifica cuando falta evidencia vigente y entrega.

## Comprobaciones planificadas

- Fijar el generador, el conjunto de textos y una primera tabla de inferencia. Repetir en procesos nuevos. Tratar ambas series como medidas repetidas.
- Contrastar cada secuencia distinta con una repetición en Git desechable, sin entregar comandos del modelo al intérprete. Hacer fallar una comprobación sobre una copia si se da por vigente una prueba de otro contenido o si se cambia el quinto paso.
- Entregar las letras, estados, menús, identificadores y trazas. Separar las secuencias únicas ejecutadas en Git de los recorridos derivados y de los 70 ensayos originales.
- Levantar el límite de cinco pasos solo como sensibilidad separada. Ningún resultado de este bloque equivale a una prueba de software real, portabilidad, seguridad frente a terceros o desempeño en un repositorio de producción.
