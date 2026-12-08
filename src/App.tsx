import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { Header } from "./components/Header";
import { ConfigPanel } from "./components/ConfigPanel";
import { PreviewPanel } from "./components/PreviewPanel";
import { GenerationPanel } from "./components/GenerationPanel";
import { useScaffoldStore } from "./store/useScaffoldStore";

export default function App() {
  const loadTemplates = useScaffoldStore((s) => s.loadTemplates);
  const appendLog = useScaffoldStore((s) => s.appendLog);

  useEffect(() => {
    void loadTemplates();

    let unlisten: (() => void) | undefined;
    let disposed = false;

    listen<string>("cli-log", (event) => {
      if (!disposed) {
        appendLog(event.payload);
      }
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((err) => {
        console.error("Failed to register cli-log listener:", err);
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [loadTemplates, appendLog]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0a0b0e] text-zinc-100">
      <Header />
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] overflow-hidden md:grid-cols-[380px_1fr] md:grid-rows-[minmax(0,1fr)] lg:grid-cols-[430px_1fr]">
        <ConfigPanel />
        <PreviewPanel />
      </div>
      <GenerationPanel />
    </div>
  );
}
