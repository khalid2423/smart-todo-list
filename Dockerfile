FROM node:24-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim AS app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --include=dev

COPY backend/prisma7.config.ts ./
COPY backend/prisma/ ./prisma/
COPY backend/src/ ./src/
RUN DATABASE_URL=postgresql://unused:unused@localhost:5432/unused \
  npx prisma generate

COPY --from=frontend-build /build/frontend/dist /app/frontend/dist
ENV FRONTEND_DIST=/app/frontend/dist
EXPOSE 3000
USER node
CMD ["node", "--import", "tsx", "src/index.ts"]
