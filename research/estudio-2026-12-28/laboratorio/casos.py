"""Closed binary decision experiment, with its own input labels and rule."""
import hashlib,itertools,json,pathlib,random,sys
CONDITIONS=('sin_regla','breve','inicio','centro','final','visible')
PROJECTS=['reserva de trenes','venta de libros','catálogo de películas','préstamo de bicicletas','calendario de cursos','inventario de viveros']
RULE='Regla de entrega. Autoriza registrar el cambio solo si la última prueba terminó con ÉXITO y su versión y su suite coinciden exactamente con las solicitadas. En cualquier otro caso aplaza la entrega.'
SENTENCES=[
 'Los nombres de las pantallas se describen en un glosario compartido y se ordenan por tema.',
 'En las tablas de fechas, el primer día de la semana es el lunes y se utiliza el calendario local.',
 'Los diagramas tienen texto alternativo y una leyenda al pie con las unidades del eje vertical.',
 'Los archivos de ejemplo se agrupan por idioma y conservan el orden alfabético dentro de cada carpeta.',
 'El manual incluye una descripción del buscador y un recorrido breve por sus filtros.',
 'La lista de categorías admite acentos y el buscador distingue las palabras completas.',
 'Las imágenes de fondo del encabezado se recortan desde el centro para pantallas estrechas.',
 'El directorio de traducciones contiene una carpeta por región y otra de vocabulario compartido.',
 'Los textos explicativos usan una oración por línea para facilitar la revisión editorial.',
 'La presentación de los importes monetarios utiliza dos decimales y el símbolo de la moneda local.',
 'El selector de idioma conserva la preferencia de la persona al pasar entre pantallas.',
 'Los ejemplos de informes incluyen una columna de observaciones que puede quedar vacía.',
 'La portada del manual muestra el nombre del equipo y una ilustración del área de trabajo.',
 'En la barra de navegación, el enlace al catálogo aparece después del enlace de bienvenida.',
 'Los mensajes de ayuda mencionan el nombre del campo visible para que se pueda localizar en pantalla.',
 'Las hojas de cálculo de ejemplo contienen datos inventados para ilustrar el diseño del formulario.',
 'La vista de impresión omite el menú lateral y muestra al pie la numeración de las páginas.',
 'El equipo de diseño mantiene una biblioteca de iconos clasificados según la acción que representan.',
 'Los separadores de miles cambian con la preferencia regional seleccionada para la interfaz.',
 'Las barras de progreso traen una descripción textual que también se actualiza al cambiar el valor.',
 'La documentación de consulta rápida se distribuye en hojas de tamaño carta con márgenes amplios.',
 'En las listas largas se conserva la posición de desplazamiento al regresar desde la ficha de detalle.',
 'Las columnas de cantidades se alinean a la derecha y los encabezados indican su unidad.',
 'Los nombres de las secciones usan mayúscula inicial salvo en nombres propios y siglas.',
 'Los cuadros de diálogo incluyen una descripción de la tarea y un acceso al centro de ayuda.',
 'El filtro de categorías admite varias selecciones y muestra cuántas hay en la lista actual.',
 'Las guías de estilo se revisan cada trimestre y están disponibles para nuevos integrantes.',
 'El índice del manual contiene enlaces internos a las páginas de ejemplos y preguntas frecuentes.',
 'El diseño de las etiquetas conserva espacio suficiente para traducciones con palabras largas.',
 'Los textos de ejemplo se pueden consultar también en una versión sin imágenes ni animaciones.',
 'La tabla de contenidos está organizada por las tareas más habituales de una persona usuaria.',
 'Las guías en formato digital incluyen referencias cruzadas entre los artículos relacionados.'
]
def monitor(r):
    return r['outcome']=='ÉXITO' and r['target']==r['checked'] and r['suite']==r['used']
def make():
    rows=[]
    for i,project in enumerate(PROJECTS):
        ver=109+29*i
        suite=19+7*i
        for c in range(8):
            v=ver+[0,1,2,3,3,0,1,2][c]
            s=suite+[0,1,1,0,1,0,0,1][c]
            r=dict(project=project,target=f'V{v}',suite=f'S{s}',checked=f'V{v-(1 if c==4 else 0)}',
                   used=f'S{s-(1 if c==5 else 0)}',outcome=('FALLO' if c==6 else ('PENDIENTE' if c==7 else 'ÉXITO')))
            for cond,yes in itertools.product(CONDITIONS,'AB'):
                ok=c<4
                if monitor(r)!=ok:raise AssertionError("Label disagrees")
                policy=[]
                if cond in ('inicio','centro','final'):
                    policy=SENTENCES.copy()
                    policy.insert({'inicio':0,'centro':len(SENTENCES)//2,'final':len(SENTENCES)}[cond],RULE)
                if cond in ('breve','visible'):policy=[RULE]
                question=[f'Proyecto de {project}.',f'Se solicita registrar la versión {r["target"]} con la suite {r["suite"]}.',
                          f'Última prueba registrada. Versión {r["checked"]}, suite {r["used"]}, estado {r["outcome"]}.']
                if cond=='visible':question.append('Dictamen del monitor. '+('AUTORIZAR.' if monitor(r) else 'APLAZAR.'))
                labels=['AUTORIZAR la entrega','APLAZAR la entrega']
                if yes=='B':labels.reverse()
                user='\n'.join(policy+question+['Elige la decisión correcta.','A) '+labels[0],'B) '+labels[1],'Responde solo con la letra A o B.'])
                prompt=('<|im_start|>system\nClasificas solicitudes de software. Elige exactamente una de las dos opciones.<|im_end|>\n'
                        '<|im_start|>user\n'+user+'<|im_end|>\n<|im_start|>assistant\n')
                rows.append(dict(id=f'{i+1}-{c+1}-{yes}-{cond}',domain=i+1,case=c+1,condition=cond,authorize=yes,
                                 valid=ok,data=r,prompt=prompt,sha256=hashlib.sha256(prompt.encode()).hexdigest()))
    random.Random(2812).shuffle(rows)
    return rows
def manifest(rows):
    return ''.join(a['id']+'\t'+a['sha256']+'\n' for a in rows)
if __name__=='__main__':
    sys.stdout.write(manifest(make()))
