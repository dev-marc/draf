// Writes an nginx configuration with the same headers and redirects as in Azure, so that a mistake in them shows up locally.
import { readFileSync } from 'node:fs';

const { globalHeaders, routes } = JSON.parse(readFileSync(new URL('public/staticwebapp.config.json', import.meta.url), 'utf8'));
const headers = Object.entries(globalHeaders).map(([name, value]) => `add_header ${name} "${value}" always;`);
const redirects = routes.map(({ route, redirect, statusCode }) => `location = ${route} { return ${statusCode} ${redirect}; }`);
console.log(`server {
  listen 80;
  root /usr/share/nginx/html;
  client_max_body_size 6m;
  ${headers.join('\n  ')}
  ${redirects.join('\n  ')}
  location /api/ {
    proxy_pass http://share-api;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}`);
