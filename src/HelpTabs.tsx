import React, { useState } from "react";

export type HelpSection = { title: string; content: React.ReactNode };

// Help split into topics: a row of buttons, and only the clicked topic's text
// is shown (click it again to close)
export const HelpTabs = ({ sections }: { sections: HelpSection[] }) => {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div style={{ margin: "4px 0 12px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
        {sections.map(({ title }, i) => (
          <button
            key={title}
            type="button"
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            style={{
              padding: "3px 10px",
              border: "1px solid",
              borderColor: open === i ? "#e65100" : "#bbb",
              borderRadius: "14px",
              background: open === i ? "#fff3e0" : "#fafafa",
              fontWeight: open === i ? "bold" : "normal",
              cursor: "pointer",
            }}
          >
            {title} {open === i ? "▲" : "▼"}
          </button>
        ))}
      </div>
      {open !== null && (
        <div
          style={{
            marginTop: "6px",
            padding: "4px 12px",
            border: "1px solid #e0e0e0",
            borderRadius: "6px",
            background: "#fcfcfc",
          }}
        >
          {sections[open].content}
        </div>
      )}
    </div>
  );
};
