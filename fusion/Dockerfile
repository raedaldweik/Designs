# ─── Stage 1: build the site ───────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY . .
# Optional: point the map at another vector style (defaults to OpenFreeMap Positron).
ARG VITE_BASEMAP_STYLE
ENV VITE_BASEMAP_STYLE=${VITE_BASEMAP_STYLE}
RUN npm run build

# ─── Stage 2: serve the site and the assistant API ─────────────────
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080
# The server's own dependencies only (the site is already built).
COPY package*.json ./
RUN npm ci --omit=dev --no-fund --no-audit && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server.js ./
COPY server ./server
# The assistant's tools read the same records the pages show.
COPY src/data ./src/data
EXPOSE 8080
USER node
CMD ["node", "server.js"]
