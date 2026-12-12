# origin
Origin is an AI-powered story and world-building studio where you design your own universe, create original heroes, and write your complete sci-fi or superhero movie—with interactive roleplay and comic scene visualization.

## Remote browser check (Browserless)

The one browser workflow in this repo is `scripts/browserless-example.mjs`. It
opens a public page in a managed Chrome through Browserless and prints the
status and title. No local browser download is needed.

1. Create a token at [browserless.io/account](https://browserless.io/account).
2. Put `BROWSERLESS_TOKEN=<your token>` in `.env.local`. The value stays out of
   git; `.env.example` only declares the empty name.
3. Run `npm run browserless:example`. Add a URL after `--` to open another page.
4. Set `BROWSERLESS_HOST` to another region endpoint when your target sites sit
   closer to it (default: `production-sfo.browserless.io`).
