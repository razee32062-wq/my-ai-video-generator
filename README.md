# My AI Video Generator

A mobile-friendly prompt-to-video website. The Node.js server serves the frontend and a disabled `POST /api/generate` endpoint from the same origin. The upload/preview feature remains available.

## Why live generation is disabled

Hugging Face's official [Text-to-Video API mapping](https://huggingface.co/docs/inference-providers/tasks/text-to-video) lists `Wan-AI/Wan2.2-TI2V-5B` with the `fal-ai` provider and provider model ID `fal-ai/wan/v2.2-5b/text-to-video`. The documented mapping is a paid-provider route; this app does not use it, `provider="auto"`, or any other paid inference API.

Hugging Face's [Inference Providers pricing page](https://huggingface.co/docs/inference-providers/pricing) states that Free accounts have **no included monthly inference credits**. The free usage limit is therefore **$0 in credits and 0 hosted video generations**. Paid plans/credits are not enabled here. The exact per-video rate for this provider is not published in the Hugging Face docs; it is not checked here because this project must not access the provider or make paid requests.

The Generate Video button and preview UI remain visible. Submitting the form only displays a no-cost limitation message; the browser sends no request. `POST /api/generate` returns HTTP 503 without making an inference request. No live inference request has been made. An HF token is not needed while generation is disabled. If generation is ever re-enabled, store `HF_TOKEN` only in server environment settings or a private server-side `.env`; never put it in browser JavaScript or HTML.

## Run it on your Android phone with GitHub Codespaces

1. Open this repository in Chrome and sign in to GitHub.
2. Tap **Code**, open **Codespaces**, then create a codespace for this repository.
3. In the Codespaces terminal, run `npm install`.
4. Run `npm start`.
5. Open the **Ports** tab, find port `3000`, and tap its forwarded address.
6. To test the available preview feature, tap **Choose a video** and select a video stored on your phone. Live AI generation remains disabled.

Codespaces and other hosts may have usage quotas or costs beyond their free allowance. Check the current hosting terms before use.

## Hosting

The app is a Node.js web service; GitHub Pages alone cannot run its backend. A free Node.js host may be suitable for the preview site if one is available, but free plans can sleep, have bandwidth/runtime limits, or change over time. Hosting fees are separate from AI inference charges. This backend does not make paid inference calls.

## Local development and checks

With Node.js 20 or newer:

```sh
npm install
npm start
```

Run the available checks with `npm test`.
