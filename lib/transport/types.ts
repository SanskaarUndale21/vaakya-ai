import type { Lang } from "@/lib/types";

export type SpeechCapture = {
  transcript: string;
  confidence?: number;
  language?: string;
  audioPath?: string;
  latencyMs?: number;
  /** Set when the server already ran intent + matching for this turn. */
  serverResult?: unknown;
};

/**
 * How the session engine reaches the patient. The engine is transport-agnostic:
 * BrowserTransport (mic + speaker in a web page) is implemented; a phone-line
 * transport can implement the same three methods later.
 */
export interface CallTransport {
  speak(text: string, lang: Lang): Promise<void>;
  /** Resolves with what was heard, or null on silence timeout. */
  listen(timeoutSec: number): Promise<SpeechCapture | null>;
  end(): Promise<void>;
}
