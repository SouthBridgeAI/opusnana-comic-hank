/**
 * check-deps.ts
 *
 * Checks that all required dependencies are available.
 * Run as a rig before the first codon to fail early.
 *
 * Usage: bun run check-deps.ts [--install]
 *
 * With --install: attempts to install missing npm packages.
 * Without: just reports what's missing and exits non-zero if anything is.
 */

import { execSync } from "child_process";
import { existsSync } from "fs";
import { resolve, join } from "path";
import { parseArgs } from "util";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    install: { type: "boolean", default: false },
  },
});

const autoInstall = values.install ?? false;

interface Check {
  name: string;
  check: () => boolean;
  fix?: () => boolean;
  required: boolean;
  help: string;
}

function commandExists(cmd: string): boolean {
  try {
    execSync(`which ${cmd}`, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function getVersion(cmd: string): string {
  try {
    return execSync(`${cmd} --version 2>/dev/null`, { stdio: "pipe" })
      .toString()
      .trim()
      .split("\n")[0];
  } catch {
    return "unknown";
  }
}

function envSet(name: string): boolean {
  return !!process.env[name] && process.env[name]!.length > 0;
}

const checks: Check[] = [
  {
    name: "bun",
    check: () => commandExists("bun"),
    required: true,
    help: "Install bun: curl -fsSL https://bun.sh/install | bash",
  },
  {
    name: "node",
    check: () => commandExists("node"),
    required: true,
    help: "Install Node.js: https://nodejs.org/ (v18+ required)",
  },
  {
    name: "npx",
    check: () => commandExists("npx"),
    required: true,
    help: "npx comes with Node.js. Install Node.js: https://nodejs.org/",
  },
  {
    name: "GOOGLE_API_KEY",
    check: () => envSet("GOOGLE_API_KEY") || envSet("GEMINI_API_KEY"),
    required: true,
    help: "Get a key at https://aistudio.google.com/apikey then: export GOOGLE_API_KEY='your-key'",
  },
  {
    name: "ANTHROPIC_API_KEY",
    check: () => envSet("ANTHROPIC_API_KEY"),
    required: true,
    help: "Get a key at https://console.anthropic.com/ then: export ANTHROPIC_API_KEY='your-key'",
  },
  {
    name: "npm packages",
    check: () => {
      const nodeModules = join(resolve("."), "node_modules");
      if (
        !existsSync(join(nodeModules, "@google/genai")) ||
        !existsSync(join(nodeModules, "sharp")) ||
        !existsSync(join(nodeModules, "pdf-lib"))
      ) {
        return false;
      }
      // Verify sharp's native binary works (platform-specific)
      try {
        execSync("bun -e \"require('sharp')\"", { stdio: "pipe" });
      } catch {
        return false;
      }
      return true;
    },
    fix: () => {
      try {
        console.log("  Installing npm packages...");
        execSync("bun install --frozen-lockfile 2>/dev/null || bun install", {
          stdio: "inherit",
        });
        return true;
      } catch {
        return false;
      }
    },
    required: true,
    help: "Run: cd scripts && bun install",
  },
];

// Run checks
console.log("=== Comic Creator — Dependency Check ===\n");

let allPassed = true;
const failures: Check[] = [];

for (const check of checks) {
  const ok = check.check();

  if (ok) {
    let version = "";
    if (["bun", "node", "npx"].includes(check.name)) {
      version = ` (${getVersion(check.name)})`;
    }
    console.log(`  ✓ ${check.name}${version}`);
  } else {
    if (autoInstall && check.fix) {
      console.log(`  ⚠ ${check.name} — missing, attempting install...`);
      const fixed = check.fix();
      if (fixed) {
        console.log(`  ✓ ${check.name} — installed!`);
        continue;
      }
    }

    console.log(`  ✗ ${check.name} — MISSING`);
    console.log(`    → ${check.help}`);
    failures.push(check);

    if (check.required) {
      allPassed = false;
    }
  }
}

console.log("");

if (allPassed) {
  console.log("All dependencies satisfied. Ready to make comics!\n");
} else {
  const requiredFails = failures.filter((f) => f.required);
  console.log(`${requiredFails.length} required dependency(s) missing.\n`);
  console.log("Fix the issues above, then try again.");
  console.log(
    "For npm packages, you can run: bun run check-deps.ts --install\n",
  );
  process.exit(1);
}
