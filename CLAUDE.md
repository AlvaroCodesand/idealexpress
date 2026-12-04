# Ideal Express: código y operación

Sitio público y portal de agentes de Ideal Express (paquetería de Milwaukee a México). Este repositorio es la carpeta `demo/` del proyecto; los documentos del cliente están fuera, en `../docs/`.

## Producción

- URL: `https://idealexpress.codesand.online` (Nginx con SSL hacia `127.0.0.1:3200`; sitio en `/etc/nginx/sites-available/idealexpress`).
- VPS OVHcloud `15.235.41.249`, usuario `ubuntu`, app en `~/idealexpress-app`. Comparte servidor con Puntabase y otras landings: los límites de `docker-compose.yml` (memoria, CPU y rotación de logs) protegen a los demás.
- **Un push a `main` publica.** `.github/workflows/deploy.yml` corre lint, tipos, pruebas y `npm audit --omit=dev`; si pasan, compila la imagen, la sube por SSH (secreto `DEPLOY_SSH_KEY`) y reinicia el contenedor `idealexpress-web`. Se trabaja en ramas.
- La base vive en el volumen `ideal_data` (`/app/data/ideal.db`). Respaldo cada 6 h con `scripts/backup-db.sh` hacia `/home/ubuntu/backups/idealexpress/` (7 días).

## Comprobar un cambio

`npm test && npx tsc --noEmit && npm run lint`. Si el cambio toca dependencias, `next.config.ts` o el `Dockerfile`, pruébalo además en el contenedor (`docker build` y `docker compose -p <nombre> up` con un volumen de prueba): la compilación de producción se comporta distinto que `next dev` (ver **Trampas**).

## Sitio público

- Navegación visible: Inicio, Tiendas y Sucursales (`/agentes`), Contacto, Portal Agentes y WhatsApp. `/tarifas`, `/como-enviar`, `/calendario` y `SeasonAlert` siguen en el código, ocultas hasta que el cliente las pida.
- Marca: Archivo (títulos), DM Sans (texto), JetBrains Mono (folios y precios). Colores `#0E283F`, `#1E3A5F`, `#7BA029` / `#8FB838`, fondo `#FAF8F5`.
- Barra de calidad: Lighthouse móvil con Accesibilidad, Prácticas y SEO en 100 y Rendimiento ≥ 96. El mapa (Leaflet) se carga diferido con `IntersectionObserver`.

## Portal de agentes (`/portal`)

