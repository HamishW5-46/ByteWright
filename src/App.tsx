import { useState } from "react";
import ArchiveInspector from "./components/ArchiveInspector";
import Converter from "./components/Converter";
import Transformations from "./components/Transformations";
import FileInspector from "./components/FileInspector";
import "./App.css";
import "./Toolbox.css";

const workspaces = [
  { id: "converter", name: "Converter" },
  { id: "transformations", name: "Transformations" },
  { id: "inspector", name: "File Inspector" },
  { id: "archives", name: "Archive Inspector" },
] as const;

type Workspace = (typeof workspaces)[number]["id"];

export default function App() {
  const [active, setActive] = useState<Workspace>("converter");

  return (
    <>
      <nav className="workspace-nav" aria-label="Toolbox workspaces">
        <div className="workspace-nav-inner">
          {workspaces.map((workspace) => (
            <button
              key={workspace.id}
              className="workspace-link"
              aria-pressed={active === workspace.id}
              onClick={() => setActive(workspace.id)}
            >
              {workspace.name}
            </button>
          ))}
        </div>
      </nav>
      <div hidden={active !== "converter"}>
        <Converter />
      </div>
      <div hidden={active !== "transformations"}>
        <Transformations />
      </div>
      <div hidden={active !== "inspector"}>
        <FileInspector />
      </div>
      <div hidden={active !== "archives"}>
        <ArchiveInspector />
      </div>
    </>
  );
}
