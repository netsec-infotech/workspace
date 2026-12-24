FROM node:20-alpine AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
RUN mkdir -p /app/storage/uploads

ENV NODE_ENV=production
EXPOSE 5000

CMD ["node", "src/index.js"]
