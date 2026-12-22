# stephantaljaard.com

My consulting website, with an **AI digital twin** that answers questions about my experience, services and certifications on the web and on Telegram.

**Live site:** [stephantaljaard.com](https://stephantaljaard.com) · **Telegram bot:** [@StephanTwinBot](https://t.me/StephanTwinBot)

![Home page of stephantaljaard.com](docs/screenshot.png)

## What it does

- **Website:** a single-page site in plain HTML, CSS and JavaScript, with no framework and no build step.
- **Web chat:** visitors can ask the digital twin questions directly on the page.
- **Telegram bot:** the same twin in private chats, with short-term memory. It alerts me when a message looks like an enquiry.
- **WhatsApp bot:** built on the WhatsApp Cloud API and tested on Meta's test number, but not switched on for the public. The site's WhatsApp button reaches me personally.

## How it works

```mermaid
flowchart LR
    B[Website visitor] -->|/api/chat| W[Cloudflare Worker]
    T[Telegram] -->|/api/telegram| W
    A["WhatsApp (not public)"] -->|/api/whatsapp| W
    W <-->|history, rate limits| K[(Workers KV)]
    W <-->|prompt and reply| O[OpenRouter LLM]
```

Cloudflare serves the static site directly, and only `/api/*` requests run Worker code. Every channel uses the same `answer()` function and the same profile facts, with behaviour rules adapted to each channel.

## Design choices

- **Grounded answers:** the system prompt limits the twin to facts from my profile. It is told not to invent details, promise prices or availability, or pretend to be human.
- **Prompt injection:** the server accepts only user and assistant messages, so a client can't supply its own system prompt.
- **Verified webhooks:** WhatsApp requests need a valid HMAC-SHA256 signature, and Telegram requests need a secret token.
- **Abuse and cost control:** rate limits apply per IP address on the web and per person on the messaging channels. Message length and history are capped.
- **Reliable messaging:** repeated webhook deliveries are ignored, and if the model fails the person gets a fallback reply and I get an alert.
- **Human handover:** the WhatsApp bot is designed to go quiet for 12 hours when I reply to someone myself.
- **Privacy:** the server doesn't store web chat messages, and bot history expires after 24 hours. See the [privacy notice](https://stephantaljaard.com/privacy.html).

## Tech stack

| Area | Technology |
|------|------------|
| Front end | HTML, CSS, vanilla JavaScript |
| Back end | Cloudflare Workers (JavaScript) |
| Storage | Cloudflare Workers KV |
| AI | OpenRouter, `openai/gpt-oss-120b` by default |
| Messaging | Telegram Bot API, WhatsApp Cloud API |
| Email alerts | Resend (WhatsApp channel) |
| Tests | Node.js built-in test runner |

## Project structure

```text
public/           Static site and privacy notice
src/worker.js     Entry point and API routing
src/api/          One handler per channel: chat, telegram, whatsapp
src/_lib/         Prompt, profile facts, LLM call, rate limiting, channel helpers
tests/            Telegram and WhatsApp tests
wrangler.jsonc    Cloudflare configuration
```

## Run it locally

You need Node.js 22. There are no packages to install.

1. To use the chat, create a `.dev.vars` file with your own [OpenRouter](https://openrouter.ai) key. Git ignores this file. The site itself works without it.

   ```text
   OPENROUTER_API_KEY=your-key
   ```

2. Start the site, then open <http://localhost:8787>:

   ```bash
   npx wrangler@4 dev
   ```

3. Run the tests:

   ```bash
   node --experimental-default-type=module --test tests/*.mjs
   ```

The bots need extra secrets, covered in [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md) and [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md).

## Deployment

The repository is connected to Cloudflare Workers Builds, which deploys changes merged into `main`. Secrets are stored in Cloudflare, not in this repository.

## Contact

**Stephan Taljaard**, Contact Centre & AI Solutions Architect, Brno, Czech Republic

[Website](https://stephantaljaard.com) · [LinkedIn](https://www.linkedin.com/in/stephantaljaard/) · [Email](mailto:stephantaljaard24@gmail.com)

© Stephan Taljaard. All rights reserved.
