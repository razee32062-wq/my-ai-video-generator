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

  if (!promptInput.value.trim()) {
    formMessage.textContent = "Add a prompt first. Video generation is not connected in this preview.";
    promptInput.focus();
    return;
  }

  const selectedStyle = new FormData(generatorForm).get("style");
  const duration = document.querySelector("#duration").value;
  formMessage.textContent = `Your ${selectedStyle.toLowerCase()} idea (${duration} seconds) is ready to go. This frontend demo does not generate video files yet.`;
});

videoFileInput.addEventListener("change", () => {
  const file = videoFileInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("video/")) {
    formMessage.textContent = "Please choose a video file to preview.";
    videoFileInput.value = "";
    return;
  }

  if (currentVideoUrl) URL.revokeObjectURL(currentVideoUrl);
  currentVideoUrl = URL.createObjectURL(file);

  videoPreview.src = currentVideoUrl;
  videoPreview.hidden = false;
  emptyPreview.hidden = true;
  videoName.textContent = file.name;
  downloadButton.href = currentVideoUrl;
  downloadButton.download = file.name;
  downloadButton.hidden = false;
  formMessage.textContent = "";
});
