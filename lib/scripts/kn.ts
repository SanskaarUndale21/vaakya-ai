import type { Script } from "./en";

/**
 * Kannada lines. Only lines given in the spec or checked as simple, common
 * phrases are here; anything missing falls back to Hindi (spec 18).
 * Needs native-speaker review before real use.
 */
export const kn: Script = {
  greeting: "Namaskara {honorific}! Naanu Vaakya. Hattu nimisha abhyasa maadona?",
  consentRetry: "Nanna maatu kelistideya?",
  praise: ["Chennagide!", "Tumba chennagide!", "Bahala olleyadu!"],
  medicalDeflect: "Idannu doctor hatra keli. Nimma therapist ge naanu note maadiddini.",
  redFlag: "Iga abhyasa nillisona. {name} avarige husharilla andre, takshana 108 ge call maadi.",
  fatigueAsk: "Sustaagideya? Ivattu saaku maadona?",
  closing: "Ivattu {count} vasthugala hesaru helidri. {comparison} Naale {time} ge sigona!",
};
