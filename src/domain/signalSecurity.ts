/**
 * Regex patterns matching sensitive credentials and secrets.
 */
const SENSITIVE_KEY_PATTERNS: ReadonlyArray<RegExp> = [
  // OpenAI, Anthropic, GitHub, Slack, etc. style keys: sk-..., rk-..., ghp-..., xox...
  /\b(?:sk|rk|ak|ghp|xox[baprs]|sess|live|test)-[A-Za-z0-9_-]{6,}\b/gi,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]+/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /(?:AWS_SECRET|aws_secret_access_key)[\s:=]+['"]?[A-Za-z0-9/+=]{40}/gi,
  // Google API keys: AIza...
  /\bAIza[A-Za-z0-9_-]{20,}\b/g,
  // Bearer / Basic tokens in headers or logs
  /\b(?:bearer|basic)\s+[A-Za-z0-9._~+/-]+=*/gi,
  // Key-value pairs in strings or query params: apiKey=..., token: ...
  /(\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|credential|private[_-]?key|authorization)\b["']?\s*[:=]\s*)(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?:(?:bearer|basic)\s+)?[^&\s"',;]+)/gi,
];

/**
 * Pure function: scrubs all known and pattern-matched secrets from text.
 * Never throws.
 */
export function sanitizeSignalText(
  text: string,
  knownSecrets?: readonly string[],
): string {
  if (!text) return "";
  let result = text;

  // 1. Explicitly scrub any known secrets passed in
  if (knownSecrets && knownSecrets.length > 0) {
    for (const secret of knownSecrets) {
      if (!secret || typeof secret !== "string" || secret.trim().length < 3) {
        continue;
      }
      // Global string replacement
      result = result.split(secret).join("[REDACTED]");
    }
  }

  // 2. Scrub standard pattern matches
  for (const pattern of SENSITIVE_KEY_PATTERNS) {
    pattern.lastIndex = 0;
    result = result.replace(pattern, (match, prefix) => {
      if (typeof prefix === "string" && prefix) {
        return `${prefix}[REDACTED]`;
      }
      if (/^bearer\s+/i.test(match)) {
        return "Bearer [REDACTED]";
      }
      if (/^basic\s+/i.test(match)) {
        return "Basic [REDACTED]";
      }
      return "[REDACTED]";
    });
  }

  return result;
}
