# My AI Video Generator

A mobile-friendly prompt-to-video website. The Node.js server keeps the Hugging Face token private and serves the frontend and `POST /api/generate` from the same origin.

## What powers video generation?

The backend uses Hugging Face's official `@huggingface/inference` JavaScript client with the text-to-video model `Wan-AI/Wan2.2-TI2V-5B`. Hugging Face's current [Text-to-Video guide](https://huggingface.co/docs/inference-providers/guides/text-to-video) documents this model, the `textToVideo` API, and its raw-video response. The model's provider is selected automatically.

This model/provider controls the output length; the website does not pretend to support arbitrary clip lengths. Video generation can take several minutes.

## Run it on your Android phone with GitHub Codespaces

1. Open this repository in Chrome and sign in to GitHub.
2. Tap **Code**, open **Codespaces**, then create a codespace for this repository.
3. In the Codespaces terminal, run `npm install`.
4. In the file list, make a copy of `.env.example` named `.env`. Replace the example value with your fine-grained Hugging Face token. Do not paste the token into `script.js`, `index.html`, a GitHub commit, or a chat message.
5. In the terminal, run `npm start`.
6. Open the **Ports** tab, find port `3000`, and tap its forwarded address to open the website. Use **Generate video** to send a prompt to the backend.

The token needs the **Make calls to Inference Providers** permission. Create a fine-grained token in [Hugging Face token settings](https://huggingface.co/settings/tokens). Keep `.env` private; this repository ignores it in Git.

## Host it for other people

The app must be deployed as a Node.js web service because GitHub Pages only hosts static files and cannot safely store or use this token. A free Render web service can be an option when available: connect the GitHub repository, use `npm install` as the build command and `npm start` as the start command, then add `HF_TOKEN` in the service's **Environment** settings. Never commit the token to make deployment work.

Free hosting plans can sleep when idle, have usage limits, and change over time; check the host's current plan before relying on it. A sleeping service can make the first request slow. A public deployment has a small in-memory limit of three generation attempts per hour across the whole running server; it resets on restart and is not a substitute for user accounts or a production billing limit.

## Costs and limits

- Hugging Face Inference Providers video generation is **not free for a Free account**: the current pricing page says Free users have no monthly inference credits. PRO users and Team/Enterprise organizations receive $2 in monthly credits; usage beyond credits or on a Free account requires purchasing credits. Check [current pricing](https://huggingface.co/docs/inference-providers/pricing) and your [billing settings](https://huggingface.co/settings/billing) before generating videos.
- The model/provider determines the actual video-generation charge, output quality, and generation time. The server does not select a fixed duration or promise a free video.
- Free hosting may have sleep, bandwidth, or runtime limits. Hugging Face charges for inference separately from hosting.

## Endpoint

The frontend sends same-origin JSON to `POST /api/generate`:

```json
{
  "prompt": "A small robot walking through a garden at sunrise",
  "style": "Cinematic"
}
```

The server validates the prompt/style and returns an MP4 response. The Hugging Face token is only read from the server's `HF_TOKEN` environment variable and is never sent back to the browser. The endpoint does not require CORS because the frontend and backend are served by the same Node.js process.

For production, add real user authentication and a persistent per-user usage limit before making the endpoint public; the included in-memory demo limit resets on restarts and does not work across multiple server instances.

## Local development and checks

With Node.js 20 or newer:

```sh
npm install
cp .env.example .env
# Edit .env and set HF_TOKEN to your private token.
npm start
```

Run the available checks with `npm test`.
