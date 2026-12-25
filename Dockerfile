FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN if [ ! -f package-lock.json ]; then npm install --package-lock-only --no-audit --no-fund; fi && npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY scripts/ ./scripts/
COPY src/ ./src/
COPY public/ ./public/
RUN npm run build

FROM nginx:stable-alpine AS runtime
COPY ops/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
USER nginx
EXPOSE 4567
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 CMD wget -q -O - http://127.0.0.1:4567/healthz | grep -q '^ok$' || exit 1
ENTRYPOINT ["nginx","-g","daemon off;"]