- **Login:** un PIN por sucursal (hash scrypt, `src/lib/pin.ts`) y cookie de sesión firmada (`src/lib/session.ts`), con tope de intentos. Hoy solo existe el PIN de prueba `ideal2026` de El Correcaminos Multiservicios; los reales se generan con `scripts/generate-pins.mjs` (instrucciones en `scripts/pins-produccion.md`), que desactiva el de prueba.
- **Administrador:** en el login, "Ideal Express (Administración)" (`agentId: "ADMIN"`) con su propio PIN, en la tabla `administradores` (aparte de las sucursales: no sale en el directorio ni tiene folios). Ve y descarga los envíos de todas las tiendas (`?tienda=AG-xx` para filtrar) y no captura: `POST /api/envios` y `/api/envios/siguiente` le dan 403. No se siembra; se crea con `node scripts/crear-admin.mjs --nombre "…" --apply` (muestra el PIN una vez; `--rotate` lo cambia).
- **Quién ve qué:** cada tienda ve solo sus envíos (la API toma la tienda de la sesión e ignora lo que pida la URL); los remitentes se comparten entre tiendas y el QR de una caja lo abre cualquier sesión. `SessionInfo` es una unión por `rol` (`tienda` | `admin`): para usar `sucursalId` hay que revisar el rol, y TypeScript lo exige.
- **Recibo y cajas:** un recibo lleva N cajas; cada caja tiene su código (`BC-20001-2`) y un QR opaco con historial de escaneos.
- **Numeración:** el número de caja se aparta al abrir `/portal/captura` (tabla `folios_reservados`, token por pantalla en `sessionStorage`); un número apartado que no se usa se salta. La serie del sistema empieza en 20001 en todas las sucursales (`INICIO_SERIE` en `src/lib/db/envios.ts`) para no mezclarse con los números del Excel histórico (máximo 12793), y nunca repite uno de ellos. Guardar con el mismo token y los mismos datos devuelve el envío ya guardado; con otros datos (pestaña duplicada) se guarda como otro envío.
- **Validación** (`src/lib/validation.ts`): zod para el correo, libphonenumber-js para teléfonos (EE.UU., México o `+código`) y postal-codes-js para códigos postales (remitente de EE.UU., destinatario de México). Teléfono y correo del remitente son opcionales.
- **Remitentes:** mismo teléfono y nombre ≥ 85 % parecido = la misma persona; sin teléfono solo se une el nombre exacto. La libreta guarda todos los destinatarios, el más reciente primero.
- **Manifiesto** (`/portal/envios`): une los envíos del sistema y los de la carga histórica, estos con la anotación "Carga histórica". La lista es una tabla en computadora y tarjetas cortas en celular, de 25 en 25 con "Ver más" (`?saltar=`), y la cabecera cuenta envíos y cajas de lo filtrado. Las fechas Desde/Hasta filtran la lista (combinable con el buscador) y la descarga a Excel (`/api/envios?descarga=1&desde&hasta`), que trae todos los de la tienda en el rango; ambas fechas son opcionales (días de Wisconsin, tope hoy; `src/lib/fechas.ts`). Los del Excel se filtran por "Cliente dejó caja"; sin esa fecha solo salen en la descarga sin rango.

## Base de datos

SQLite (`better-sqlite3`) en `data/ideal.db`. El esquema está en `src/lib/db/migrations.ts` y se aplica solo al abrir la base, con un respaldo `*.pre-vN-*.bak` antes de migrar; la v1 renombra las tablas de la demo vieja a `legacy_*`. La lógica vive en `src/lib/db/*` y recibe la conexión como parámetro, para probarla con bases temporales.

## Carga histórica (Excel `AGENTES 2026`)

- El Excel entra tal cual: `envios_historicos` (campos leídos y la fila original en `fila_json`) e `historico_resumen` (filas de Total, Comisiones y Ganancias). Las dudas sobre los datos se le preguntan al cliente; no se corrigen.
- AGENTE → sucursal: `src/lib/historico/homologacion.ts` (tabla para el cliente en `../docs/Homologacion_Sucursales.md`).
- Importador: `npx tsx scripts/importar-historico.ts --archivo <xlsx> --db <ideal.db> [--aplicar]`. Sin `--aplicar` trabaja sobre una copia y no guarda nada. Reimportar reemplaza la carga anterior y no pisa datos de remitentes reales.
- En producción el importador no corre dentro del contenedor (la imagen no lleva `src/`): detener el contenedor, sacar la base del volumen con `docker cp`, importar en local, devolverla, borrar `ideal.db-wal` e `ideal.db-shm` del volumen, `chown 1001:1001 ideal.db` y arrancar.

## Trampas

- `npm run build` sin `DATA_DIR` abre y migra `data/ideal.db` local.
- Un paquete de servidor que lee archivos con rutas dinámicas va en `serverExternalPackages` (`next.config.ts`) y se copia completo en el `Dockerfile`; si no, funciona en `next dev` y da error 500 en producción (pasó con postal-codes-js).
- La imagen final usa la salida standalone de Next y copia aparte solo better-sqlite3, postal-codes-js y detect-node. Una dependencia nueva que se cargue sin empaquetar se agrega ahí. `.dockerignore` excluye `data/` y `*.db`.
- Las migraciones corren al abrir la base: un `next dev` que ya estaba corriendo no las ve hasta reiniciarlo.
- `next dev` solo sirve sus archivos a `localhost` (entrando por IP la página no carga), y fuera de HTTPS el navegador no tiene `crypto.randomUUID`.
