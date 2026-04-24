FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:20-alpine AS backend-build
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=backend-build /app/backend/dist ./dist
COPY --from=backend-build /app/backend/package*.json ./
COPY --from=backend-build /app/backend/src/db/migrations ./dist/db/migrations
COPY --from=frontend-build /app/frontend/dist ./public
RUN npm ci --omit=dev

ENV PORT=3000
ENV NODE_ENV=development

EXPOSE 3000
CMD ["node", "dist/app.js"]
