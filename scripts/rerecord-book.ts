/**
 * Replaces a published Book's audio in place, e.g. the silent test recordings.
 * Dry run (default) only reports the size and cost; --record spends credit.
 */
import { execFileSync, spawnSync } from "child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { loadLocalEnv } from "./load-env";

loadLocalEnv();

const MAX_TOTAL_CHARS = 250_000; // stops an accidental run on a very long novel
const SILENCE_THRESHOLD_DB = -60;

function meanVolumeDb(path: string): number {
  const run = spawnSync("ffmpeg", ["-i", path, "-af", "volumedetect", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const match = run.stderr.match(/mean_volume: (-?[\d.]+) dB/);
  if (!match) throw new Error(`Could not measure loudness of ${path}`);
  return Number(match[1]);
}

async function main(): Promise<void> {
  const gutenbergId = Number(process.argv[2]);
  const record = process.argv.includes("--record");
  if (!gutenbergId) throw new Error("Usage: rerecord-book.ts <gutenberg id> [--record]");

  const { getSupabase } = await import("../src/lib/supabase");
  const { downloadFromR2, uploadBufferToR2, getPublicUrl } = await import("../src/lib/r2");
  const { chunkTextBySentence, synthesizeWithVoice } = await import("../src/lib/tts");
  const { ttsModel } = await import("../src/lib/engine-config");
  const supabase = getSupabase();

  const { data: title, error } = await supabase
    .from("titles").select("*").eq("gutenberg_id", gutenbergId).eq("status", "published").single();
  if (error || !title) throw new Error(`No published book ${gutenbergId}: ${error?.message}`);

  const { data: chapters, error: chapterError } = await supabase
    .from("chapters").select("*").eq("title_id", title.id).eq("status", "published")
    .order("chapter_num");
  if (chapterError || !chapters?.length) throw new Error(`No chapters: ${chapterError?.message}`);

  const texts: string[] = [];
  for (const chapter of chapters) {
    const body = await downloadFromR2(chapter.text_r2_key);
    const intro = chapter.chapter_num === 1 && title.intro_text ? `${title.intro_text}\n\n` : "";
    texts.push(intro + body);
  }

  const totalChars = texts.reduce((sum, t) => sum + t.length, 0);
  console.log(`${title.title}: ${chapters.length} chapter(s), ${totalChars} characters`);
  console.log(`Opening: ${texts[0].slice(0, 200).replace(/\s+/g, " ")}`);
  if (totalChars > MAX_TOTAL_CHARS) throw new Error(`Over the ${MAX_TOTAL_CHARS} character limit`);
  if (!record) return console.log("Dry run only. Nothing was recorded or changed.");

  const voice = process.env.PERSONA_VOICE_MARGO_VALE;
  if (!voice) throw new Error("PERSONA_VOICE_MARGO_VALE is not set");
  const model = ttsModel({ ...process.env, TTS_PROVIDER: "elevenlabs", MOCK_TTS: "" });
  const dir = mkdtempSync(join(tmpdir(), "rerecord-"));

  try {
    for (const [index, chapter] of chapters.entries()) {
      const parts: Buffer[] = [];
      for (const chunk of chunkTextBySentence(texts[index])) {
        const request = { provider: "elevenlabs", model, voice };
        parts.push((await synthesizeWithVoice(chunk, request)).audio);
      }
      const raw = join(dir, "raw.mp3");
      const final = join(dir, "final.mp3");
      writeFileSync(raw, Buffer.concat(parts));
      execFileSync("ffmpeg", ["-y", "-i", raw, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", "44100", "-ac", "2", final],
        { stdio: "pipe" });
      if (meanVolumeDb(final) < SILENCE_THRESHOLD_DB) throw new Error("Recording is silent");

      const seconds = Math.round(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries",
        "format=duration", "-of", "csv=p=0", final], { encoding: "utf8" })));
      const audio = readFileSync(final);
      // A new key so no cached copy of the silent file is served
      const key = `audio/final/${gutenbergId}/${String(chapter.chapter_num).padStart(3, "0")}-v2.mp3`;
      await uploadBufferToR2(key, audio, "audio/mpeg");

      const { error: updateError } = await supabase.from("chapters").update({
        audio_final_r2_key: key,
        audio_url: getPublicUrl(key),
        duration_secs: seconds,
        file_size_bytes: audio.length,
        tts_char_count: texts[index].length,
      }).eq("id", chapter.id);
      if (updateError) throw new Error(`Could not save chapter: ${updateError.message}`);
      console.log(`Chapter ${chapter.chapter_num}: ${seconds} seconds recorded`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Re-record failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
