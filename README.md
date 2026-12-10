# Consulta de calificaciones

Consulta por DNI de las unidades didácticas del IESTP Luciano Castillo Colonna.

El período 2026-20 incluye Gestión de Base de Datos (II, 26 alumnos) y Gestión de Servicios de TI (VI, 19 alumnos). Desarrollo de Aplicaciones Móviles (IV) se retiró temporalmente hasta publicar sus promedios; al regenerarla con `update-grades.mjs ... IV` vuelve a aparecer. Los registros anteriores se conservan en una opción independiente.

## Criterios

- Menos de 7: sin derecho a recuperación.
- De 7 a 12: corresponde recuperación.
- De 13 a 20: aprobado.
- La recuperación registrada determina la nota final y conserva el promedio previo como antecedente.
- DPI se mantiene como condición independiente.
- En 2026-20 se publican las notas oficiales calculadas a partir de 5 indicadores en II, 4 en IV y 5 en VI. El promedio conserva la precisión de los indicadores y se redondea al entero desde 0,5.
- El test y el examen de II se integran en I.4 e I.5; el proyecto de IV en I.3 e I.4; y el DNS de VI en I.4 e I.5.

## Actualizar datos

La entrada del generador es un archivo privado fuera del repositorio. No publicar registros sin cifrar, archivos de notas ni capturas de consultas individuales.

```sh
node scripts/update-grades.mjs /ruta/privada/registros.json
```

Cada curso incluye `course`, `module` y `students`. Cada estudiante contiene DNI, nombre, los indicadores consolidados, promedio exacto, promedio redondeado, nota final, recuperación y condición. El generador comprueba que la nota final corresponda al promedio de los indicadores o a la recuperación registrada.

El generador conserva los períodos anteriores y utiliza el formato PBKDF2-SHA256 y AES-GCM compatible con el navegador. Las actividades de origen se conservan en los registros privados; el portal muestra únicamente la nota final, su descripción en letras y la condición; las notas por indicador no se publican. GitHub Pages publica la rama `main` desde la raíz.
