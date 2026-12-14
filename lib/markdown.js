// Small markdown helper for club posts.
// Supports the handful of bits people actually type on a wall.
//
// Security note: the rendered string is injected into the page with
// dangerouslySetInnerHTML, so the post body is UNTRUSTED input. We HTML-escape
// the whole body first, which neutralizes any raw HTML (e.g. <img onerror=...>,
// <script>) a member might type, and only afterward introduce our own, known-safe
// tags for the small markdown vocabulary we support. Link targets are additionally
// restricted to safe schemes so [label](javascript:...) can't smuggle script in.

function escapeHtml(src) {
  return String(src ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Allow only link targets that can't execute script: http(s), mailto, and
// site-relative paths. Anything else (javascript:, data:, vbscript:, …) is
// dropped to a harmless anchor. Note the href is matched on the already-escaped
// text, so angle brackets and quotes are no longer present here.
function safeUrl(url) {
  const raw = String(url).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^mailto:/i.test(raw)) return raw;
  if (/^\//.test(raw)) return raw; // site-relative, e.g. /mod
  return "#";
}

function renderMarkdown(src) {
  // Escape first: everything after this point is either escaped user text or
  // tags we generate ourselves.
  const text = escapeHtml(src);

  return text
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      (_match, label, url) => `<a href="${safeUrl(url)}">${label}</a>`
    )
    .replace(/^[-*] (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/s, "<ul>$1</ul>")
    .replace(/\n/g, "<br>");
}

module.exports = { renderMarkdown };
