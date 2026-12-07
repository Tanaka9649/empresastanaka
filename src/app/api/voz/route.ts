import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { GOOGLE_VOICES, isAgentId, VOICES } from "@/lib/agents";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Texto → fala (MP3) com a voz neural de cada agente */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { text?: string; agent?: string };
  const text = String(b.text ?? "").trim().slice(0, 1200);
  if (!text || !isAgentId(b.agent)) return new Response("Requisição inválida", { status: 400 });
  // 0) Voz Microsoft gerada na VPS (grátis; a Vercel é bloqueada pela Microsoft, a VPS não)
  const vozUrl = process.env.VOZ_URL?.replace(/\/$/, "");
  const vozToken = process.env.VOZ_TOKEN;
  if (vozUrl && vozToken) {
    try {
      const v = VOICES[b.agent];
      const r = await fetch(`${vozUrl}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Voz-Token": vozToken },
        body: JSON.stringify({ text, voice: v.voice, rate: v.rate ?? "+0%", pitch: v.pitch ?? "+0Hz" }),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) {
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.length > 0) return new Response(buf, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
      }
      console.error("[voz] VPS:", r.status);
    } catch (e) {
      console.error("[voz] VPS falhou:", e instanceof Error ? e.message : e);
    }
  }
  // 1) Google Cloud TTS (Chirp 3 HD): voz natural, quando a chave existir
  const gkey = process.env.GOOGLE_TTS_API_KEY;
  if (gkey) {
    try {
      const name = GOOGLE_VOICES[b.agent];
      const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(gkey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text },
          voice: { languageCode: "pt-BR", name },
          audioConfig: { audioEncoding: "MP3", speakingRate: 1.05 },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const j = (await r.json()) as { audioContent?: string; error?: { message?: string } };
      if (r.ok && j.audioContent) {
        return new Response(new Uint8Array(Buffer.from(j.audioContent, "base64")), {
          headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
        });
      }
      console.error("[voz] Google TTS:", r.status, j.error?.message);
    } catch (e) {
      console.error("[voz] Google TTS falhou:", e instanceof Error ? e.message : e);
    }
  }
  // 2) Reserva: voz neural da Microsoft (costuma falhar na Vercel; o navegador cobre)
  const v = VOICES[b.agent];
  const tts = new MsEdgeTTS({ synthesisTimeoutMs: 20_000 });
  try {
    await tts.setMetadata(v.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text.replace(/[<>&]/g, " "), { pitch: v.pitch, rate: v.rate });
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      audioStream.on("data", (c: Buffer) => chunks.push(c));
      audioStream.on("end", () => resolve());
      audioStream.on("error", reject);
    });
    const audio = Buffer.concat(chunks);
    if (audio.length === 0) return new Response("Sem áudio", { status: 502 });
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[voz] falha no TTS:", e instanceof Error ? e.message : e);
    return new Response("Falha na voz", { status: 502 });
  } finally {
    tts.close();
  }
}
