FROM node:22.22.2-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22.22.2-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY server ./server
COPY src/domain ./src/domain
COPY data/items.json ./data/items.json
ENV HOST=0.0.0.0 PORT=3005 DATA_DIR=/data
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3005
CMD ["npm", "start"]
