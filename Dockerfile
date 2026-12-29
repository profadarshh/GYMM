FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci
COPY app ./app
COPY public ./public
COPY next.config.mjs tsconfig.json next-env.d.ts ./
RUN npm run build
COPY backend ./backend
COPY migrations ./migrations
COPY tests ./tests
USER node
CMD ["node","backend/server.mjs"]
