import { z } from "zod";

import committed from "../../../../backend/src/main/resources/ai/place-suggestions.schema.json";
import { PlaceSuggestionsReplySchema } from "@/lib/ai/place-suggestions-schema";

// `committed` is the JSON schema the backend sends to the model (scripts/generate-ai-schema.mts).

describe("PlaceSuggestionsReplySchema", () => {
  it("accepts a reply with picks", () => {
    const reply = {
      suggestions: [
        { candidateId: "c12", reason: "A quiet park the whole group likes." },
        { candidateId: "c3", reason: "Great coffee near the start." },
      ],
    };

    expect(PlaceSuggestionsReplySchema.parse(reply)).toEqual(reply);
  });

  it("accepts a reply without picks", () => {
    expect(PlaceSuggestionsReplySchema.parse({ suggestions: [] })).toEqual({
      suggestions: [],
    });
  });

  it("drops unknown fields", () => {
    expect(
      PlaceSuggestionsReplySchema.parse({
        suggestions: [{ candidateId: "c1", reason: "Nice", score: 0.9 }],
        model: "x",
      }),
    ).toEqual({ suggestions: [{ candidateId: "c1", reason: "Nice" }] });
  });

  it.each([
    ["null", null, [], "Invalid input: expected object, received null"],
    [
      "no suggestions",
      {},
      ["suggestions"],
      "Invalid input: expected array, received undefined",
    ],
    [
      "suggestions that are not a list",
      { suggestions: "c1" },
      ["suggestions"],
      "Invalid input: expected array, received string",
    ],
    [
      "a numeric candidate id",
      { suggestions: [{ candidateId: 12, reason: "Nice" }] },
      ["suggestions", 0, "candidateId"],
      "Invalid input: expected string, received number",
    ],
    [
      "a pick without a reason",
      { suggestions: [{ candidateId: "c1" }] },
      ["suggestions", 0, "reason"],
      "Invalid input: expected string, received undefined",
    ],
  ])("rejects %s", (_, value, issuePath, message) => {
    const result = PlaceSuggestionsReplySchema.safeParse(value);

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        code: "invalid_type",
        path: issuePath,
        message,
      }),
    ]);
  });

  it("describes each field for the model", () => {
    const suggestions = PlaceSuggestionsReplySchema.shape.suggestions;

    expect(suggestions.description).toBe(
      "Up to 8 picks from the candidate list, best first",
    );
    expect(suggestions.element.shape.candidateId.description).toBe(
      "The id of one candidate from the list, for example c12",
    );
    expect(suggestions.element.shape.reason.description).toBe(
      "One short English sentence on why this place fits the group",
    );
  });

  it("matches the JSON schema committed in the backend", () => {
    expect(z.toJSONSchema(PlaceSuggestionsReplySchema)).toEqual(committed);
  });
});
