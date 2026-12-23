/** The sample's drawings, by name: `seeds/pictures/<name>.jpg`, made for it. A cell that holds one says `#<name>`. */
const NAMES =
  "aiko-desk-1 aiko-desk-2 aiko-desk-3 aiko-desk-4 aiko-persimmon av-aiko av-elif av-greta av-henrik av-ines av-jonas av-lucia av-mara av-noor av-priya av-samuel av-tomasz bench duck elif-ferry greta-light hand-sheet henrik-fish ines-heron ines-porto jonas-teapot logo lucia-dog mara noor-night oskar-stairs priya-swatches quay sam-boots sam-hand-1 sam-hand-2 three-pencils tomasz-fog water-sheet";
export const SKETCH: ReadonlySet<string> = new Set(NAMES.split(" "));
export const drawingOf = (cell: unknown): string | null => (typeof cell === "string" && cell.startsWith("#") ? cell.slice(1) : null);
