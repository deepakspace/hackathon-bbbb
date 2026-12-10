// Server-only. Agent 1: Vision & Metadata Extractor.
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";
import { llmJson, obj, str, type Part } from "./llm.server";

export const attributesParse = z.object({
  title: z.string(),
  category: z.string(),
  brand: z.string(),
  primary_color: z.string(),
  distinctive_marks: z.array(z.string()),
  public_description: z.string(),
  private_details: z.string(),
});
export type Attributes = z.infer<typeof attributesParse>;

export const attributesSchema = obj({
  title: str,
  category: str,
  brand: str,
  primary_color: str,
  distinctive_marks: { type: "array", items: str },
  public_description: str,
  private_details: str,
});

export async function visionAgent(input: {
  kind: "found" | "lost";
  image: string | null;
  note: string;
  location: string;
  when: string;
}): Promise<Attributes> {
  const parts: Part[] = [
    {
      type: "text",
      text: `Report type: ${input.kind.toUpperCase()} item\nLocation: ${input.location}\nTime: ${input.when}\nNote from the person: ${input.note || "(none)"}`,
    },
  ];
  if (input.image) parts.push({ type: "image_url", image_url: { url: input.image } });
  return llmJson({
    name: "item_attributes",
    system: `You are the Vision & Metadata Extractor Agent of a campus lost-and-found system.
Extract structured attributes for the item from the photo (if any) and the note.
- title: 2-5 words: main colour, brand and item type only, e.g. "Black boAt earbuds case". Never put a distinctive mark, attachment, strap/sticker detail, name or number in the title.
- category: one of Phone, Earbuds, ID Card, Watch, Bag, Keys, Wallet, Laptop, Book, Bottle, Clothing, Accessory, Other.
- brand, primary_color: empty string when unknown.
- distinctive_marks: every identifying detail you can see or that is mentioned: scratches, stickers, engravings, names, numbers, attachments, contents. Empty array if none.
- public_description: ONE generic sentence that is safe to publish. It may mention item type, brand and where it was found. It MUST NOT mention any distinctive mark, name, number, sticker, engraving, attachment or content.
- private_details: 1-3 sentences describing everything identifying, for internal matching only.
Never invent details that are not visible or stated.`,
    parts,
    schema: attributesSchema,
    parse: attributesParse,
  });
}

export function attributeCount(a: Attributes): number {
  return (
    [a.category, a.brand, a.primary_color].filter(Boolean).length +
    2 +
    (a.distinctive_marks.length > 0 ? 1 : 0)
  );
}

export const storedAttributes = attributesParse.partial();
export function readAttributes(j: Json, fallbackTitle: string): Attributes {
  const p = storedAttributes.safeParse(j);
  const d = p.success ? p.data : {};
  return {
    title: d.title ?? fallbackTitle,
    category: d.category ?? "Other",
    brand: d.brand ?? "",
    primary_color: d.primary_color ?? "",
    distinctive_marks: d.distinctive_marks ?? [],
    public_description: d.public_description ?? "",
    private_details: d.private_details ?? "",
  };
}
