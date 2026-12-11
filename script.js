const promptInput = document.querySelector("#prompt");
const promptCount = document.querySelector("#prompt-count");
const generatorForm = document.querySelector("#generator-form");
const formMessage = document.querySelector("#form-message");
const videoFileInput = document.querySelector("#video-file");
const videoPreview = document.querySelector("#video-preview");
const emptyPreview = document.querySelector("#empty-preview");
const videoName = document.querySelector("#video-name");
const downloadButton = document.querySelector("#download-button");

let currentVideoUrl = null;

promptInput.addEventListener("input", () => {
  promptCount.textContent = `${promptInput.value.length} / ${promptInput.maxLength}`;
});

generatorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  setMessage("No free video API is available. Generation is disabled; no request was sent.", "error");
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
