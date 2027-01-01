type Fields = Record<string, unknown>;
const SECRET = /pass|token|secret|authorization|cookie|html/i;

function clean(fields: Fields): Fields {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k,
    SECRET.test(k) ? "[redacted]" : v instanceof Error ? { name: v.name, message: v.message, stack: v.stack } : v]));
}
function write(level: "info" | "warn" | "error", message: string, fields: Fields = {}) {
  if (process.env.VITEST) return;
  console[level](JSON.stringify({ level, time: new Date().toISOString(), message, ...clean(fields) }));
}
/** One JSON object per line, so Vercel or any log drain can filter by field. */
export const log = {
  info: (m: string, f?: Fields) => write("info", m, f),
  warn: (m: string, f?: Fields) => write("warn", m, f),
  error: (m: string, f?: Fields) => write("error", m, f),
};
