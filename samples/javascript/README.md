# linkcheck (JavaScript)

Checks every link in a folder of Markdown files. Node's standard library only, no build step: JSDoc comments carry
the types.

```sh
npm install                     # types for the editor and `npm run check`
npm start                       # checks ../docs
node src/check.js -c 4 ../docs  # at most 4 requests at a time
```
