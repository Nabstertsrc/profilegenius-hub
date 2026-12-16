#!/usr/bin/env node
// Deletes concept pages whose meta.json expires_at has passed.
// Runs from the GitHub Action, so removal happens even when the laptop is off.
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.env.CONCEPTS_DIR || "leadswebsite";
const ttlDays = Number(process.env.CONCEPT_TTL_DAYS || 3);
const now = Date.now();
let entries = [];
try { entries = readdirSync(root, { withFileTypes: true }); } catch { process.exit(0); }

let removed = 0;
for (const entry of entries) {
  if (!entry.isDirectory()) continue;
  const dir = join(root, entry.name);
  let expires = null;
  try { expires = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")).expires_at || null; } catch {}
  const expired = expires ? new Date(expires).getTime() < now : false;
  const orphan = !expires && now - statSync(dir).mtimeMs > ttlDays * 864e5;
  if (expired || orphan) {
    rmSync(dir, { recursive: true, force: true });
    removed++;
    console.log("removed", dir);
  }
}
console.log(removed + " concept page(s) removed");
