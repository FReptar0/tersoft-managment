# WBS Import Templates

Esta carpeta contiene plantillas CSV para importar estructuras de desglose de trabajo (WBS) al sistema.

## Archivos Disponibles

### 1. `wbs-template.csv` - Plantilla Básica
Plantilla simple con una estructura de proyecto típica de 4 fases. Ideal para:
- Proyectos pequeños y medianos
- Primer contacto con la funcionalidad de importación
- Base para crear tu propia estructura

**Contenido:**
- 20 tareas organizadas en 4 fases principales
- Ejemplos de jerarquía de hasta 3 niveles (1, 1.1, 1.1.1)
- Descripciones claras de cada tarea

### 2. `wbs-test-example.csv` - Ejemplo Completo
Ejemplo exhaustivo de un proyecto de desarrollo de software completo. Ideal para:
- Proyectos complejos con múltiples niveles
- Probar la funcionalidad de importación masiva
- Referencia de buenas prácticas en estructuración WBS

**Contenido:**
- 70+ tareas organizadas en 7 fases principales
- Jerarquía de hasta 4 niveles (1, 1.1, 1.1.1, 1.1.1.1)
- Cobertura completa del ciclo de vida de desarrollo

## Formato CSV Requerido

El archivo CSV debe tener exactamente 3 columnas en este orden:

```csv
Code,Name,Description
1,Tarea Principal,Descripcion de la tarea
1.1,Subtarea,Descripcion de la subtarea
1.1.1,Sub-subtarea,Descripcion mas detallada
```

**Nota:** Los encabezados deben ser en inglés (`Code,Name,Description`) pero el contenido puede estar en español sin acentos ni caracteres especiales.

### Reglas de Formato

1. **Code** (Obligatorio)
   - Código WBS en formato numérico con puntos: `1`, `1.1`, `1.1.1`, `2.3.4`
   - Define la jerarquía automáticamente
   - Una tarea `1.1.1` será hija de `1.1`, que es hija de `1`

2. **Name** (Obligatorio)
   - Nombre de la tarea o entregable
   - Evitar acentos y caracteres especiales
   - Máximo recomendado: 100 caracteres

3. **Description** (Opcional)
   - Información adicional sobre la tarea
   - Puede estar vacía
   - Evitar acentos y caracteres especiales
   - Si contiene comas, debe estar entre comillas: `"Descripcion con, comas"`

## Ejemplos de Uso

### Estructura Simple
```csv
Code,Name,Description
1,Planificacion,Fase inicial del proyecto
1.1,Analisis,Analisis de requisitos
1.2,Diseno,Diseno de solucion
2,Ejecucion,Implementacion del proyecto
```

### Estructura con Multiples Niveles
```csv
Code,Name,Description
1,Backend,Desarrollo del servidor
1.1,API,Desarrollo de API REST
1.1.1,Autenticacion,Endpoints de login y registro
1.1.2,Usuarios,CRUD de usuarios
1.2,Base de Datos,Modelado de datos
```

## Consejos para Crear tu Propia Estructura

1. **Planifica antes de crear**: Define las fases principales del proyecto
2. **No excedas 4-5 niveles**: Más de 5 niveles dificulta la gestión
3. **Usa nombres descriptivos**: Evita abreviaturas confusas
4. **Mantén coherencia**: Todas las tareas de un mismo nivel deben tener similar granularidad
5. **Incluye descripciones**: Ayudan a entender el alcance de cada tarea

## Importación en el Sistema

Para importar un archivo WBS:

1. Ve a la vista de Tareas de un proyecto
2. Haz clic en "Importar WBS"
3. Descarga una plantilla si es necesario
4. Selecciona tu archivo CSV
5. Haz clic en "Importar Tareas"

El sistema validará:
- Formato de códigos WBS
- Campos obligatorios
- Jerarquía correcta
- Duplicados

## Solución de Problemas

### Error: "Código WBS inválido"
- Verifica que los códigos sean numéricos con puntos (1.1, no 1-1)
- No uses letras en los códigos WBS

### Error: "Jerarquía inconsistente"
- Asegúrate de que todas las tareas padre existan
- Ejemplo: No puedes tener `1.1.1` sin tener `1.1` y `1`

### Error: "Campos obligatorios faltantes"
- Verifica que todas las filas tengan Código WBS y Nombre
- La Descripción puede estar vacía

## Recursos Adicionales

- [Documentación de WBS en Wikipedia](https://es.wikipedia.org/wiki/Estructura_de_descomposici%C3%B3n_del_trabajo)
- [Guía de usuario del sistema](../docs/user-guide.md)
- [Preguntas frecuentes](../docs/faq.md)
