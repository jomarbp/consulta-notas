# Consulta de calificaciones

Consulta por DNI de las unidades didácticas del IESTP Luciano Castillo Colonna.

El período 2026-20 incluye Gestión de Base de Datos (II, 26 alumnos), Desarrollo de Aplicaciones Móviles (IV, 24 alumnos) y Gestión de Servicios de TI (VI, 19 alumnos). Los registros anteriores se conservan en una opción independiente.

## Criterios

- Menos de 7: sin derecho a recuperación.
- De 7 a 12: corresponde recuperación.
- De 13 a 20: aprobado.
- La recuperación registrada determina la nota final y conserva el promedio previo como antecedente.
- DPI se mantiene como condición independiente. Un promedio provisional no se presenta como nota final cerrada.

## Actualizar datos

La entrada del generador es un archivo privado fuera del repositorio. No publicar registros sin cifrar, archivos de notas ni capturas de consultas individuales.

```sh
node scripts/update-grades.mjs /ruta/privada/registros.json
```

El generador conserva los períodos anteriores y utiliza el formato PBKDF2-SHA256 y AES-GCM compatible con el navegador. GitHub Pages publica la rama `main` desde la raíz.
