# Step 1: build the React app
FROM node:24-slim AS client
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --ignore-scripts
COPY client client
RUN npm run build

# Step 2: run Express, which also serves the built React app
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev -w server --ignore-scripts
COPY server/src server/src
COPY server/config server/config
COPY --from=client /app/client/dist client/dist
USER node
EXPOSE 3000
HEALTHCHECK CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/src/index.js"]
