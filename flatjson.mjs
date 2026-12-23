#!/usr/bin/env node
// fesir: flatten JSON into one assignment per line so grep can search it; and back.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const PLAIN_KEY = /^[A-Za-z_$][\w$]*$/;

export function* flatten(value, path = "json", sort = false) {
  if (value !== null && typeof value === "object") {
    const array = Array.isArray(value);
    yield `${path} = ${array ? "[]" : "{}"};`;
    const keys = Object.keys(value);
    if (sort && !array) keys.sort();
    for (const key of keys) {
      const step = array ? `[${key}]` : PLAIN_KEY.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
      yield* flatten(value[key], path + step, sort);
    }
  } else yield `${path} = ${JSON.stringify(value)};`;
}

const STEP = /\.([A-Za-z_$][\w$]*)|\[(\d+)\]|\[("(?:\\.|[^"\\])*")\]/y;

export function parseLine(line) {
  if (!line.startsWith("json")) throw new Error(`not a flattened line: ${line}`);
  const steps = [];
  let pos = 4;
  for (;;) {
    STEP.lastIndex = pos;
    const step = STEP.exec(line);
    if (!step) break;
    steps.push(step[1] ?? (step[2] !== undefined ? Number(step[2]) : JSON.parse(step[3])));
    pos = STEP.lastIndex;
  }
  if (!line.startsWith(" = ", pos) || !line.endsWith(";")) throw new Error(`bad path in: ${line}`);
  return { steps, value: JSON.parse(line.slice(pos + 3, -1)) };
}

// Rebuilds the document; containers missing because grep removed them are recreated.
export function unflatten(lines) {
  const top = { root: undefined };
  for (const line of lines) {
    if (!line.trim() || line === "--") continue;
    const { steps, value } = parseLine(line);
    let node = top, key = "root";
    for (const step of steps) {
      if (node[key] === undefined) node[key] = typeof step === "number" ? [] : Object.create(null);
      if (node[key] === null || typeof node[key] !== "object") throw new Error(`conflicting path: ${line}`);
      node = node[key];
      key = step;
    }
    const empty = value !== null && typeof value === "object";
    if (!empty) node[key] = value;
    else if (node[key] === undefined) node[key] = Array.isArray(value) ? [] : Object.create(null);
  }
  return top.root;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { unflatten: { type: "boolean", short: "u" }, sort: { type: "boolean", short: "s" } },
  });
  if (positionals.length > 1) throw new Error("give one file, or pipe to stdin");
  const text = readFileSync(positionals[0] ?? 0, "utf8");
  if (values.unflatten) {
    const result = unflatten(text.split(/\r?\n/));
    if (result === undefined) throw new Error("no input lines");
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const line of flatten(JSON.parse(text), "json", values.sort)) process.stdout.write(line + "\n");
  }
}

process.stdout.on("error", (err) => { if (err.code === "EPIPE") process.exit(0); throw err; });
try { main(); } catch (err) { console.error(`flatjson: ${err.message}`); process.exitCode = 1; }
