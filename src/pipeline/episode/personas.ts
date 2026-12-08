import { StopBookError } from "./types";
import type { Book, EngineConfig, Persona } from "./types";

/** An Episode has one or two hosts (decision of 2026-12-08). */
export const MAX_HOSTS = 2;

export function findPersona(config: EngineConfig, slug: string): Persona | null {
  return config.personas.find((p) => p.slug === slug) ?? null;
}

/** Why a list of Personas cannot host one Episode, or null when it can. */
export function hostListProblem(slugs: string[]): string | null {
  if (slugs.length === 0) return "This Book has no Persona";
  if (slugs.length > MAX_HOSTS) {
    return `An Episode has one or two Personas; ${slugs.length} were named`;
  }
  if (new Set(slugs).size !== slugs.length) {
    return "The same Persona was named twice; a two-host Episode needs two different Personas";
  }
  return null;
}

export function personasForBook(book: Book, config: EngineConfig): Persona[] {
  const problem = hostListProblem(book.personaSlugs);
  if (problem) throw new StopBookError(problem);
  return book.personaSlugs.map((slug) => {
    const persona = findPersona(config, slug);
    if (!persona) throw new StopBookError(`Unknown Persona "${slug}"`);
    return persona;
  });
}

/** "Margo Vale", or "Margo Vale and Dee Marlow" for a two-host Episode. */
export function hostNames(personas: Persona[]): string {
  return personas.map((p) => p.name).join(" and ");
}

/**
 * Returns each Persona's voice, refusing to continue if any is not yet chosen
 * or if two hosts would sound alike (AD-8).
 */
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
  if (new Set(Object.values(voices)).size !== Object.keys(voices).length) {
    throw new StopBookError(
      "Both Personas are set to the same narration voice; give each its own in config/personas.json"
    );
  }
  return voices;
}
