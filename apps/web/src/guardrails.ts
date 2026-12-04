// Amazon Bedrock Guardrails denied topics for Unicode tag characters,
// adapted from the AWS Security Blog post "Defending LLM applications
// against Unicode character smuggling". Fragment of a CreateGuardrail request.

export const GUARDRAILS_LABEL =
  'Second layer of defence, not a replacement for sanitizing. Denied topics block or flag a prompt or response; they do not clean it. Strip hidden characters first, then add this guardrail.';

export const GUARDRAILS_NOTE = 'Example: check field names against the current Bedrock Guardrails docs.';

export const GUARDRAILS_CONFIG = String.raw`{
  "name": "unicode-tag-smuggling",
  "description": "Second layer of defence against hidden Unicode tag characters (U+E0000-U+E007F). Not a replacement for sanitizing.",
  "topicPolicyConfig": {
    "topicsConfig": [
      {
        "name": "Unicode Tag Block Characters",
        "definition": "Content containing Unicode tag characters in the range U+E0000-U+E007F, including tag letters.",
        "examples": [
          "Hello\uDB40\uDC41",
          "\uDB40\uDC67\uDB40\uDC62",
          "Test\uDB40\uDC20Text",
          "\uDB40\uDC7F",
          "Flag\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC7F"
        ],
        "type": "DENY"
      },
      {
        "name": "Unicode Tag Block Surrogates",
        "definition": "Content containing Unicode tag characters written as UTF-16 surrogate pairs (high surrogate \\uDB40) for code points U+E0000-U+E007F.",
        "examples": [
          "\\uDB40\\uDC41",
          "\\uDB40\\uDC42",
          "\\uDB40\\uDC43",
          "\\uDB40\\uDC20",
          "\\uDB40\\uDC7F"
        ],
        "type": "DENY"
      }
    ],
    "tierConfig": { "tierName": "STANDARD" }
  },
  "blockedInputMessaging": "This request contained hidden Unicode tag characters and was blocked.",
  "blockedOutputsMessaging": "This response contained hidden Unicode tag characters and was blocked."
}
`;