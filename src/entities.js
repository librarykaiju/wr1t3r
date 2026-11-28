// HTML character references (&amp;, &#39;, &#x2019;...) back to the
// characters they stand for. Bookstore APIs (Apple Books above all) send
// titles and names with them, and a log should say "A Winter's Promise".
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };
export const decodeEntities = (s) => String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
	if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; }
	return ENTITIES[e.toLowerCase()] ?? m;
});
export const hasEntities = (s) => typeof s === "string" && decodeEntities(s) !== s;
