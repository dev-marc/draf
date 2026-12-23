# Local web application

From the repository root, start the web application and API:

```sh
docker compose up --build
```

Open http://127.0.0.1:5173. The web container forwards `/api` requests to
the API, which is also available at http://127.0.0.1:7071.
Both ports listen on loopback only. Stop the stack with Ctrl+C, then run
`docker compose down` to remove its containers and network.
