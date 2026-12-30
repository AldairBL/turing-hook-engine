# Sensibilidad 13. Dos maneras de reducir memoria

Se diseña tras observar las diez configuraciones ordinarias del ejemplo. Se conserva el mismo intérprete y se fija el umbral de dos apariciones, incluida la actual, con el presupuesto muy por encima de la traza.

1. Mantener la proyección del contrato en un reintento que primero falla y después pasa sin otra edición. Predecimos que los dos inicios de prueba coinciden en fase y argumentos pero difieren en el símbolo de cinta. Una clave que omita la cinta y el cabezal detendría esa segunda oportunidad. La proyección completa del ejemplo la distingue.
2. Comprobar si una primera lectura admitida puede contarse junto a la primera denegada de la misma solicitud. La proyección se toma después de la transición, los intentos denegados cuentan y la lectura posterior sin regla se ignora. Se repite la lectura desde `CONTEXT_READ`, sin regla global de lectura en las siete filas. Al añadir el tipo de decisión a la clave esperamos distinguir los dos casos.
3. No se interviene en funciones de hash. Se comparan los valores que el propio diseño escoge recordar. Los dos resultados dependen de cómo se cuenta la aparición actual y de cuáles son las filas instaladas.
