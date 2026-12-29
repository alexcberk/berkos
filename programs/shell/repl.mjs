// Local interpreter console. Show host requests without performing desktop I/O.
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { createShell } from "../../public/system/shell.js";

const parse = await createShell();
const terminal = createInterface({ input: stdin, output: stdout, prompt: "shell> " });
terminal.prompt();
for await (const line of terminal) {
  const request = parse(line);
  if (request.command === "exit") break;
  if (request.command === "clear") console.clear();
  else if (request.command === "echo") console.log(request.args.join(" "));
  else if (request.command === "error") console.error(request.text);
  else if (request.command === "print") console.log(request.text);
  else console.log(request);
  terminal.prompt();
}
terminal.close();
