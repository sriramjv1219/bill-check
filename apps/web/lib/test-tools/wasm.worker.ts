// A very small WebAssembly worker, to prove that workers start under the live security policy (S11.7).
// It also tries what the policy must refuse.

// (module (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add))
const program = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7,
  7, 1, 3, 97, 100, 100, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11,
]);

const refused: string[] = [];
self.addEventListener("securitypolicyviolation", (event) =>
  refused.push(event.effectiveDirective),
);

const attempt = async (action: () => unknown) => {
  try {
    await action();
    return "allowed";
  } catch (error) {
    return (error as Error).name;
  }
};

self.onmessage = async ({ data }: MessageEvent<{ outside: string }>) => {
  const { instance } = await WebAssembly.instantiate(program);
  const add = instance.exports.add as (a: number, b: number) => number;
  const textAsCode = await attempt(() => new Function("return 1")());
  const outside = await attempt(() => fetch(data.outside));
  const own = await attempt(() => fetch("/icon.svg"));
  // Violation events arrive just after the attempts.
  await new Promise((done) => setTimeout(done, 50));
  self.postMessage({ sum: add(2, 3), textAsCode, outside, own, refused });
};

export {};
