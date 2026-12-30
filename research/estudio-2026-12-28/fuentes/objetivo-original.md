# Turing Hook Engine: Objetivo del Proyecto

## Descripción General

**Descripción:** Un motor de hooks determinista basado en Máquinas de Turing para agentes de IA de terminal y código.\
**Propósito:** Reemplazar reglas frágiles en prompts largos por transiciones de estado estrictas, memoria de cinta persistente y detección automática de bucles antes de que cada herramienta se ejecute.

---

## Objetivo Principal

Construir un **Hook Engine determinista basado en Máquinas de Turing** (empaquetado como CLI en npm) que se integre en los ciclos de ejecución de agentes externos (como Claude Code, Codex, Antigravity u OpenCode) para **sustituir el control probabilístico basado en prompts por un control de estado estricto y auditable**.

En lugar de escribir instrucciones cada vez más largas en un `AGENTS.md` o en el *system prompt* pidiéndole al LLM que *"no olvide correr pruebas antes de hacer commit"* o *"no entre en bucles"*, este motor intercepta cada acción del agente y valida matemáticamente si está permitida según su estado actual y su memoria de trabajo (cinta).

---

## ¿Qué problemas concretos resuelve?

### 1. La degradación y costo de los prompts largos (*Prompt Bloat*)

* **El problema:** Conforme agregas reglas de seguridad y flujo de trabajo a un prompt, el LLM pierde atención sobre ellas (*lost in the middle*), aumenta el consumo de tokens por turno y, aun así, puede ignorarlas.
* **La solución:** Las reglas de flujo dejan de vivir en lenguaje natural y pasan a ser una **función de transición ($\delta$)**. El prompt vuelve a ser corto y enfocado en *cómo* resolver el problema, mientras el Hook Engine se encarga de *qué orden* está permitido.

### 2. Ejecución de acciones fuera de secuencia

* **El problema:** Un agente puede intentar editar código sin haber leído el contexto, hacer un `git push` sin ejecutar pruebas, o aplicar migraciones sin verificar el estado de la base de datos.
* **La solución:** Cada fase es un estado ($q \in Q$). Si el agente intenta disparar una herramienta (`tool_use`) que no tiene una transición válida desde el estado actual, el hook bloquea la ejecución y devuelve al agente un error determinista indicando **únicamente las acciones válidas** para avanzar.

### 3. Bucles infinitos y consumo descontrolado de tokens

* **El problema:** Cuando un test o comando falla repetidamente, los agentes suelen entrar en ciclos de error-reintento idénticos, quemando tiempo y cuota.
* **La solución:** El motor persiste una cinta local (ej. `.turing/state.json`) con el historial de configuraciones $(q, \text{acción}, \text{argumentos/resultado})$. Si detecta una configuración repetida o alcanza el límite de pasos (`maxSteps`), fuerza una transición a un estado de parada ($q_{reject}$) y frena al agente.

### 4. Falta de portabilidad entre distintos agentes

* **El problema:** Cada CLI o IDE de IA maneja sus propias instrucciones y comportamientos.
* **La solución:** Al operar como un binario ligero con comandos estándar (`init`, `step`, `status`, `reset`) conectado mediante hooks (`pre-tool-use` / `post-tool-use`), la misma máquina de estados puede proteger flujos de trabajo en cualquier agente que soporte ejecución de scripts previos o posteriores a una herramienta.