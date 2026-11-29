/** Refresh the checked-in tool art. The site build reads only local files. */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const icons = {
  // Blizzard's Bronzebeard Family Compass, via the Wowhead CDN.
  "wow-compass.jpg": {
    url: "https://wow.zamimg.com/images/wow/icons/large/inv_10_dungeonjewelry_explorer_trinket_1compass_color5.jpg",
    sha256: "1e1355362b6d1fb4aeb6ca7629af0144040ce54e55d35b31c7591821027283d9",
  },
  // TFT prismatic augment artwork, via TFT Academy.
  "tft-prismatic.webp": {
    url: "https://tftacademy.com/_app/immutable/assets/prismatic.DeChTa6N.webp",
    sha256: "31163f9d056861c3bebd931eaa86ab0cfe9d36c30c9370549f68d3794f9c51d4",
  },
};

const directory = new URL("../assets/home-icons/", import.meta.url);
await mkdir(directory, { recursive: true });
for (const [name, { url, sha256 }] of Object.entries(icons)) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status} from ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== sha256)
    throw new Error(`${name}: upstream bytes changed. Review the image before updating its checksum.`);
  await writeFile(new URL(name, directory), bytes);
  console.log(`Cached ${name}`);
}
