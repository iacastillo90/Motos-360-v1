# API de Motos 360. Se construye desde la raíz del repo:
#   docker build -f apps/api/Dockerfile -t motos360-api .

# 1) Dependencias y compilación (con el paquete compartido del monorepo)
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @motos360/api --include-workspace-root --ignore-scripts=false
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build:deploy -w @motos360/api

# 2) Imagen final: solo el JavaScript compilado y las dependencias de producción
FROM node:22-alpine
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build /repo/apps/api/deploy/package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /repo/apps/api/deploy/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/salud > /dev/null || exit 1
CMD ["node", "dist/server.js"]
