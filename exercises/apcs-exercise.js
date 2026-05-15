// apcs-exercise.js — embeddable code-exercise widget for lesson pages.
//
// Usage in a lesson page:
//
//   <div class="apcs-exercise"
//        data-language="java"
//        data-starter="public class Main { public static void main(String[] a) { System.out.println(&quot;hi&quot;); } }">
//   </div>
//
//   <script>
//     ApcsExercise.configure({
//       proxyUrl: "https://apcs-judge0-proxy.example.workers.dev/run",
//     });
//     ApcsExercise.mountAll();
//   </script>
//
// Or instantiate one explicitly: `ApcsExercise.mount(element, { language, starter })`.

(function (global) {
  "use strict";

  const LANGUAGES = {
    java:       { id: 91, label: "Java 17" },
    python:     { id: 71, label: "Python 3" },
    javascript: { id: 93, label: "JavaScript" },
  };

  const config = {
    proxyUrl: "https://your-judge0.up.railway.app/run", // overridden by configure()
  };

  function configure(opts) {
    Object.assign(config, opts || {});
  }

  function mountAll(root) {
    const scope = root || document;
    scope.querySelectorAll(".apcs-exercise:not([data-apcs-mounted])").forEach((el) => {
      mount(el);
    });
  }

  function mount(el, opts) {
    opts = opts || {};
    const language = (opts.language || el.dataset.language || "java").toLowerCase();
    const lang = LANGUAGES[language];
    if (!lang) {
      el.textContent = `apcs-exercise: unknown language "${language}"`;
      return;
    }
    const starter = opts.starter != null ? opts.starter : el.dataset.starter || "";

    el.dataset.apcsMounted = "true";
    el.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "apcs-exercise__wrap";

    const header = document.createElement("div");
    header.className = "apcs-exercise__header";
    header.textContent = lang.label;
    wrap.appendChild(header);

    const editor = document.createElement("textarea");
    editor.className = "apcs-exercise__editor";
    editor.spellcheck = false;
    editor.value = starter;
    editor.rows = Math.max(6, starter.split("\n").length + 1);
    wrap.appendChild(editor);

    const controls = document.createElement("div");
    controls.className = "apcs-exercise__controls";

    const runBtn = document.createElement("button");
    runBtn.type = "button";
    runBtn.className = "apcs-exercise__run";
    runBtn.textContent = "Run";
    controls.appendChild(runBtn);

    const status = document.createElement("span");
    status.className = "apcs-exercise__status";
    controls.appendChild(status);

    wrap.appendChild(controls);

    const output = document.createElement("pre");
    output.className = "apcs-exercise__output";
    output.setAttribute("aria-live", "polite");
    wrap.appendChild(output);

    el.appendChild(wrap);

    runBtn.addEventListener("click", async () => {
      runBtn.disabled = true;
      status.textContent = "Running…";
      output.textContent = "";
      output.dataset.kind = "pending";

      try {
        const result = await runCode(lang.id, editor.value);
        renderResult(output, status, result);
      } catch (err) {
        status.textContent = "Error";
        output.dataset.kind = "error";
        output.textContent = (err && err.message) || String(err);
      } finally {
        runBtn.disabled = false;
      }
    });
  }

  async function runCode(languageId, source) {
    const res = await fetch(config.proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language_id: languageId, source_code: source }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 429) {
        throw new Error(
          `Rate limit hit. Try again in ${data.retry_after_seconds || "a few"} seconds.`,
        );
      }
      throw new Error(data.error || `Proxy error ${res.status}`);
    }
    return data;
  }

  function renderResult(output, status, result) {
    const parts = [];
    const statusDesc = (result.status && result.status.description) || "Done";

    if (result.compile_output) {
      parts.push("--- compile errors ---\n" + result.compile_output);
    }
    if (result.stderr) {
      parts.push("--- stderr ---\n" + result.stderr);
    }
    if (result.stdout) {
      parts.push(result.stdout);
    }
    if (parts.length === 0 && result.message) {
      parts.push(result.message);
    }

    output.textContent = parts.join("\n").trimEnd() || "(no output)";
    output.dataset.kind =
      result.compile_output || result.stderr ? "error" : "ok";

    const time = result.time ? `${result.time}s` : "";
    const mem = result.memory ? `${Math.round(result.memory / 1024)} MB` : "";
    status.textContent = [statusDesc, time, mem].filter(Boolean).join(" · ");
  }

  global.ApcsExercise = { configure, mount, mountAll, LANGUAGES };
})(typeof window !== "undefined" ? window : globalThis);
