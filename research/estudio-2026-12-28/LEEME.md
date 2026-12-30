# Turing Hook Engine

**Investigación aplicada · 28 de diciembre de 2026 · Documento privado para discusión técnica**

[Panel interactivo](index.html) · [Informe en PDF](output/pdf/Turing-Hook-Engine.pdf) · [Estudio completo](Estudio.md) · [Fuentes comentadas](fuentes/Referencias.md) · [Cómo reproducir](metodo/Reproducir.md)

## El hallazgo del segundo documento

El [contrato de la 5-tupla](fuentes/contrato-5-tupla.md) ya especifica un núcleo puro, memoria, presupuesto y conteo de denegaciones. La última fila del ejemplo declara `DONE` en el instante en que se pide ejecutar un commit. En Git observamos un caso que quedó en `DONE` aunque Git rechazó la operación. Antes de programar cuatro adaptadores conviene separar el permiso para iniciar del cierre tras verificar el resultado.

**[Lee primero el dictamen para el autor](contrato/Dictamen.md).** Para ver la diferencia entre dos lecturas del contrato y una propuesta de ajuste, desde la carpeta extraída ejecuta

```sh
node contrato/ensayo.mjs
```

El resultado usa nueve repositorios locales de prueba. El motor se construyó a partir de los tipos y las siete reglas visibles del documento. No se recibió una implementación. La primera investigación y sus datos se conservaron como comparación.

## Por dónde empezar

Si tú vas a construirlo, haz primero esta pregunta. **¿Puedo probar que el contenido que se va a registrar es exactamente el que pasó la prueba requerida?**

Imagina dos compras. Una cuesta 30 y la prueba acepta su total. Alguien prepara otra versión que suma 99. El sistema aún recuerda que la prueba pasó. Si autoriza la segunda versión con el resultado de la primera, ya tenemos un fallo reproducible.

La propuesta más pequeña es registrar qué se probó, con qué regla y cuál fue el resultado. Al intentar guardar el cambio, comparar esos datos con el árbol que Git va a registrar. Si la prueba es barata, volver a ejecutarla sobre ese árbol puede ser más simple.

## Primer experimento

Extrae la carpeta y abre una terminal en su raíz. Con Git y Node disponibles en Linux, ejecuta

```sh
node laboratorio/demo.mjs --minimo
```

Verás [seis intentos sobre una compra que siempre suma bien](metodo/11-minimo.md). El archivo de nota se añade antes o después de la prueba. Al final ambos repositorios contienen exactamente los mismos archivos. El comprobante distingue qué se probó. Volver a probar crea evidencia nueva. La bandera acepta una entrega que no cumplía el requisito previo de versión.

Para incluir un total equivocado y más casos de cambio de contenido, ejecuta

```sh
node laboratorio/demo.mjs
```

Verás doce intentos de commit en repositorios desechables, sin remoto. El programa nunca instala hooks en tu proyecto. `flag` recuerda un permiso que se borra ante una edición observada. `receipt` comprueba la identidad del árbol y la suite. Cuando aparece «error de la regla», el ejemplo acaba de mostrar por qué la bandera puede equivocarse. La prueba termina bien solo si también reconoce el caso legítimo. El menú del [panel local](index.html#prueba) deja recorrer los casos sin instalar nada.

Para volver a calcular las tablas y comprobar los controles, usa Python 3.11 o posterior, Git y Node, sin descargar modelos.

```sh
python3 -B verificar.py
```

La ejecución crea y elimina únicamente sus propios repositorios de ensayo. Repite las decisiones de Git, contrasta los datos guardados, induce 32 fallos aislados y reconstruye 46 archivos en dos cortes. Si termina en `OK`, reprodujiste el análisis sobre los datos entregados. El laboratorio inicial aporta 19 controles y 42 archivos, y el contraste del contrato agrega 13 controles y cuatro archivos. Las llamadas nuevas a los modelos, la descarga de archivos fuente y el cronometraje independiente tienen [instrucciones separadas](metodo/Reproducir.md).

## Qué decisión tomar

- Si basta con volver a probar al hacer commit y tu repositorio ya lo puede hacer, empieza ahí.
- Si varias herramientas necesitan compartir verificaciones costosas, prueba el recibo versionado en un solo flujo. Incluye un reinicio, una edición externa y un resultado que llega tarde.
- Si la misma acción se repite, avisa y mide si hay progreso. Fija aparte un presupuesto y una vía de revisión. Observamos repeticiones en trabajos que terminaron bien.
- Antes de invertir en cuatro integraciones, compara la solución con herramientas existentes mediante el [siguiente estudio](metodo/Siguiente.md).

El paquete contiene el [objetivo recibido](fuentes/objetivo-original.md) sin cambios, el método, los datos reducidos, las fuentes y el laboratorio. Se omitieron los modelos, los textos completos de terceros y las conversaciones de agentes. La consulta de fuentes externas requiere internet. Ningún experimento publica, empuja ramas ni ejecuta instrucciones copiadas de las trayectorias.
