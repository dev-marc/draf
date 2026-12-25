# Only for testing on this computer: Azure Static Web Apps serves the real page.
# Build context: src/, because the page shares the run analysis with the app.
FROM node:22-alpine AS build
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/tsconfig.json web/vite.config.ts ./
COPY web/src/ src/
COPY web/share/ share/
COPY app/src/core/ /src/app/src/core/
RUN npm run build:share && node share/nginx.mjs > nginx.conf

FROM nginx:alpine
COPY --from=build /src/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/web/dist-share/ /usr/share/nginx/html/
