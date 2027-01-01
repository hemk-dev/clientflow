export const MAX_FILE_BYTES = 50 * 1024 * 1024;

const OFFICE = "application/vnd.openxmlformats-officedocument";
/** Extension → stored content type. SVG and HTML are left out on purpose: they can run scripts. */
export const FILE_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  pdf: "application/pdf", zip: "application/zip",
  docx: `${OFFICE}.wordprocessingml.document`, xlsx: `${OFFICE}.spreadsheetml.sheet`, pptx: `${OFFICE}.presentationml.presentation`,
  doc: "application/msword", xls: "application/vnd.ms-excel", ppt: "application/vnd.ms-powerpoint",
  txt: "text/plain", csv: "text/csv", md: "text/markdown",
};
export const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",");
export const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
export const typeForName = (name: string): string | null => FILE_TYPES[extensionOf(name)] ?? null;
export const isPreviewable = (type: string) => type === "application/pdf" || /^image\/(png|jpeg|gif|webp)$/.test(type);

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Checks the first bytes of a file against the type its name claims. */
export function contentMatchesType(head: Uint8Array, type: string) {
  const zip = starts(head, [0x50, 0x4b, 0x03, 0x04]) || starts(head, [0x50, 0x4b, 0x05, 0x06]);
  switch (type) {
    case "image/png": return starts(head, [0x89, 0x50, 0x4e, 0x47]);
    case "image/jpeg": return starts(head, [0xff, 0xd8, 0xff]);
    case "image/gif": return starts(head, [0x47, 0x49, 0x46, 0x38]);
    case "image/webp": return starts(head, [0x52, 0x49, 0x46, 0x46]) && starts(head, [0x57, 0x45, 0x42, 0x50], 8);
    case "application/pdf": return starts(head, [0x25, 0x50, 0x44, 0x46]);
    case "application/msword": case "application/vnd.ms-excel": case "application/vnd.ms-powerpoint":
      return starts(head, [0xd0, 0xcf, 0x11, 0xe0]);
    case "text/plain": case "text/csv": case "text/markdown": return !head.includes(0);
    default: return zip;
  }
}
