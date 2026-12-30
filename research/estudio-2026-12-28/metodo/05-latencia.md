# Extensión 5. ¿Cuánto añade el proceso de Git?

Se diseñó después de observar el resultado funcional de la prueba 2 y antes de cronometrar. La comparación pregunta cuánto tiempo de pared añade ejecutar una comprobación pequeña. No mide el costo de un agente ni de las suites de un proyecto real.

Fijo dos rondas en procesos separados. Cada ronda descarta dos bloques de calentamiento y conserva 30. Cada bloque usa cuatro repositorios de una sola compra con idéntico contenido por bloque. La asignación del orden es pseudoaleatoria, reproducible y completa. Solo se cronometra el comando local que intenta el commit. Se excluyen inicialización, preparación del índice, creación de la evidencia previa y comprobación posterior. Las cuatro condiciones son Git sin hook, Git con un hook que solo arranca Node, consulta del recibo mediante Node y volver a comprobar la multiplicación de una compra mediante Node. Las dos últimas también observan el árbol y escriben la decisión en el mismo formato. El recibo supone que la prueba ya se pagó.

Cada intento debe producir exactamente el árbol esperado y ejecutar el camino declarado. Para decidir si el recibo ahorra tiempo en este ejercicio, usaré la mediana de las diferencias por bloque entre la prueba repetida y la consulta del recibo, con el mismo signo en ambas rondas. Mostraré los percentiles 50 y 95 aunque el tamaño de la muestra hace imprecisa la cola. No extrapolaré una suma por sesión o un costo por token.

El control de efecto obliga a negar una prueba inválida. Un cambio único que quite el registro del intento debe ser detectado incluso si Git devuelve cero. Si falla una validación se informa y se corrige antes de contar tiempos.
