# Referencias comentadas

Las fechas de versión corresponden al manuscrito consultado. La sede se muestra por separado cuando se pudo identificar. Las páginas son las del archivo digital salvo indicación distinta. Cada ficha distingue la utilidad del antecedente de su límite. La edición de una página web puede cambiar después de la consulta. El índice conserva la dirección de captura y la huella del objeto leído.

[Tabla de 59 fichas](referencias.csv) · [Decisiones sobre los 60 registros de búsqueda](cribado.csv) · [Protocolo](../metodo/04-busqueda.md)

## Selección de las cuatro consultas

### A2 · [VIGIL: Runtime Enforcement of Behavioral Specifications in AI Agent Skills](https://arxiv.org/abs/2606.26524v1)

Ying Li, Yanju Chen, Hongbo Wen, Bosi Zhang, Hanzhi Liu, Peiran Wang, Yu Feng, Yuan Tian · Manuscrito en arXiv · 2026-06-25 · pp. 1, 3-5

VIGIL vincula orden, parámetros y datos procedentes de otras llamadas. Su evaluación de políticas sobre herramientas difiere de comprobar un árbol de Git.

### A3 · [Enforcing Temporal Constraints for LLM Agents](https://arxiv.org/abs/2512.23738v1)

Adharsh Kamath, Sishen Zhang, Calvin Xu, Shubham Ugare, Gagandeep Singh, Sasa Misailovic · Manuscrito en arXiv · 2025-12-25 · pp. 1-3, 17-22

Agent-C comprueba restricciones temporales al generar acciones en servicios y comercio. Modificar la generación y vetar una llamada ya producida son intervenciones distintas.

### A4 · [AgentSpec: Customizable Runtime Enforcement for Safe and Reliable LLM Agents](https://arxiv.org/abs/2503.18666v3)

