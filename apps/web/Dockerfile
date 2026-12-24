# Tienda de Motos 360 (sitio estático servido por nginx). Se construye desde la raíz del repo:
#   docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=http://localhost:4000 -t motos360-web .

FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @motos360/web --include-workspace-root
COPY packages/shared packages/shared
COPY apps/web apps/web
# La dirección de la API queda fija en el build (Vite la incrusta en el JavaScript).
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL
# Google Analytics 4 (docs/ANALITICA.md). Vacío = sin analítica.
ARG VITE_GA4_ID=
ENV VITE_GA4_ID=$VITE_GA4_ID
RUN npm run build -w @motos360/web

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1
