import type { Persona, ScriptLine } from "./types";

const SPEAKER_LABEL = /^\s*\**\s*([A-Za-z][A-Za-z.' -]{1,40}?)\s*\**\s*:\s*\**\s*(.*)$/;
const STAGE_DIRECTION = /\[[^\]]*\]|\([^)]*\)/g;
const MARKDOWN_EMPHASIS = /[*_#`]+/g;

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z]/g, "");
}

function cleanSpokenText(text: string): string {
  return text
    .replace(STAGE_DIRECTION, " ")
    .replace(MARKDOWN_EMPHASIS, "")
    .replace(/\s+/g, " ")
    .trim();
}

function findSpeaker(label: string, personas: Persona[]): Persona | null {
  const wanted = normalizeName(label);
  return (
    personas.find((p) => normalizeName(p.name) === wanted) ??
    personas.find((p) => normalizeName(p.slug) === wanted) ??
    null
  );
}

/**
 * Reads a speaker-marked script ("MARGO VALE: ...") into lines (AD-8).
 * Text with no known speaker label belongs to the current speaker; a script
 * that never names one is spoken by the first Persona.
 */
export function parseScript(script: string, personas: Persona[]): ScriptLine[] {
  if (personas.length === 0) throw new Error("A script needs at least one Persona");

  const lines: ScriptLine[] = [];
  let current: ScriptLine | null = null;

  for (const rawLine of script.split("\n")) {
    if (rawLine.trim() === "") continue;

    const match = rawLine.match(SPEAKER_LABEL);
    const speaker = match ? findSpeaker(match[1], personas) : null;

    if (speaker && match) {
      current = { persona: speaker.slug, text: cleanSpokenText(match[2]) };
      lines.push(current);
      continue;
    }

    const text = cleanSpokenText(rawLine);
    if (text === "") continue;

    if (current) {
      current.text = `${current.text} ${text}`.trim();
    } else {
      current = { persona: personas[0].slug, text };
      lines.push(current);
      current = null;
    }
  }

  return lines.filter((line) => line.text !== "");
}

export function countWords(lines: ScriptLine[]): number {
  return lines.reduce((sum, line) => sum + line.text.split(/\s+/).filter(Boolean).length, 0);
}

export function formatScript(lines: ScriptLine[], personas: Persona[]): string {
  return lines
    .map((line) => {
      const persona = personas.find((p) => p.slug === line.persona);
      return `${(persona?.name ?? line.persona).toUpperCase()}: ${line.text}`;
    })
    .join("\n\n");
}
