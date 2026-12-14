import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const filesToScan = [
  path.join(repoRoot, "frontend", "src", "lib", "foodImages.ts"),
  path.join(repoRoot, "supabase", "seed", "seed.py"),
];

const urlRegex = /https:\/\/images\.unsplash\.com\/[^\s"'`]+/g;
const urls = new Set();

for (const filePath of filesToScan) {
  if (!fs.existsSync(filePath)) continue;
  const content = fs.readFileSync(filePath, "utf8");
  for (const match of content.matchAll(urlRegex)) {
    urls.add(match[0]);
  }
}

console.log(`Checking ${urls.size} unique image URLs...`);

const failures = [];
await Promise.all(
  [...urls].map(async (url) => {
    try {
      const res = await fetch(url, { method: "HEAD" });
      if (!res.ok) {
        failures.push({ url, status: res.status });
      }
    } catch (err) {
      failures.push({ url, status: err instanceof Error ? err.message : "fetch error" });
    }
  })
);

if (failures.length > 0) {
  console.error("Failed image URLs:");
  for (const f of failures) {
    console.error(`  [${f.status}] ${f.url}`);
  }
  process.exit(1);
}

console.log(`All ${urls.size} image URLs returned HTTP 200.`);
