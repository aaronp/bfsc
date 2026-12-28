/** The paths Solidity `source` imports. Comments and other strings that look like imports aren't. */
export function imports(source: string): string[] {
  const out: string[] = []
  let open = false
  // a comment, a string, a word, or `;`: whatever starts first
  for (const [t] of source.matchAll(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[\w$]+|;/g)) {
    if (t === 'import') open = true
    else if (t === ';') open = false
    else if (open && /^["']/.test(t)) { out.push(t.slice(1, -1)); open = false }
  }
  return out
}
