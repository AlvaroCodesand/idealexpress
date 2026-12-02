# syntax=docker/dockerfile:1

# 1. Dependencias
FROM node:22-bookworm-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# 2. Compilación
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN npm run build

# 3. Entorno de Producción Ligero (Standalone)
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN groupadd --system --gid 1001 nodejs && \
    useradd --system --uid 1001 -g nodejs nextjs && \
    mkdir -p /app/data && \
    chown -R nextjs:nodejs /app/data

# Archivos públicos y la salida standalone: ya trae las dependencias que usa el servidor
# (no se copia el node_modules completo: eran ~600 MB de herramientas de compilación).
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Paquetes que se cargan sin empaquetar (serverExternalPackages) y los scripts de operación:
# se copian completos para no depender del trazado (binario nativo de better-sqlite3 y las
# reglas por país de postal-codes-js, que se leen con rutas dinámicas).
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/postal-codes-js ./node_modules/postal-codes-js
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/detect-node ./node_modules/detect-node

# Scripts de operación (p. ej. generar los PINs reales: scripts/pins-produccion.md).
# Usan solo better-sqlite3 y node:crypto, copiados arriba.
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
