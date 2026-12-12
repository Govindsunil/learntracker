/**
 * Lightweight markdown renderer for chat messages.
 * Supports: bold, italic, inline code, code blocks, bullet lists,
 * numbered lists, headings, and paragraphs. No external dependency.
 */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderInline(text: string): string {
  let s = escapeHtml(text);
  // Inline code
  s = s.replace(/`([^`]+)`/g, '<code style="background:var(--bg-tertiary);padding:1px 5px;border-radius:4px;font-size:0.85em;font-family:monospace;">$1</code>');
  // Bold
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
  return s;
}

export function renderMarkdown(md: string): string {
  const lines = md.split("\n");
  const html: string[] = [];
  let inCodeBlock = false;
  let codeContent: string[] = [];
  let inBulletList = false;
  let inNumList = false;
  let paragraph: string[] = [];

  function flushParagraph() {
    if (paragraph.length > 0) {
      html.push(`<p style="margin:0 0 8px;">${renderInline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  }

  function closeLists() {
    if (inBulletList) { html.push("</ul>"); inBulletList = false; }
    if (inNumList) { html.push("</ol>"); inNumList = false; }
  }

  for (const line of lines) {
    // Code block fence
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        html.push(
          `<pre style="background:var(--bg-tertiary);padding:10px 12px;border-radius:8px;overflow-x:auto;margin:0 0 8px;font-size:0.85em;"><code>${escapeHtml(codeContent.join("\n"))}</code></pre>`
        );
        codeContent = [];
        inCodeBlock = false;
      } else {
        flushParagraph();
        closeLists();
        inCodeBlock = true;
      }
      continue;
    }
    if (inCodeBlock) {
      codeContent.push(line);
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      closeLists();
      const level = headingMatch[1].length;
      const sizes = ["16px", "15px", "14px"];
      html.push(
        `<h${level} style="margin:10px 0 6px;font-size:${sizes[level - 1]};font-weight:700;color:var(--text-primary);">${renderInline(headingMatch[2])}</h${level}>`
      );
      continue;
    }

    // Bullet list item
    if (line.match(/^\s*[-*]\s+/)) {
      flushParagraph();
      if (!inBulletList) {
        closeLists();
        html.push('<ul style="margin:0 0 8px;padding-left:20px;list-style:disc;">');
        inBulletList = true;
      }
      html.push(`<li style="margin:2px 0;">${renderInline(line.replace(/^\s*[-*]\s+/, ""))}</li>`);
      continue;
    }

    // Numbered list item
    if (line.match(/^\s*\d+\.\s+/)) {
      flushParagraph();
      if (!inNumList) {
        closeLists();
        html.push('<ol style="margin:0 0 8px;padding-left:20px;list-style:decimal;">');
        inNumList = true;
      }
      html.push(`<li style="margin:2px 0;">${renderInline(line.replace(/^\s*\d+\.\s+/, ""))}</li>`);
      continue;
    }

    // Close lists when switching to non-list content
    if (line.trim() === "") {
      flushParagraph();
      closeLists();
      continue;
    }

    // Regular text
    closeLists();
    paragraph.push(line);
  }

  flushParagraph();
  closeLists();

  if (inCodeBlock && codeContent.length > 0) {
    html.push(
      `<pre style="background:var(--bg-tertiary);padding:10px 12px;border-radius:8px;overflow-x:auto;margin:0 0 8px;font-size:0.85em;"><code>${escapeHtml(codeContent.join("\n"))}</code></pre>`
    );
  }

  return html.join("");
}
