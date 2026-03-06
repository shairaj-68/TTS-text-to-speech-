import dotenv from "dotenv";
import express from "express";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

if (!process.env.ELEVENLABS_API_KEY) {
  throw new Error("Missing ELEVENLABS_API_KEY in .env file");
}

const elevenlabs = new ElevenLabsClient({
  apiKey: process.env.ELEVENLABS_API_KEY,
});

app.post("/api/tts", async (req, res) => {
  try {
    const { text, voiceId, modelId } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "Text is required." });
    }

    const selectedVoice = voiceId || "JBFqnCBsd6RMkjVDRZzb";
    const selectedModel = modelId || "eleven_multilingual_v2";

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${selectedVoice}/stream`,
      {
        method: "POST",
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: text.trim(),
          model_id: selectedModel,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.75,
          },
        }),
      },
    );

    if (!response.ok) {
      const details = await response.text();
      return res.status(response.status).json({
        error: "TTS generation failed.",
        details,
      });
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    return res.send(audioBuffer);
  } catch (error) {
    return res.status(500).json({
      error: "Unexpected server error while generating audio.",
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/scribe-token", async (_req, res) => {
  try {
    const token = await elevenlabs.tokens.singleUse.create("realtime_scribe");
    return res.json(token);
  } catch (error) {
    return res.status(500).json({
      error: "Could not create scribe token.",
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get("/*splat", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
