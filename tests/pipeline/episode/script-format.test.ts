import { describe, it, expect } from "vitest";
import { countWords, formatScript, parseScript } from "../../../src/pipeline/episode/script-format";
import { isPublicDomainUsa } from "../../../src/pipeline/episode/steps/ingest";
import { COPYRIGHTED_RDF, PUBLIC_DOMAIN_RDF, TEST_PERSONAS } from "../../../src/pipeline/episode/testing/fakes";

describe("parseScript", () => {
  it("reads speaker-marked lines into persona slugs", () => {
    const lines = parseScript("MARGO VALE: Hello there.\n\nFelix Okafor: Okay, hear me out.", TEST_PERSONAS);
    expect(lines).toEqual([
      { persona: "margo-vale", text: "Hello there." },
      { persona: "felix-okafor", text: "Okay, hear me out." },
    ]);
  });

  it("joins unmarked text onto the current speaker and defaults to the first Persona", () => {
    const lines = parseScript("Welcome.\n\nMARGO VALE: One.\nStill one.", TEST_PERSONAS.slice(0, 1));
    expect(lines).toEqual([
      { persona: "margo-vale", text: "Welcome." },
      { persona: "margo-vale", text: "One. Still one." },
    ]);
  });

  it("strips markdown emphasis and stage directions that would be read aloud", () => {
    const lines = parseScript("**MARGO VALE:** Hello *there*. [pause] (laughs) Fine.", TEST_PERSONAS);
    expect(lines).toEqual([{ persona: "margo-vale", text: "Hello there. Fine." }]);
  });

  it("treats a colon after an unknown name as ordinary speech", () => {
    const lines = parseScript("MARGO VALE: Here is the thing: it matters.", TEST_PERSONAS);
    expect(lines[0].text).toBe("Here is the thing: it matters.");
  });
});

describe("countWords and formatScript", () => {
  it("counts spoken words only, not speaker labels", () => {
    const lines = parseScript("MARGO VALE: one two three\n\nMARGO VALE: four five", TEST_PERSONAS);
    expect(countWords(lines)).toBe(5);
  });

  it("round-trips through formatScript", () => {
    const lines = parseScript("MARGO VALE: one two.\n\nFELIX OKAFOR: three.", TEST_PERSONAS);
    expect(parseScript(formatScript(lines, TEST_PERSONAS), TEST_PERSONAS)).toEqual(lines);
  });
});

describe("isPublicDomainUsa (INV-3)", () => {
  it("accepts only the Project Gutenberg public domain statement", () => {
    expect(isPublicDomainUsa(PUBLIC_DOMAIN_RDF)).toBe(true);
    expect(isPublicDomainUsa(COPYRIGHTED_RDF)).toBe(false);
    expect(isPublicDomainUsa("<rdf:RDF></rdf:RDF>")).toBe(false);
  });
});
