FROM node:22-bookworm-slim AS frontend
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app/server
COPY --chown=node:node server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node server/src ./src
COPY --from=frontend --chown=node:node /app/client/dist /app/client/dist
RUN mkdir uploads && chown node:node uploads
USER node
EXPOSE 3000
CMD ["node","src/index.js"]
