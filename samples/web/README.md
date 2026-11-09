# linkcheck (web)

Checks every link in the shared Markdown docs (`../docs`) from the browser and lists the broken ones. React and
Vite, no other dependencies.

```sh
npm install
npm run dev     # then open the printed URL
npm run build
```

A browser can only read the status code of a server that allows other origins (CORS). For the rest it falls back
to an opaque request: the link counts as reachable when the host answers, and as an error when it doesn't, but a
404 behind such a server can't be told apart from a 200.
