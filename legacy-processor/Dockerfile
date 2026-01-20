FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
# IMPORTANTE: Creamos la carpeta interna donde caerán los archivos
RUN mkdir inbox
CMD ["node", "index.js"]
