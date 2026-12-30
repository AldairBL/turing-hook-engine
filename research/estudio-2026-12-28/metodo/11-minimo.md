# El experimento mínimo para el autor

El ejemplo separa el alcance del permiso de la corrección de la suma. Se diseñó como prueba posterior, después de los diez bloques anteriores. El comando trabaja solo en repositorios desechables.

```sh
node laboratorio/demo.mjs --minimo
```

## Una pregunta

Dos personas quieren registrar exactamente los mismos archivos. La compra contiene dos unidades a 15 y un total de 30. Solo se añadió una nota de texto al repositorio. La nota no modifica las cifras ni interviene en la prueba.

- En la primera historia la prueba pasa después de preparar la nota. El objeto probado ya es B.
- En la segunda pasa antes de que otra vía prepare la nota. El objeto probado es A.
- En ambas se intenta el mismo commit de B. Mismo árbol final, misma suite, misma aritmética, un resultado previo exitoso. Solo cambia la posición del evento de prueba respecto de la preparación de B.

## Predicción

Si la regla exige que se haya probado el árbol completo exacto, el comprobante debe admitir la primera historia y aplazar la segunda. Una bandera que no observó la edición admitirá ambas. Una política que produce su propia evidencia en el último instante también admitirá ambas porque, al volver a comprobar, B sigue cumpliendo la fórmula. Una regla que siempre rechaza falla el primer caso.

## Prueba del instrumento

Se inspecciona el árbol del commit, su presencia real, el estado del proceso y los identificadores de los objetos probados y solicitados. En una copia desechable se omite la comparación de árbol. El monitor debe equivocarse en `git-receipt-prueba_en_A`. Se repite la versión intacta. Los seis ensayos ilustran una hipótesis y no se añaden a las tasas de los 70 intentos del estudio original.

## La decisión de diseño

Si la organización necesita auditar que el artefacto entero fue probado, la nota es suficiente para renovar la evidencia. Si el contrato exige solamente la multiplicación y el equipo puede justificar todas las dependencias de esa operación, vuelve a calcularla. Rechazar la segunda historia no prueba que la compra sea incorrecta. Pone de manifiesto hasta dónde llega el comprobante que se eligió.

El siguiente experimento consiste en definir y comprobar los insumos realmente relevantes para una suite costosa. Un permiso sobre menos archivos solo es razonable si se puede detectar un cambio en cualquier otro insumo que pueda alterar el resultado.
