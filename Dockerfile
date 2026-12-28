FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY frontend ./frontend
RUN node frontend/build.mjs
COPY backend ./backend
COPY migrations ./migrations
COPY tests ./tests
USER node
CMD ["node","backend/server.mjs"]
