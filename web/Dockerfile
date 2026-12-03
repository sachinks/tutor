# Next.js web app for the Docker Compose stack (local evaluation; Render builds from source instead, D48).
# Build context: the repository root: the build generates API types from docs/architecture/openapi.json.
FROM node:24-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/web

COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY docs/architecture/openapi.json /app/docs/architecture/openapi.json
COPY web/ ./
# /api/* is forwarded to Django over the Compose network (next.config.ts reads API_ORIGIN when building).
ARG API_ORIGIN=http://django:8000
ENV API_ORIGIN=${API_ORIGIN}
RUN npm run build && chown -R node /app
USER node

ENV NODE_ENV=production PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["npm", "start"]
