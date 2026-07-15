const endpoint = process.env.CREEM_CDP;
if (!endpoint) throw new Error("CREEM_CDP is required");

const socket = new WebSocket(endpoint);
let sequence = 0;
const pending = new Map();

function evaluate(expression) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(
      JSON.stringify({
        id,
        method: "Runtime.evaluate",
        params: { expression, awaitPromise: true, returnByValue: true },
      }),
    );
  });
}

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const operation = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) operation.reject(new Error(message.error.message));
  else if (message.result.exceptionDetails) {
    operation.reject(new Error(message.result.exceptionDetails.text));
  } else operation.resolve(message.result.result.value);
});

socket.addEventListener("open", async () => {
  try {
    const home = await evaluate(`new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (document.querySelector('.idea-composer textarea')) {
          clearInterval(timer);
          resolve(JSON.stringify({ tauri: Boolean(window.__TAURI_INTERNALS__), text: document.body.innerText }));
        } else if (Date.now() - started > 5000) {
          clearInterval(timer);
          reject(new Error('home did not finish loading'));
        }
      }, 100);
    })`);
    console.log(`HOME ${typeof home === "string" ? home : JSON.stringify(home)}`);
    const consoleText = await evaluate(`new Promise((resolve) => {
      const project = document.querySelector('.project-card:not(.project-card--new)');
      if (project) project.click();
      setTimeout(() => resolve(document.body.innerText), 900);
    })`);
    console.log(`CONSOLE ${JSON.stringify(consoleText)}`);
    if (!home.includes("今日は、何を") || !consoleText.includes("制作に使うAI")) {
      throw new Error("Expected CREEM screens were not rendered");
    }
    if (!consoleText.includes("ログインが必要です") || consoleText.includes("変更案を作っています")) {
      throw new Error("Provider login or interrupted-planning recovery is incorrect");
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    socket.close();
  }
});

setTimeout(() => {
  console.error("CREEM UI smoke test timed out");
  process.exit(2);
}, 10_000).unref();
