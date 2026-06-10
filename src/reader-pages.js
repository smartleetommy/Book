export function pageCharacterLimit({ viewportWidth, viewportHeight, readerFont }) {
  const width = Math.min(viewportWidth, 940);
  const height = Math.min(viewportHeight, 850);
  const mobile = viewportWidth <= 720;
  const contentWidth = Math.max(240, width - (mobile ? 40 : 156));
  const contentHeight = Math.max(360, height - (mobile ? 164 : 236));
  const charactersPerLine = Math.max(10, Math.floor(contentWidth / (readerFont * 1.05)));
  const visibleLines = Math.max(8, Math.floor(contentHeight / (readerFont * 2.08)));
  return Math.max(180, Math.floor(charactersPerLine * visibleLines * 0.88));
}

function splitLongParagraph(paragraph, limit) {
  const parts = [];
  let remaining = paragraph;
  while (remaining.length > limit) {
    const window = remaining.slice(0, limit + 1);
    const breakAt = Math.max(
      window.lastIndexOf("。"),
      window.lastIndexOf("！"),
      window.lastIndexOf("？"),
      window.lastIndexOf("；"),
      window.lastIndexOf(" ")
    );
    const size = breakAt >= Math.round(limit * 0.6) ? breakAt + 1 : limit;
    parts.push(remaining.slice(0, size).trim());
    remaining = remaining.slice(size).trim();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

export function paginateText(content, limit) {
  const paragraphs = String(content || "")
    .split(/\n{2,}/)
    .map(paragraph => paragraph.trim())
    .filter(Boolean)
    .flatMap(paragraph => splitLongParagraph(paragraph, limit));
  const pages = [];
  let page = [];
  let length = 0;

  for (const paragraph of paragraphs) {
    const separatorLength = page.length ? 2 : 0;
    if (page.length && length + separatorLength + paragraph.length > limit) {
      pages.push(page);
      page = [];
      length = 0;
    }
    const nextSeparatorLength = page.length ? 2 : 0;
    page.push(paragraph);
    length += nextSeparatorLength + paragraph.length;
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [["这本书没有可显示的正文。"]];
}

export function pageIndexForPosition(position, pageCount) {
  const safePosition = Math.max(0, Math.min(100, Number(position) || 0));
  return Math.min(pageCount - 1, Math.round((safePosition / 100) * pageCount));
}

export function pagePosition(pageIndex, pageCount) {
  return (pageIndex / pageCount) * 100;
}

export function parsePageRange(input, currentPage, pageCount) {
  const suggestedEnd = Math.min(pageCount, currentPage + 2);
  const match = String(input || "").match(/(\d+)\s*[-~—]\s*(\d+)/);
  const from = match ? Math.max(1, Math.min(pageCount, Number(match[1]))) : currentPage;
  const to = match ? Math.max(from, Math.min(pageCount, Number(match[2]))) : suggestedEnd;
  return { from, to };
}
