export type ModelInfo = {
  id: string;
  label: string;
  inputPerMillion: number;
  outputPerMillion: number;
  context: string;
  notes: string;
};

export const MODELS: ModelInfo[] = [
  {
    id: "grok-4.7",
    label: "Grok 4.7",
    inputPerMillion: 2,
    outputPerMillion: 6,
    context: "500k",
    notes: "Flagship coding and general model",
  },
  {
    id: "grok-4.6",
    label: "Grok 4.6",
    inputPerMillion: 2,
    outputPerMillion: 6,
    context: "500k",
    notes: "Previous flagship",
  },
  {
    id: "grok-4.3",
    label: "Grok 4.3",
    inputPerMillion: 1.25,
    outputPerMillion: 2.5,
    context: "1M",
    notes: "Lower-cost long-context model",
  },
  {
    id: "grok-4",
    label: "Grok 4",
    inputPerMillion: 3,
    outputPerMillion: 15,
    context: "256k",
    notes: "Earlier Grok 4 release",
  },
  {
    id: "grok-3",
    label: "Grok 3",
    inputPerMillion: 3,
    outputPerMillion: 15,
    context: "131k",
    notes: "Prior generation",
  },
  {
    id: "grok-3-mini",
    label: "Grok 3 Mini",
    inputPerMillion: 0.3,
    outputPerMillion: 0.5,
    context: "131k",
    notes: "Fast, inexpensive mini model",
  },
];

export const DEFAULT_MODEL = "grok-4.7";

export function getModel(id: string): ModelInfo {
  return MODELS.find((model) => model.id === id) ?? MODELS[0];
}

export function isAllowedModel(id: string): boolean {
  return MODELS.some((model) => model.id === id);
}

export function modelQuality(id: string): "flagship" | "standard" | "mini" {
  if (id === "grok-3-mini") return "mini";
  if (id === "grok-3" || id === "grok-4") return "standard";
  return "flagship";
}
