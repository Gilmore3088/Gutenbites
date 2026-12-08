import { StopBookError } from "./types";
import type { Book, EngineConfig, Persona } from "./types";

export function findPersona(config: EngineConfig, slug: string): Persona | null {
  return config.personas.find((p) => p.slug === slug) ?? null;
}

export function personasForBook(book: Book, config: EngineConfig): Persona[] {
  if (book.personaSlugs.length === 0) {
    throw new StopBookError("This Book has no Persona");
  }
  return book.personaSlugs.map((slug) => {
    const persona = findPersona(config, slug);
    if (!persona) throw new StopBookError(`Unknown Persona "${slug}"`);
    return persona;
  });
}

/** Returns each Persona's voice, refusing to continue if any is not yet chosen (AD-8). */
export function voicesForBook(book: Book, config: EngineConfig): Record<string, string> {
  const voices: Record<string, string> = {};
  for (const persona of personasForBook(book, config)) {
    if (!persona.voice) {
      throw new StopBookError(
        `${persona.name} has no narration voice configured; set one in config/personas.json`
      );
    }
    voices[persona.slug] = persona.voice;
  }
  return voices;
}
