/** Only locally generated SVG data is supported by the text-based virtual disk.
 * Do not fetch or silently convert remote provider URLs. */
export function localSvgForDisk(url: string, provider: string): string | null {
  const prefix = "data:image/svg+xml;utf8,";
  if (provider !== "nucleus-art (yerel, deterministik)" || !url.startsWith(prefix)) return null;
  try {
    const svg = decodeURIComponent(url.slice(prefix.length));
    return svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.endsWith("</svg>") ? svg : null;
  } catch { return null; }
}
