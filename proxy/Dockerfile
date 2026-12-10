FROM node:22-slim
WORKDIR /app
COPY server.js login.html favicon.png ./
RUN chown -R node:node /app
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
