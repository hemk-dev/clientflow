type Cell = string | number | null | undefined;
function cell(v: Cell) {
  let s = v === null || v === undefined ? "" : String(v);
  // Text that starts like a formula would run when the file is opened in a spreadsheet.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** The leading mark makes Excel read the file as UTF-8. */
export const toCsv = (rows: Cell[][]) => `\ufeff${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
