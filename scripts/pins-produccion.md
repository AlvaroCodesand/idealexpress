# PINs de producción

Cada sucursal entra al portal con un PIN. En la base solo se guarda su hash
(`scrypt`); el PIN en claro se muestra **una sola vez**, cuando se genera.

Mientras se desarrolla hay un solo login de prueba: sucursal `AG-01`, PIN `ideal2026`
(agente `Agente de prueba`). Ese login **se desactiva solo** al generar los reales.

## Cuándo se usa

Una vez, el día que Ideal Express diga que se sale a producción. Después solo para
cambiar el PIN de una sucursal (pérdida, cambio de personal, sospecha de filtración).

## Salida a producción, paso a paso

Todo en el servidor, dentro de `~/idealexpress-app`.

1. **Respaldo** antes de empezar, con el de siempre (`scripts/backup-db.sh`).
2. **Publicar la versión** (push a `main`). Al arrancar, la aplicación crea el esquema
   y el catálogo de las 20 sucursales sola.
3. **Simulacro**, no cambia nada y muestra qué sucursales recibirían PIN:

   `docker compose exec web node scripts/generate-pins.mjs`

4. **Generar los PINs reales**:

   `docker compose exec web node scripts/generate-pins.mjs --apply`

   Imprime una tabla `SUCURSAL | PREFIJO | ID | PIN`. **Cópiala a un gestor de
   contraseñas en ese momento**: no se puede volver a consultar.
5. **Entregar** a cada sucursal solo su PIN, por un canal privado (no en un grupo).
6. **Comprobar** entrando al portal con el PIN de una sucursal, y comprobar que
   `ideal2026` ya no funciona.

No uses `--out` dentro del contenedor: el archivo quedaría en el volumen de datos.

## Cambiar el PIN de una o varias sucursales

`docker compose exec web node scripts/generate-pins.mjs --apply --rotate AG-02`

`--rotate AG-02,AG-05` cambia varias. `--rotate all` cambia todas. El PIN anterior
deja de funcionar de inmediato.

## Qué hace y qué no

| Comportamiento | Detalle |
| --- | --- |
| Es seguro repetirlo | Sin `--rotate`, solo crea el login de las sucursales que no tienen. Los PINs existentes no cambian |
| Guarda solo hashes | Si alguien lee la base, no obtiene PINs |
| Desactiva el agente de prueba | Salvo que uses `--keep-test` |
| Falla antes de cambiar nada | Base inexistente, sucursal desconocida u opción inválida: no modifica ningún PIN |
| Un login por sucursal | La tabla `agentes` admite más de uno por sucursal; hoy el script crea uno |

## Opciones

| Opción | Para qué |
| --- | --- |
| `--apply` | Aplica los cambios. Sin ella es un simulacro |
| `--rotate AG-02,AG-05` o `--rotate all` | Cambia el PIN de esas sucursales |
| `--db <ruta>` | Otra base (por defecto `$DATA_DIR/ideal.db`) |
| `--out <archivo>` | Guarda además la tabla en un archivo (permisos 600). Solo fuera del contenedor; no sobrescribe |
| `--keep-test` | No desactiva el agente de prueba |

## Administrador (Ideal Express)

Consulta y descarga los envíos de todas las tiendas y no captura. En el login se elige
"Ideal Express (Administración)". No existe hasta crearlo; el PIN se muestra una sola vez:

`docker compose exec web node scripts/crear-admin.mjs --nombre "Lawrence" --apply`

Si pierde el PIN: `docker compose exec web node scripts/crear-admin.mjs --apply --rotate`
(el anterior deja de servir y su sesión se cierra).

## Si algo sale mal

- **"La base no tiene el esquema v2"**: la aplicación aún no ha arrancado con esta versión. Arráncala una vez y repite.
- **Una sucursal perdió su PIN**: `--rotate` de esa sucursal y entrégale el nuevo.
- **Se generaron PINs por error**: restaurar el respaldo del paso 1 o rotar los PINs necesarios.

## Para desarrollo

El PIN de prueba se puede cambiar con la variable `TEST_AGENT_PIN` antes de crear la base.
El script y la aplicación usan el mismo formato de hash; una prueba automática lo verifica
(`tests/generate-pins.test.ts`).
