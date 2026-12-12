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

# ─── Stage 2: serve it ─────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080
COPY --from=build /app/dist ./dist
COPY server.js package.json ./
EXPOSE 8080
USER node
CMD ["node", "server.js"]
