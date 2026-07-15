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
          resolve(JSON.stringify({
            tauri: Boolean(window.__TAURI_INTERNALS__),
            scripts: [...document.scripts].map((script) => script.src),
            text: document.body.innerText,
          }));
        } else if (Date.now() - started > 5000) {
          clearInterval(timer);
          reject(new Error('home did not finish loading'));
        }
      }, 100);
    })`);
    console.log(`HOME ${typeof home === "string" ? home : JSON.stringify(home)}`);
    const providers = await evaluate(
      `window.__TAURI_INTERNALS__.invoke('detect_providers').then((value) => JSON.stringify(value))`,
    );
    console.log(`PROVIDERS ${providers}`);
    const consoleText = await evaluate(`new Promise((resolve) => {
      const project = document.querySelector('.project-card:not(.project-card--new)');
      if (project) project.click();
      const started = Date.now();
      const timer = setInterval(() => {
        const text = document.body.innerText;
        if (
          document.querySelector('.console-composer textarea') ||
          document.querySelectorAll('.provider-card').length > 0
        ) {
          clearInterval(timer);
          resolve(text);
        } else if (Date.now() - started > 5000) {
          clearInterval(timer);
          resolve(text);
        }
      }, 150);
    })`);
    console.log(`CONSOLE ${JSON.stringify(consoleText)}`);
    if (!home.includes("今日は、何を") || !consoleText.includes("CREATOR CONSOLE")) {
      throw new Error("Expected CREEM screens were not rendered");
    }
    if (consoleText.includes("変更案を作っています")) {
      throw new Error("Interrupted AI planning was not recovered");
    }

    const providerList = JSON.parse(providers);
    const ready = providerList.some(
      (provider) =>
        provider.installed &&
        (provider.authenticated === true ||
          (provider.id === "agy" && provider.authenticated === null)),
    );
    if (!ready) {
      if (!consoleText.includes("ログインが必要です")) {
        throw new Error("Provider login guidance was not rendered");
      }
      return;
    }

    const aiResult = await evaluate(`new Promise((resolve) => {
      const textarea = document.querySelector('.console-composer textarea');
      if (!textarea) {
        resolve(JSON.stringify({ status: 'missing-composer', text: document.body.innerText }));
        return;
      }
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, '初心者向け動画の編集可能なベースを作って');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => document.querySelector('.button--send')?.click(), 50);
      const started = Date.now();
      const timer = setInterval(() => {
        const plan = document.querySelector('.edit-plan');
        const error = document.querySelector('.error-toast');
        if (plan || error || Date.now() - started > 120000) {
          clearInterval(timer);
          resolve(JSON.stringify({
            status: plan ? 'plan' : error ? 'error' : 'timeout',
            text: (plan || error || document.body).innerText,
          }));
        }
      }, 250);
    })`);
    console.log(`AI ${aiResult}`);
    if (JSON.parse(aiResult).status !== "plan") {
      throw new Error("AI edit plan was not rendered");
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
}, 150_000).unref();
