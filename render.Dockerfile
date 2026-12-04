# Production image for Render (or any container host): one service serves the API, the dashboard
# and the web player on $PORT. Build context = repository root.

# ---- dashboard build ----
FROM node:22-alpine AS dashboard
WORKDIR /dashboard
COPY dashboard/package*.json ./
RUN npm ci --no-audit --no-fund
COPY dashboard/ ./
# Same origin as the API.
ENV VITE_API_URL=/api/v1
RUN npm run build

# ---- API ----
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/ ./
COPY --from=dashboard /dashboard/dist /dashboard/dist
ENV DASHBOARD_DIST=/dashboard/dist/

USER node
EXPOSE 4000
# Migrations and seed are idempotent, so they run on every start.
CMD ["sh", "-c", "node scripts/migrate.js && node scripts/seed.js && exec node src/server.js"]
