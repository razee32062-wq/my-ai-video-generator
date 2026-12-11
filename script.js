const promptInput = document.querySelector("#prompt");
const promptCount = document.querySelector("#prompt-count");
const generatorForm = document.querySelector("#generator-form");
const formMessage = document.querySelector("#form-message");
const generateButton = generatorForm.querySelector('button[type="submit"]');
const generateLabel = document.querySelector("#generate-label");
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
  if (!prompt) {
    setMessage("Add a prompt first.", "error");
    promptInput.focus();
    return;
  }

  generateButton.disabled = true;
  generateLabel.textContent = "Generating video...";
  setMessage("This may take a few minutes. Keep this page open.", "info");

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        style: new FormData(generatorForm).get("style"),
      }),
    });

    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Video generation failed. Please try again.");
    }

    const videoBlob = await response.blob();
    showVideo(videoBlob, "generated-video.mp4");
    setMessage("Your video is ready.", "success");
  } catch (error) {
    setMessage(error.message || "Could not reach the video server. Please try again.", "error");
  } finally {
    generateButton.disabled = false;
    generateLabel.textContent = "Generate video";
  }
});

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
