export const options = (o: Record<string, string | { label: string }>) => Object.entries(o).map(([value, l]) => ({ value, label: typeof l === "string" ? l : l.label }));
