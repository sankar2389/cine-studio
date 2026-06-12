import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AICapability } from "@prisma/client";
import { BaseProvider } from "./base.provider";
import {
  AudioGenRequest,
  JobPollResult,
  JobSubmitResult,
  ProviderModel,
} from "../types";

/**
 * ElevenLabs — TTS / voice cloning. Synchronous: returns audio bytes directly.
 * We upload to MinIO before persisting (audio.service handles that).
 */
@Injectable()
export class ElevenLabsProvider extends BaseProvider {
  readonly capabilities = [
    AICapability.TTS,
    AICapability.AUDIO,
    AICapability.VOICE_CLONE,
  ];
  private apiKey?: string;
  private baseUrl = "https://api.elevenlabs.io/v1";

  constructor(private readonly config: ConfigService) {
    super("elevenlabs", "ElevenLabs");
    this.apiKey = this.config.get<string>("ai.elevenlabs.apiKey");
  }

  isConfigured() {
    return !!this.apiKey;
  }

  listModels(): ProviderModel[] {
    return [
      {
        modelKey: "eleven_multilingual_v2",
        displayName: "Multilingual v2 (highest quality)",
        capability: AICapability.TTS,
        maxDurationSec: 600,
      },
      {
        modelKey: "eleven_turbo_v2_5",
        displayName: "Turbo v2.5 (fast)",
        capability: AICapability.TTS,
        maxDurationSec: 600,
      },
      {
        modelKey: "eleven_flash_v2_5",
        displayName: "Flash v2.5 (cheapest)",
        capability: AICapability.TTS,
        maxDurationSec: 600,
      },
      {
        modelKey: "eleven_v3",
        displayName: "v3 (emotive)",
        capability: AICapability.TTS,
        maxDurationSec: 600,
      },
    ];
  }

  /** List available voices for the configured account. Used to populate the UI picker. */
  async listVoices(): Promise<
    Array<{
      voice_id: string;
      name: string;
      category?: string;
      preview_url?: string;
    }>
  > {
    if (!this.apiKey) return [];
    const res = await fetch(`${this.baseUrl}/voices`, {
      headers: { "xi-api-key": this.apiKey },
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    return data.voices ?? [];
  }

  async generateAudio(req: AudioGenRequest): Promise<JobSubmitResult> {
    if (!this.apiKey) throw new Error("ELEVENLABS_API_KEY not set");
    if (!req.text) throw new Error("text is required for ElevenLabs TTS");
    if (!req.voiceId) throw new Error("voiceId is required for ElevenLabs TTS");

    const model = req.modelKey ?? "eleven_multilingual_v2";
    const res = await fetch(
      `${this.baseUrl}/text-to-speech/${req.voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": this.apiKey,
          "Content-Type": "application/json",
          accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: req.text,
          model_id: model,
          voice_settings: {
            stability: (req.options?.stability as number) ?? 0.5,
            similarity_boost: (req.options?.similarity as number) ?? 0.75,
            style: (req.options?.style as number) ?? 0,
            use_speaker_boost: true,
          },
        }),
      },
    );
    if (!res.ok)
      throw new Error(`elevenlabs ${res.status}: ${await res.text()}`);

    // ElevenLabs returns the audio bytes inline. The audio service uploads to MinIO
    // and writes the URL back, so we return a sync SUCCEEDED with the buffer.
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");
    return {
      externalJobId: `elevenlabs-${Date.now()}`,
      status: "SUCCEEDED",
      outputUrls: [`data:audio/mpeg;base64,${base64}`],
      raw: { mimeType: "audio/mpeg", byteLength: buffer.length },
    };
  }

  async pollJob(): Promise<JobPollResult> {
    return { status: "SUCCEEDED" };
  }
}
