import { z } from "zod";

export const ENTERPRISE_MODULES = [
  "SAP SD Blueprint & BPD",
  "SAP MM Blueprint & BPD",
  "SAP SD-MM Integration Document",
] as const;
export const DEVELOPMENT_LANGUAGES = [
  "ABAP",
  "HTML",
  "Python",
  "JavaScript",
  "TypeScript",
  "Java",
  "C++",
  "SQL",
] as const;
export const studioLanguages = [...ENTERPRISE_MODULES, ...DEVELOPMENT_LANGUAGES] as const;
export const blueprintSchema = z.object({
  mermaid: z.string(),
  overview: z.string(),
  steps: z.array(z.object({ step: z.string(), actor: z.string(), detail: z.string() })),
  tcodes: z.array(z.object({ code: z.string(), description: z.string() })),
  masterData: z.array(z.object({ element: z.string(), purpose: z.string() })),
  validation: z.array(z.string()),
  notes: z.array(z.string()),
  nodes: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      kind: z.enum(["process", "decision", "terminator"]),
    }),
  ),
  edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string() })),
});
export const assetSchema = z.object({
  code: z.string(),
  notes: z.array(z.string()),
  blueprint: blueprintSchema.nullable(),
});
export type StudioAsset = z.infer<typeof assetSchema>;
export type BlueprintResult = z.infer<typeof blueprintSchema>;
export const runSchema = z.object({
  language: z.enum(studioLanguages),
  mode: z.enum(["fix", "modernize"]).default("fix"),
  input: z.string().trim().min(1).max(24000),
});
export function readAsset(text: string): StudioAsset | null {
  try {
    const value = assetSchema.safeParse(JSON.parse(text));
    return value.success ? value.data : null;
  } catch {
    return null;
  }
}
export const isEnterprise = (language: string) =>
  (ENTERPRISE_MODULES as readonly string[]).includes(language);
