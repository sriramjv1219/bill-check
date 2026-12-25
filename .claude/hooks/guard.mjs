// Stops Claude from touching secrets and real bills. Exit code 2 blocks the action.
// This is a safety net, not a wall: keep real bills encrypted and outside the repository.
let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const block = (why) => {
  console.error(`Blocked: ${why}`);
  process.exit(2);
};

let input;
try {
  input = JSON.parse(raw).tool_input ?? {};
} catch {
  block("the safety check could not read this request.");
}

const path = [input.file_path, input.path, input.glob, input.pattern_path]
  .filter(Boolean)
  .join("\n");
const command = input.command ?? "";
const text = `${path}\n${command}`;

if (/(^|[\s"'=:/<>(])\.env(?!\.example)(?![\w-])/m.test(text))
  block(
    ".env files hold keys. Ask the user to edit them. .env.example is fine.",
  );
if (/real-bills/i.test(text))
  block("real bills are private. Use the made-up test bills instead.");
if (
  /\bgit\b[^\n]*\bcommit\b[^\n]*(--no-verify|\s-[a-z]*n[a-z]*\b)/.test(command)
)
  block("commit checks must not be skipped. Fix what they report.");
if (/\bgit\b[^\n]*\bconfig\b[^\n]*(--global|--system)/.test(command))
  block("this project's Git settings stay in this repository.");
if (/\bclaude\b[^\n]*\bmcp\s+add\b[^\n]*(-s|--scope)[\s=]+user/.test(command))
  block("add connectors for this project only, not for every folder.");
