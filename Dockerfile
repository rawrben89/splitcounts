FROM node:22-alpine
ENV NODE_ENV=production PORT=8097 DATA_DIR=/data NODE_OPTIONS=--disable-warning=ExperimentalWarning
# Tesseract OCR (English + French) for receipt scanning
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-eng tesseract-ocr-data-fra
WORKDIR /app
COPY server.js ./
COPY lib ./lib
COPY routes ./routes
COPY public ./public
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8097
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8097/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
