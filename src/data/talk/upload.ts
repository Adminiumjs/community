/** What may go with a post, looked at before it is sent: Adminium looks again, and takes out where and when a picture was made. */
export const MIB = 1024 * 1024;
export const MOST_PICTURES = 4;
export const MOST_FILES = 4;
export const PICTURE_BYTES = 5 * MIB;
export const FILE_BYTES = 25 * MIB;
export const PICTURE_TYPES = "image/jpeg,image/png,.jpg,.jpeg,.png";
export const FILE_TYPES = ".pdf,.docx,.xlsx,.pptx,.zip,.mp3,.m4a,.wav";

export type NotTaken = { why: "heic" } | { why: "kind" } | { why: "large"; mb: number };
const extension = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
/** Rounded up: "5 MB" would be no reason. */
const mb = (bytes: number) => Math.ceil((bytes / MIB) * 10) / 10;

export function pictureProblem(file: File): NotTaken | null {
  const ext = extension(file.name);
  if (/hei[cf]/i.test(file.type) || ext === "heic" || ext === "heif") return { why: "heic" };
  if (!["image/jpeg", "image/png"].includes(file.type) || (ext !== "" && !["jpg", "jpeg", "png"].includes(ext))) return { why: "kind" };
  return file.size > PICTURE_BYTES ? { why: "large", mb: mb(file.size) } : null;
}
export function fileProblem(file: File): NotTaken | null {
  if (!FILE_TYPES.split(",").includes(`.${extension(file.name)}`)) return { why: "kind" };
  return file.size > FILE_BYTES ? { why: "large", mb: mb(file.size) } : null;
}
