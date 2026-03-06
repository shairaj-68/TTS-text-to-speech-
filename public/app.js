import { Scribe, RealtimeEvents } from "https://cdn.jsdelivr.net/npm/@elevenlabs/client/+esm";

const ttsText = document.querySelector("#ttsText");
const voiceIdInput = document.querySelector("#voiceId");
const modelIdInput = document.querySelector("#modelId");
const generateBtn = document.querySelector("#generateBtn");
const ttsStatus = document.querySelector("#ttsStatus");
const audioPlayer = document.querySelector("#audioPlayer");

const startSttBtn = document.querySelector("#startSttBtn");
const stopSttBtn = document.querySelector("#stopSttBtn");
const sttStatus = document.querySelector("#sttStatus");
const partialTranscript = document.querySelector("#partialTranscript");
const finalTranscript = document.querySelector("#finalTranscript");

let activeConnection = null;
let committedText = [];

generateBtn.addEventListener("click", async () => {
  const text = ttsText.value.trim();
  const voiceId = voiceIdInput.value.trim();
  const modelId = modelIdInput.value.trim();

  if (!text) {
    ttsStatus.textContent = "Enter text before generating audio.";
    return;
  }

  try {
    generateBtn.disabled = true;
    ttsStatus.textContent = "Generating audio...";

    const response = await fetch("/api/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, voiceId, modelId }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.details || err.error || "Request failed");
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    audioPlayer.src = audioUrl;
    await audioPlayer.play();
    ttsStatus.textContent = "Audio ready.";
  } catch (error) {
    ttsStatus.textContent = `Error: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    generateBtn.disabled = false;
  }
});

startSttBtn.addEventListener("click", startRealtimeTranscription);
stopSttBtn.addEventListener("click", stopRealtimeTranscription);

async function startRealtimeTranscription() {
  try {
    startSttBtn.disabled = true;
    sttStatus.textContent = "Requesting secure session token...";

    const response = await fetch("/scribe-token");
    if (!response.ok) {
      throw new Error("Could not fetch scribe token.");
    }

    const { token } = await response.json();
    if (!token) {
      throw new Error("Scribe token missing from server response.");
    }

    committedText = [];
    finalTranscript.textContent = "";
    partialTranscript.textContent = "";

    activeConnection = Scribe.connect({
      token,
      modelId: "scribe_v2_realtime",
      includeTimestamps: true,
      microphone: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    activeConnection.on(RealtimeEvents.OPEN, () => {
      sttStatus.textContent = "Microphone connected. Listening...";
      stopSttBtn.disabled = false;
    });

    activeConnection.on(RealtimeEvents.SESSION_STARTED, () => {
      sttStatus.textContent = "Session started.";
    });

    activeConnection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (data) => {
      partialTranscript.textContent = data?.text || "";
    });

    activeConnection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (data) => {
      if (data?.text) {
        committedText.push(data.text);
        finalTranscript.textContent = committedText.join(" ");
      }
      partialTranscript.textContent = "";
    });

    activeConnection.on(
      RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS,
      (data) => {
        if (data?.text) {
          committedText.push(data.text);
          finalTranscript.textContent = committedText.join(" ");
        }
      },
    );

    activeConnection.on(RealtimeEvents.ERROR, (error) => {
      sttStatus.textContent = `Error: ${
        error?.message || JSON.stringify(error) || "Unknown realtime error"
      }`;
      stopRealtimeTranscription();
    });

    activeConnection.on(RealtimeEvents.CLOSE, () => {
      stopRealtimeTranscription();
      sttStatus.textContent = "Session closed.";
    });
  } catch (error) {
    sttStatus.textContent = `Error: ${error instanceof Error ? error.message : String(error)}`;
    startSttBtn.disabled = false;
  }
}

function stopRealtimeTranscription() {
  if (activeConnection) {
    activeConnection.close();
    activeConnection = null;
  }

  startSttBtn.disabled = false;
  stopSttBtn.disabled = true;
}

window.addEventListener("beforeunload", () => {
  if (activeConnection) {
    activeConnection.close();
  }
});
