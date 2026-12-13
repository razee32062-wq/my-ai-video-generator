const promptInput = document.querySelector("#prompt");
const promptCount = document.querySelector("#prompt-count");
const generatorForm = document.querySelector("#generator-form");
const formMessage = document.querySelector("#form-message");
const ownerTokenInput = document.querySelector("#agnes-owner-token");
const videoFileInput = document.querySelector("#video-file");
const videoPreview = document.querySelector("#video-preview");
const emptyPreview = document.querySelector("#empty-preview");
const videoName = document.querySelector("#video-name");
const downloadButton = document.querySelector("#download-button");

let currentVideoUrl = null;

promptInput.addEventListener("input", () => {
  promptCount.textContent = `${promptInput.value.length} / ${promptInput.maxLength}`;
});

generatorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const prompt = promptInput.value.trim();
  const ownerToken = ownerTokenInput.value.trim();
  ownerTokenInput.value = "";

  if (!prompt) {
    setMessage("Add a prompt first.", "error");
    promptInput.focus();
    return;
  }
  if (!ownerToken) {
    setMessage("Enter the owner testing token.", "error");
    ownerTokenInput.focus();
    return;
  }

  try {
    setMessage("Checking owner/testing generation mode...", "info");
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-agnes-owner-token": ownerToken,
      },
      body: JSON.stringify({
        prompt,
        style: new FormData(generatorForm).get("style"),
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Generation could not start.");
    }

    const videoId = payload.video_id;
    setMessage("Video task created. Waiting for Agnes...", "info");
    await pollVideo(videoId, ownerToken);
  } catch (error) {
    setMessage(error.message || "Could not start video generation.", "error");
  }
});

async function pollVideo(videoId, ownerToken) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const response = await fetch(`/api/videos/${encodeURIComponent(videoId)}`, {
      headers: {
        "x-agnes-owner-token": ownerToken,
      },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not check video status.");

    if (payload.status === "completed") {
      if (!payload.video_url) {
        throw new Error("Agnes completed the task but did not return a video URL.");
      }
      const videoResponse = await fetch(payload.video_url);
      if (!videoResponse.ok) throw new Error("Could not download the generated video.");
      showVideo(await videoResponse.blob(), "agnes-generated-video.mp4");
      setMessage("Your video is ready.", "success");
      return;
    }
    if (payload.status === "failed") {
      throw new Error("Agnes failed to generate the video.");
    }
    setMessage("Generating video... " + (payload.progress == null ? "" : `${payload.progress}%`), "info");
  }
  throw new Error("Timed out while waiting for Agnes.");
}

videoFileInput.addEventListener("change", () => {
  const file = videoFileInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("video/")) {
    setMessage("Please choose a video file to preview.", "error");
    videoFileInput.value = "";
    return;
  }

  showVideo(file, file.name);
  setMessage("", "");
});

function showVideo(file, filename) {
  if (currentVideoUrl) URL.revokeObjectURL(currentVideoUrl);
  currentVideoUrl = URL.createObjectURL(file);

  videoPreview.src = currentVideoUrl;
  videoPreview.hidden = false;
  emptyPreview.hidden = true;
  videoName.textContent = filename;
  downloadButton.href = currentVideoUrl;
  downloadButton.download = filename;
  downloadButton.hidden = false;
}

function setMessage(message, state) {
  formMessage.textContent = message;
  formMessage.dataset.state = state;
}
