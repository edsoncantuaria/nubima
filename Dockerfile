FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
RUN npm install --no-save vite @vitejs/plugin-react typescript @types/react @types/react-dom \
  && npx vite build \
  && npm prune --omit=dev
ENV PORT=8787 NUBIMA_DB=/app/data/nubima.db
VOLUME ["/app/data"]
EXPOSE 8787
CMD ["npx", "tsx", "server/index.ts"]
