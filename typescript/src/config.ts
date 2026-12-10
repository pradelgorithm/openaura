import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { AuraConfig } from "./models.js";

/** Load and validate `aura.config.yml`. Throws on a missing file, bad YAML or an invalid config. */
export function loadConfig(path: string): AuraConfig {
  const data: unknown = parse(readFileSync(path, "utf8")) ?? {};
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new TypeError(`${path} must contain a YAML mapping at its root`);
  }
  return AuraConfig.parse(data);
}
