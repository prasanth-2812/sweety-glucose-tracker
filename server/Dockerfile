FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY database ./database

ENV NODE_ENV=production
EXPOSE 5000

CMD ["sh", "-c", "node database/migrate.js && node src/server.js"]
