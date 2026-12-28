FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && apt-get clean
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit
COPY . .
RUN npm run db:generate && npm run build
FROM build AS runtime_deps
RUN npm prune --omit=dev --no-audit
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=runtime_deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
