/** Mentions are stored inline as @[Display name](userId), so they survive a rename. */
const MENTION = /@\[([^\]\n]{1,100})\]\(([a-z0-9]{1,64})\)/gi;

export const mentionIds = (body: string) => [...new Set([...body.matchAll(MENTION)].map((m) => m[2]))];
export const plainMentions = (body: string) => body.replace(MENTION, "@$1");

export function splitMentions(body: string): { text: string; mention: boolean }[] {
  const out: { text: string; mention: boolean }[] = [];
  let at = 0;
  for (const m of body.matchAll(MENTION)) {
    if (m.index > at) out.push({ text: body.slice(at, m.index), mention: false });
    out.push({ text: `@${m[1]}`, mention: true });
    at = m.index + m[0].length;
  }
  if (at < body.length) out.push({ text: body.slice(at), mention: false });
  return out;
}
