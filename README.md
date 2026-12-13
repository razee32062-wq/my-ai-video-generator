# My AI Video Generator

A mobile-friendly prompt-to-video website using the Agnes AI `agnes-video-v2.0` model. The UI includes prompt, style, duration, Generate, upload, preview, and download controls.

## Agnes integration

The backend implements:

- `POST https://apihub.agnes-ai.com/v1/videos`
- `GET https://apihub.agnes-ai.com/agnesapi?video_id=<VIDEO_ID>`

Agnes must receive `Authorization: Bearer <AGNES_API_KEY>`. The key is read only from `AGNES_API_KEY` in server environment variables and is never included in responses or frontend assets.

The UI uses a fixed documented-style configuration of 121 frames at 24 fps, approximately 5 seconds. This implementation does not promise unsupported 10-, 15-, 20-, or 30-second durations. Agnes's public catalog does not specify a longer maximum, so only the verified example duration is offered.

Generation is owner/testing-only. Set all of these server variables only in the backend environment:

```text
AGNES_TESTING_MODE=true
AGNES_OWNER_TOKEN=a-long-random-owner-secret
AGNES_API_KEY=your-agnes-key
```

Public calls remain blocked unless the backend receives the owner header `X-Agnes-Owner-Token`. This is intentionally not an anonymous/public visitor system. Agnes public visitor permission and the personal Free-key daily duration quota must be confirmed before public use.

The website includes an Owner testing token password field. Enter the value of `AGNES_OWNER_TOKEN` there for owner testing. The browser keeps it only in memory for the current Generate/poll operation, clears the input after submission, and never stores it in browser storage or source files.

The backend returns a `202` with `video_id` after a successful create response. The browser polls `/api/videos/<video_id>` and the server polls Agnes's `video_id` status endpoint. The server applies a prompt limit, request body limit, owner authorization, and a small owner testing request limit.

No real Agnes request is sent by the test suite. The upstream fetch implementation is mocked.

## Run it on your Android phone with GitHub Codespaces

1. Open this repository in Chrome and sign in to GitHub.
2. Tap **Code**, open **Codespaces**, then create a codespace for this repository.
3. In the Codespaces terminal, run `npm install`.
4. Run `npm start`.
5. Open the **Ports** tab, find port `3000`, and tap its forwarded address.
6. To test the available preview feature, tap **Choose a video** and select a video stored on your phone. Public AI generation remains disabled.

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
