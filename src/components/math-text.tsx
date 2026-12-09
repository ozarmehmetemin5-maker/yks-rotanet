import katex from "katex";
import "katex/dist/katex.min.css";

// Renders plain text with $inline$ and $$block$$ formulas. Text parts stay text nodes; only KaTeX output is HTML.
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return (
    <div className={`whitespace-pre-wrap break-words ${className ?? ""}`}>
      {parts.map((part, i) => {
        const block = part.startsWith("$$") && part.endsWith("$$") && part.length > 4;
        const inline = !block && part.startsWith("$") && part.endsWith("$") && part.length > 2;
        if (!block && !inline) return <span key={i}>{part}</span>;
        const tex = block ? part.slice(2, -2) : part.slice(1, -1);
        const html = katex.renderToString(tex, { throwOnError: false, displayMode: block });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}
