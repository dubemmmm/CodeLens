"use client";

import { useState } from "react";
import type { TreeNode } from "@/app/lib/github";

type Props = {
  root: TreeNode;
  selectedPath: string | null;
  onSelect: (path: string) => void;
};

export function FileTree({ root, selectedPath, onSelect }: Props) {
  return (
    <ul className="text-sm font-mono text-neutral-200">
      {(root.children ?? []).map((child) => (
        <TreeItem
          key={child.path}
          node={child}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

function TreeItem({
  node,
  depth,
  selectedPath,
  onSelect,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(depth === 0);
  const padding = { paddingLeft: `${depth * 12 + 8}px` };

  if (node.type === "dir") {
    return (
      <li>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-1 py-0.5 text-left hover:bg-neutral-800"
          style={padding}
        >
          <span className="w-3 text-neutral-500">{open ? "▾" : "▸"}</span>
          <span className="truncate">{node.name}</span>
        </button>
        {open && node.children && node.children.length > 0 && (
          <ul>
            {node.children.map((child) => (
              <TreeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}
      </li>
    );
  }

  const selected = selectedPath === node.path;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(node.path)}
        className={`flex w-full items-center gap-1 py-0.5 text-left hover:bg-neutral-800 ${
          selected ? "bg-neutral-800 text-white" : ""
        }`}
        style={padding}
      >
        <span className="w-3" />
        <span className="truncate">{node.name}</span>
      </button>
    </li>
  );
}
