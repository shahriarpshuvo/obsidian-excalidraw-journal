import { NotebookApp } from "./runtime/notebooks";

const MINIMUM_PLUGIN_VERSION = "2.29.0";
const RUNNING_FLAG = "__excalidrawNotebooks";

declare global {
  interface Window {
    [RUNNING_FLAG]?: NotebookApp;
  }
}

async function main(): Promise<void> {
  const ob = ea.obsidian;
  if (!ea.verifyMinimumPluginVersion(MINIMUM_PLUGIN_VERSION)) {
    new ob.Notice(
      `Excalidraw Notebooks needs the Excalidraw plugin ${MINIMUM_PLUGIN_VERSION} or newer.`,
    );
    return;
  }
  const running = window[RUNNING_FLAG];
  if (running) {
    if (utils.executionSource !== "plugin-startup") {
      running.openSettings();
    }
    return;
  }
  const notebooks = new NotebookApp(ea, utils);
  await notebooks.start();
  window[RUNNING_FLAG] = notebooks;
  ea.registerCleanup(() => {
    if (window[RUNNING_FLAG] === notebooks) {
      delete window[RUNNING_FLAG];
    }
    notebooks.dispose();
  });
  if (utils.executionSource !== "plugin-startup") {
    new ob.Notice(
      "Excalidraw Notebooks is running for this session. Set it as the startup script in the Excalidraw settings, under Excalidraw Automate, to keep it running.",
      8000,
    );
  }
}

void main();