Haoyu Wang, Christopher M. Poskitt, Jun Sun · ICSE 2026, IEEE/ACM · 2025-07-31 · pp. 2, 6-8, tabla 3 · [Edición](https://doi.org/10.1145/3744916.3764546)

AgentSpec aplica reglas de evento, condición y respuesta mientras el agente opera. El conjunto de riesgos de RedCode y las otras tareas no estiman el cumplimiento de una política de commits.

### A5 · [The Verifier Tax: Horizon Dependent Safety Success Tradeoffs in Tool Using LLM Agents](https://arxiv.org/abs/2603.19328v1)

Tanmay Sah, Vishal Srivastava, Dolly Sah, Kayden Jordan · Manuscrito en arXiv · 2026-03-18 · pp. 2, 4-8

Diferencia bloquear un intento, recuperar el trabajo y completar la tarea respetando la política. Los escenarios y costos del verificador son propios de esos agentes.

### A11 · [The Refusal Loop: When Enforcement Undermines Authorization in LLM Agent](https://arxiv.org/abs/2612.01151v1)

Duo Zhou · Manuscrito en arXiv · 2026-12-01 · pp. 1-2 y prueba con políticas alteradas

Con una regla equivocada, el contenido de la denegación puede inducir una acción incorrecta. Motiva las extensiones 6 y 7. Evalúa autorización en otro entorno. Aquí se clasifican opciones y no se ejecutan.

### A15 · [Keeping LLM Agents on Procedure: Executable Finite-State Control for Long-Horizon Instruction Fidelity](https://arxiv.org/abs/2611.10884v1)

Yutao Sun, Haokun Li, Mingshuai Chen, Guanyan Li, Zhongyi Wang, Shengchao Qin, Jianwei Yin · Manuscrito en arXiv · 2026-11-07 · pp. 4-6, tabla 1 y p. 9

En SOP-Bench con Haiku 4.5 y ocho semillas, la media de decisiones correctas que siguieron el procedimiento pasó de 48.4 con recordatorios en ciclo a 139.2 de 200 con control externo. Un lote de cuentas no es un repositorio. El beneficio fue heterogéneo y el contraste principal con Sonnet no cumplió su predicción en todas las semillas.

### B1 · [Done, But Still Working: Anytime Evaluation of When Coding Agents Should Stop](https://arxiv.org/abs/2611.22901v2)

Zerui Yang, Quan Xue, Miaomiao Dong, Chaorui Zhang, Xuanyu Zheng, Xiyuan Wang, Haolin Ruan, Xueyan Niu, Guangcheng Song, Weixi Zhang, Wei Han, Bo Bai · Manuscrito en arXiv · 2026-12-23 · pp. 1, 5-6, 9-10

Evalúa trabajos intermedios mediante pruebas ocultas. Separa cuándo se alcanza el resultado y cuándo termina la actividad. Una alarma sin puntuar el estado intermedio no estima trabajo evitable.

### B2 · [Continue or Restart? The Limits of Early Failure Prediction in Coding Agents](https://arxiv.org/abs/2610.35971v1)

Srinath Srinivasan, Lunxiao Li, Tim Menzies, Wesley Assunção · Manuscrito en arXiv · 2026-10-26 · pp. 1-2, 5 y 9

Compara continuar con abandonar y reiniciar al mismo presupuesto. Distingue elegir tareas difíciles de elegir el mejor intento en una tarea. Predice abandono con su modelo y sus presupuestos. No decide el umbral de este prototipo.

### B4 · [Loop Engineering: Version-Bound, Evidence-Gated Coordination for Production Coding Agents](https://arxiv.org/abs/2611.18571v1)

Yupeng Pang, Meiling Chen, Yang Yang, Wei Fu · Manuscrito en arXiv · 2026-07-24 · pp. 9-11, archivo data/sanitized-events.csv

Cinco autorizaciones de prueba asociadas a versiones, tres ensayos verificados y dos paradas. El caso C documenta un cambio de versión y un cierre humano. Un proveedor informa sobre su propia operación. La traza anonimizada permite reconstruir los estados, sin comprobar el repositorio original.

### B9 · [Wink: Recovering from Misbehaviors in Coding Agents](https://arxiv.org/abs/2602.17037v2)

Rahul Nanda, Chandra Maddila, Smriti Jha, Euna Mehnaz Khan, Matteo Paltenghi, Satish Chandra · Manuscrito en arXiv · 2026-02-20 · pp. 1-3 y 5-7

Wink estudia reintentos y mecanismos para ayudar a retomar el trabajo. La categoría de repetición se define con otros criterios. No estima un error universal de la segunda llamada.

### B14 · [Knowing When to Stop: The Evidence-Action Gap in Coding Agents](https://arxiv.org/abs/2610.31895v2)

Tianyu Chen, Xinran Zhao, Vijay Viswanathan, Shoubin Yu, Mingyuan Zhou, Tongshuang Wu · Manuscrito en arXiv · 2026-10-27 · pp. 1-4 y 7-9

ImpasseBench separa evidencia de un obstáculo externo y decisión de pedir ayuda. Inyectar obstáculos en un banco no mide su frecuencia en proyectos habituales.

### C1 · [Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?](https://arxiv.org/abs/2602.11988v3)

Thibaud Gloaguen, Niels Mündler-Sasahara, Mark Niklas Müller, Veselin Raychev, Martin Vechev · Manuscrito en arXiv · 2026-09-29 · pp. 1-2, 6-8

En los escenarios de los autores, el contexto adicional no mejoró en general la resolución y el costo promedio de inferencia aumentó más de 20 %. Los archivos, modelos y forma de tarificar importan. La cifra no se transfiere al producto.

### C2 · [Do Context Files Help Coding Agents? A Two-Agent Ablation Study on Real Repositories](https://arxiv.org/abs/2607.27250v1)

Prakhar Khatri · REALM 2026, taller ACL · 2026-07-28 · pp. 1-3 y 8 · [Edición](https://aclanthology.org/2026.realm-1.5/)

Ensayo con dos agentes y 288 ejecuciones evaluadas de 17 tareas. No detectó un cambio de corrección atribuible a cómo se suministró la guía. Los márgenes disponibles permiten que existan diferencias más pequeñas.

### C3 · [Do They Do as They Are Told? Investigating Coding Agents' Adherence to Explicit Instructions in Context Files](https://arxiv.org/abs/2611.13709v1)

Gianmario Voria, Yutaro Kashiwa, Gemma Catolino, Fabio Palomba · Manuscrito en arXiv · 2026-11-10 · pp. 1-2 y estudio de cumplimiento

Las obligaciones explícitas de los archivos de contexto y sus tasas de observancia varían según el tipo de regla y el agente. Un commit no registra necesariamente todo lo que hizo el agente.

### C4 · [Do Coding Agents Follow AGENTS.md? The Effect of Policy Wording on Instruction Compliance](https://arxiv.org/abs/2611.04367v1)

Rikuto Tsuchida, Youmei Fan, Kazumasa Shimari, Raula Gaikovina Kula, Kenichi Matsumoto · Manuscrito en arXiv · 2026-11-03 · pp. 1-3

La forma de redactar la misma política cambió el seguimiento en 86 tareas y cuatro combinaciones de modelo e interfaz. Una política por vez. No identifica por sí sola el efecto de la longitud.

### C7 · [On the Impact of AGENTS.md Files on the Efficiency of AI Coding Agents](https://arxiv.org/abs/2601.20404v2)

Jai Lal Lulla, Seyedmoein Mohsenimofidi, Matthias Galster, Jie M. Zhang, Sebastian Baltes, Christoph Treude · ICSE JAWs 2026, taller según manuscrito · 2026-03-30 · pp. 1, 3-4, tabla 1

En 124 solicitudes de cambio de diez repositorios, la mediana de tiempo pasó de 98.57 a 70.34 segundos con guía y la de tokens de salida de 2,925 a 2,440. La mediana de tokens de entrada subió. La revisión de tareas no es una comprobación completa de corrección.

### C10 · [Canaries in the Harness: Investigating Instruction Compliance in Coding Agents](https://arxiv.org/abs/2612.30697v1)

Christoph Treude · Manuscrito en arXiv · 2026-12-18 · pp. 1 y 3-5

Una obligación sencilla puede ser una señal para algunas omisiones verificables y una señal débil para otras. Pasar una regla centinela no acredita obediencia general.

### D7 · [Quality, Not Just Outcome: A Structural Scoring Framework for Selecting Coding-Agent Trajectories for Supervised Fine-Tuning](https://arxiv.org/abs/2610.13152v1)

Sida Li, Yuanxin Liu, Shicheng Li, Linli Yao, Xu Sun, Haoli Bai, Xiaohui Li · Manuscrito en arXiv · 2026-10-09 · pp. 1-3

Una solución útil puede contener inspecciones repetidas. El resultado y la calidad del recorrido son dimensiones diferentes. Estudia la selección de datos para entrenamiento, sin intervenir en la parada de esta tarea.

### D10 · [A First Look at Coding Agents' Compliance with AI Contribution Rules in Open-Source Communities](https://arxiv.org/abs/2607.26819v1)

Wenhao Yang, Runzhi He, Minghui Zhou · Manuscrito en arXiv · 2026-07-29 · pp. 1-3, 6-7

Prueba reglas de contribución de proyectos y distingue obligaciones de verificación de aquellas que requieren intervención humana. Las políticas de contribución abarcan decisiones que el monitor propuesto no observa.

### D11 · [Analyzing and Mitigating Cost-Inefficient Behaviors in Coding Agents](https://arxiv.org/abs/2609.30725v4)

Yiran Hu, Nan Jiang, Shanchao Liang, Anik Dey, Yi Wu, Lin Tan · Manuscrito en arXiv · 2026-12-17 · pp. 1-3 y evaluación de costos

Estudia 1,200 trayectorias en cuatro configuraciones. Algunas intervenciones agregan costo aunque reduzcan trabajo en un paso. El gasto final depende del modelo y del conjunto de herramientas.

### D14 · [Runtime Intervention for Reliable Coding Agents](https://arxiv.org/abs/2612.32257v1)

Zhonghao Jiang, Haoye Wang, Jiakun Liu, Meng Yan, David Lo, Zhongxin Liu · Manuscrito en arXiv · 2026-12-19 · pp. 1-3 y evaluación

ProcPilot compara corrección durante la ejecución y guía textual en tareas de software. Requiere mecanismos adicionales de supervisión. No establece el efecto de un único hook binario.

## Estudios adicionales de la búsqueda dirigida

### E1 · [Looping Is Not Reliability: State-Bound Evidence and Typed Revision Contracts for Agentic Code Repair](https://arxiv.org/abs/2607.24604v3)

Xueping Gao, Jianwei Yang, Qiang Yang · AgenticDev 2026, taller ACM · 2026-10-04 · pp. 5-6, 10, tabla 8 · [Edición](https://doi.org/10.1145/3843282.3844438)

Gao y colegas comparan evidencia anterior y actual desde programas inicialmente correctos. En una réplica, 34 de 135 derivaciones frente a 4 de 135 dañaron el resultado. StateSeal vincula evidencia con el candidato. Los ensayos en repositorios dieron resultados más heterogéneos. Los autores conservan internamente los datos completos de la comparación numérica.

### E2 · [Understanding Software Engineering Agents: A Study of Thought-Action-Result Trajectories](https://arxiv.org/abs/2506.18824v2)

Islem Bouzenia, Michael Pradel · ASE 2025, IEEE/ACM · 2025-10-08 · pp. 3, 5, 8-10 · [Edición](https://doi.org/10.1109/ASE63991.2025.00234)

Bouzenia y Pradel analizan 120 trayectorias y 2,822 iteraciones. Describen repetición asociada a fallos. Sus anotaciones incluyen semántica. Nuestro conteo usa igualdad exacta y otro conjunto.

### E3 · [Instruction Adherence in Coding Agent Configuration Files: A Factorial Study of Four File-Structure Variables](https://arxiv.org/abs/2605.10039v1)

Damon McMillan · Manuscrito en arXiv · 2026-05-11 · pp. 1-2 y 7-12

Estudio factorial de 1,650 sesiones. No detectó efectos robustos de los cuatro factores estructurales de archivo sobre la anotación evaluada. La ausencia de un contraste detectable por posición deja incertidumbre. La variable objetivo es estrecha.

### E4 · [TurnCost: Turns, Not Observations: Cache-Aware Loop Engineering for Coding Agents](https://arxiv.org/abs/2610.15093v1)

Pramod Kumar, Raj Kumar Pandey · PromptOps 2026, taller ACM · 2026-10-10 · pp. 1-3 y método de costos · [Edición](https://doi.org/10.1145/3843779.3844635)

En 600 trayectorias se simula el costo de reutilizar prefijos. Contar todos los tokens al mismo precio cambia el cálculo. La caché real del proveedor, su tarificación y el prefijo compartido pueden variar.

### E5 · [guardscope: Measuring Which Actions Runtime Controls Check in LLM Agent Systems](https://arxiv.org/abs/2611.15223v1)

Kentaroh Toyoda, Alex Leung, Bhuvaneswari U · Manuscrito en arXiv · 2026-11-11 · pp. 1-4

guardscope contrasta decisiones registradas con acciones observadas fuera del monitor. Inspira la verificación independiente del árbol de Git. La cobertura depende de dónde se integra el mecanismo. Aquí la referencia independiente es Git.

### E6 · [A Deterministic Control Plane for LLM Coding Agents](https://arxiv.org/abs/2606.26924v1)

Padmaraj Madatha · Manuscrito en arXiv · 2026-06-25 · pp. 1-4 y sec. 4.5

Rel(AI)Build propone fases y trazabilidad verificables alrededor de agentes de programación. Sus pruebas de conformidad no miden productividad de usuarios.

### E7 · [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793v3)

John Yang, Carlos E. Jimenez, Alexander Wettig, Kilian Lieret, Shunyu Yao, Karthik Narasimhan, Ofir Press · NeurIPS 2024 · 2024-11-11 · pp. 2-6 y apéndices · [Edición](https://proceedings.neurips.cc/paper_files/paper/2024/hash/5a7c947568c1b1328ccc5230172e1e7c-Abstract-Conference.html)

Describe SWE-agent y cómo su interfaz influye en las acciones disponibles. Da contexto a las cuatro entregas estudiadas. Las cuatro entregas públicas son históricas y no describen productos actuales.

### E8 · [How Many Instructions Can LLMs Follow at Once?](https://arxiv.org/abs/2507.11538v1)

Daniel Jaroslawicz, Brendan Whiting, Parth Shah, Karime Maamari · Manuscrito en arXiv · 2025-07-15 · pp. 1-4

IFScale varía la cantidad de instrucciones y comprueba restricciones específicas en la salida. Añadir instrucciones obligatorias difiere de alargar el texto con notas ajenas a la decisión.

## Fundamentos y trabajos de referencia

### F1 · [Schneider (2000) · Enforceable Security Policies](https://www.cs.cornell.edu/fbs/publications/EnfSecPols.pdf)

Artículo de revista · PDF pp. 2, 4-7 · [Edición](https://doi.org/10.1145/353323.353382)

Un monitor puede impedir acciones observables que producirían una secuencia prohibida. La acción debe llegar al punto de control a tiempo. La regla puede estar mal definida.

### F2 · [Alpern y Schneider (1985) · Defining Liveness](https://www.cs.cornell.edu/fbs/publications/DefLiveness.pdf)

Artículo de revista · pp. 181-182 · [Edición](https://doi.org/10.1016/0020-0190(85)90056-0)

Evitar un suceso incorrecto y lograr eventualmente un resultado deseado son propiedades diferentes. Una secuencia acotada no determina por sí sola el progreso futuro.

### F3 · [Segoufin (2006) · Automata and Logics for Words and Trees over an Infinite Alphabet](https://lsv.ens-paris-saclay.fr/~demri/Segoufin06.pdf)

Texto académico · PDF pp. 3-4, sección 3

Una máquina puede conservar identificadores en registros y compararlos para decidir. El ejemplo de software es una abstracción inspirada en registros, sin reclamar una traducción formal de todas las operaciones.

### F4 · [Stanford Encyclopedia of Philosophy · Turing Machines](https://plato.stanford.edu/entries/turing-machine/)

Síntesis académica · Descripción de las máquinas y configuraciones

En una máquina de Turing importan control, memoria y posición de lectura. Un evento de herramienta resumido no identifica ese conjunto.

### F5 · [Liu y colegas (2024) · Lost in the Middle](https://aclanthology.org/2024.tacl-1.9/)

Artículo de revista · TACL, secciones 2 y 3 · [Edición](https://doi.org/10.1162/tacl_a_00638)

La recuperación depende de dónde está la información en algunas tareas largas. Estudia preguntas sobre documentos y búsqueda de claves. No es una prueba de obediencia en terminales.

### F6 · [Stanford Encyclopedia of Philosophy · Computability and Complexity](https://plato.stanford.edu/entries/computability/)

Síntesis académica · Secciones 2.2 y 2.4

No hay un algoritmo total que decida la parada de todo programa e input. No impide imponer presupuestos o resolver casos finitos específicos.

### F7 · [Turing (1936-1937) · On Computable Numbers, with an Application to the Entscheidungsproblem](https://www.cs.columbia.edu/~tal/3261/Turing_Paper_1936.pdf)

Artículo histórico · Secciones 1-3, configuración completa · [Edición](https://doi.org/10.1112/plms/s2-42.1.230)

Distingue la descripción finita del control y la cinta de la máquina. Para la formulación moderna del problema de parada se usa F6.

## Documentación, antecedentes de producto y datos

### T1 · [Governed Software · Doctrine-Driven Development](https://github.com/governed-software/doctrine-driven-development/blob/f290d8181cf7806ffe6e75e3ceb3efe3a32d9e67/README.md)

Método profesional · README, proceso de descubrimiento y menor prueba que refute

Definir la observación que cambiaría la primera decisión de construcción. El método guía la indagación. Su adopción no prueba la hipótesis técnica.

### T2 · [Git · githooks](https://git-scm.com/docs/githooks)

Documentación oficial · pre-commit

Git puede cancelar la creación de un commit antes de registrarlo. Un control local presupone que esa vía lo invoca. No rige todo servidor o herramienta.

### T3 · [Git · git-write-tree](https://git-scm.com/docs/git-write-tree)

Documentación oficial · Descripción

Genera un árbol a partir del índice. Permite comprobar el candidato exacto. Otros insumos y el entorno de ejecución quedan fuera del árbol.

### T4 · [GitHub · Troubleshooting required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

Documentación oficial · Revisión más reciente y candidato de integración

Una comprobación puede exigirse sobre un identificador de commit o una posible integración concreta. El proveedor define qué revisión cuenta. El laboratorio comprueba un árbol local.

### T5 · [Anthropic · Claude Code hooks reference](https://code.claude.com/docs/en/hooks)

Documentación oficial · PreToolUse, PostToolUse, PostToolUseFailure, Exit code 2

Hay decisiones previas y desenlaces diferenciados de éxito y fallo. El efecto de cada señal varía con el evento. Probar el proceso completo en la versión elegida.

### T6 · [OpenAI · Codex hooks](https://developers.openai.com/codex/hooks/)

Documentación oficial · Tool coverage, PreToolUse y PostToolUse

El proceso posterior de Bash puede aparecer con estado de salida distinto de cero. Algunas rutas de herramientas se excluyen. Un evento posterior por sí solo no es un comprobante de prueba superada.

### T7 · [Google · Antigravity hooks](https://antigravity.google/docs/hooks/)

Documentación oficial · Formato nativo, Execution failures, PreToolUse y PostToolUse

En hooks de usuario o espacio de trabajo se exige una decisión explícita para rechazar. Hay una política aparte para los de organización. Un fallo del proceso y una decisión de denegación no tienen el mismo significado. Distinguir también el formato de complementos.

### T8 · [OpenCode 2.3.2 · ToolHooks en el complemento de servidor](https://github.com/anomalyco/opencode/blob/v2.3.2/packages/plugin/src/promise/tool.ts)

Interfaz versionada · packages/plugin/src/promise/tool.ts, líneas 39-72

La interfaz declara execute.before, execute.after, un identificador y resultados completed o error. Los tipos no demuestran un veto real ni un contrato CLI intercambiable con los demás.

### T9 · [SWE-bench · Experiments](https://github.com/SWE-bench/experiments/blob/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/README.md)

Fuente primaria de datos · README y directorios evaluation/lite en revisión fija

Vincula las inscripciones a metadatos y archivos externos. De aquí se obtienen los resultados. Un enlace de inscripción no garantiza que el archivo esté disponible. Comprobar identificadores.

### T10 · [SWE-bench Lite](https://www.swebench.com/lite.html)

Referencia del banco · Alcance del subconjunto

La edición seleccionada contiene 300 problemas. Las repeticiones de una tarea entre entregas no son muestras independientes.

### T11 · [OpenHands · Incidencia 5355](https://github.com/OpenHands/OpenHands/issues/5355)

Reporte de usuario · Descripción de espera prolongada

Un usuario describe una detección de ciclo durante una espera. Ilustra un caso posible. No es evidencia de prevalencia ni de la versión actual.

### T12 · [arXiv · API User’s Manual](https://info.arxiv.org/help/api/user-manual.html)

Documentación oficial · Consultas, campos y paginación

Permite volver a ejecutar las consultas acotadas. El orden de relevancia puede cambiar.

### T13 · [Qwen2.5-Coder 1.5B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF)

Ficha del modelo · Revisión fijada en metodo/modelos.json

Identifica los pesos del modelo pequeño. Las cifras locales corresponden a Q4_K_M.

### T14 · [Qwen2.5-Coder 7B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF)

Ficha del modelo · Revisión fijada en metodo/modelos.json

Identifica los dos fragmentos de pesos del modelo grande. Pertenece a la misma familia que T13.

### T15 · [llama.cpp · Servidor de inferencia](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)

Documentación técnica · Completion y tokenize

Permite restringir la salida a letras y contar tokens. Los cálculos pueden variar entre compilaciones. La usada se indica por separado.

### T16 · [SWE-bench · Incidencia 250](https://github.com/SWE-bench/experiments/issues/250)

Reporte de mantenimiento · Correspondencia entre registros y trayectorias

Algunos rótulos de registros y trayectorias se han confundido. Los metadatos de cada entrega se verifican individualmente. No se atribuye el problema a todas.

### T17 · [StateSeal 0.1.1](https://github.com/hellogxp/stateseal/blob/9759dda43d79364732827024c40f71c53008a81c/README.md)

Código y documentación del antecedente · README de la versión del artículo E1

Distingue candidato, comprobación y autorización vinculada a estado. La rama actual puede tener un alcance diferente. Los experimentos originales no se ejecutaron aquí.

### T18 · [Statewright](https://github.com/statewright/statewright/blob/714e8209db36aa60652cf42683111db247c4e9e5/README.md)

Proyecto de software · README, modelo por fases e integraciones

Describe fases con herramientas, controles y transiciones para varios clientes. Es lo que declara el proyecto en la revisión indicada. Sin ensayo comparativo local.

### T19 · [OpenClaw · Tool-loop detection](https://docs.openclaw.ai/tools/loop-detection)

Documentación de producto · Cómo funciona y esperas intencionadas

Distingue aviso, tope y herramientas cuya repetición está prevista. Es un precedente de diseño. Sus umbrales no son una recomendación transferible.

### T20 · [pre-commit](https://pre-commit.com/)

Documentación de producto · Uso con archivos preparados

Ofrece una base práctica para lanzar comprobaciones al hacer commit. La alternativa local usó Git directamente.

### T21 · [Agent Done or Not](https://github.com/mohamedzhioua/agent-done-or-not/blob/a598ca503d14f861815c4e818dfbad650bbf9474/README.md)

Proyecto de software · README, comprobación al finalizar

El proyecto exige evidencia reciente antes de declarar una tarea terminada. El fin de un turno y la creación de un commit son puntos de control distintos.

### T22 · [Pang y colegas · Datos del caso C](https://arxiv.org/abs/2611.18571v1)

Datos complementarios de B4 · Archivo fuente, data/aggregate-evidence.csv y data/sanitized-events.csv

Permiten reconstruir vigencia, cambio, parada y cierre humano a partir de dos alias. Un solo proceso divulgado por sus autores. No se tiene acceso al sistema original.

### T23 · [SWE-bench · Resultados y secuencias de las cuatro entregas](https://github.com/SWE-bench/experiments/tree/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/lite)

Datos complementarios de T9 · Inscripciones Lite de SWE-agent en 2024

Se preservan huellas y secuencias de igualdad de cada archivo con resultados registrados. Los resultados se toman del evaluador publicado. El protocolo no vuelve a ejecutar los parches.

## Ampliación tras recibir el contrato de la 5-tupla

Tres fuentes adicionales corresponden al segundo documento. Se conservan aparte de las 59 fichas iniciales para poder reconstruir el orden de la investigación. [Metadatos, localizadores y huellas](referencias-contrato.csv) · [Contraste del contrato](../contrato/Dictamen.md).

### K1 · [Reactive Turing Machines](https://doi.org/10.1016/j.ic.2013.08.010)

Jos C. M. Baeten, Bas Luttik y Paul van Tilburg · Information and Computation, 231, 143-166, 2013 · [Versión 5, definición 2.1, p. 3](https://arxiv.org/pdf/1104.1738v5#page=3)

Fundamento académico de las transiciones con acciones observables. Ilustra en qué consiste la unicidad de la transición concreta. Su modelo no determina las decisiones de presupuesto, persistencia o compatibilidad entre clientes del proyecto.

### K2 · [State Chart XML, W3C](https://www.w3.org/TR/scxml/#SelectingTransitions)

Recomendación del W3C · Sección de selección de transiciones

Ofrece un precedente normativo de cómo especificar conflictos y prioridades entre transiciones. El proyecto no utiliza SCXML y puede adoptar otra política inequívoca.

### K3 · [Narrowing, TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions)

Referencia de lenguaje · Uniones discriminadas y comprobación exhaustiva

Justifica la distinción de estructuras `pre` y `post` en el compilador. Los tipos no validan por sí solos los datos leídos desde un archivo o un adaptador en ejecución. El comportamiento del control posterior de Git usa además T2 del primer corte.

