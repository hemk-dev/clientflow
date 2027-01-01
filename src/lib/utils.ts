import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name?: string | null) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return [parts[0], parts.length > 1 ? parts[parts.length - 1] : ""].map((p) => Array.from(p)[0] ?? "").join("").toUpperCase();
}

export function slugify(input: string) {
  return input.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

/** Only same-site paths are safe as a post-login destination. */
export function safeNext(next: unknown, fallback = "/app") {
  return typeof next === "string" && /^\/(?![/\\])/.test(next) && !/[\r\n\t]/.test(next) ? next : fallback;
}
