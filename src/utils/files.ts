export async function readFileBytes(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();

  return new Uint8Array(buffer);
}

export async function readFileText(file: File): Promise<string> {
  const bytes = await readFileBytes(file);

  return new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
}

export function downloadFile(
  data: string | Uint8Array,
  filename: string,
  mimeType = "application/octet-stream",
): void {
  const content = typeof data === "string" ? data : new Uint8Array(data).buffer;

  const blob = new Blob([content], {
    type: mimeType,
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30_000);
}
