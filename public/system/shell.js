const BASE = 1024;
const SIZE = BASE + 4096;

async function loadShell() {
  const url = new URL("./shell.wasm", import.meta.url);
  if (url.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return readFile(url);
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Shell load failed (${response.status})`);
  return response.arrayBuffer();
}

export async function createShell() {
  const { instance } = await WebAssembly.instantiate(await loadShell(), {});
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();
  const address = wasm.blood_alloc(SIZE, 16) >>> 0;
  if (!address) throw new Error("Shell allocation failed");
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

  return function parse(line) {
    const memory = new Uint8Array(wasm.memory.buffer, address, SIZE);
    const input = memory.subarray(BASE);
    const { read, written } = encoder.encodeInto(line, input);
    if (read !== line.length) {
      return { command: "error", args: [], text: "Line exceeds 4096 UTF-8 bytes." };
    }
    const result = wasm.shell_parse(address, SIZE, written);
    // Blood returns either a byte count for a dispatch or a numeric result.
    if (memory[0] === 4) {
      const text = Number.isFinite(result) ? String(Number(result.toPrecision(15))) : "calc: out of range";
      return { command: "print", args: [], text };
    }
    const label = decoder.decode(memory.subarray(1, memory.indexOf(0, 1)));
    switch (memory[0]) {
      case 1: {
        const args = result ? decoder.decode(input.subarray(0, result - 1)).split("\0") : [];
        return { command: label, args };
      }
      case 2: return { command: "print", args: [], text: label };
      case 3: return { command: "error", args: [], text: label };
      default: throw new Error("Invalid shell result");
    }
  };
}
