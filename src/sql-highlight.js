// Colors the keywords behind the text field, the text field handles the typing.
const sqlHighlight = (() => {
  const input = document.getElementById('pg-sql');
  const output = document.getElementById('pg-sql-colors');
  const TOKENS = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'?)|\b(select|from|where|and|or|not|in|is|null|like|ilike|between|as|on|join|left|right|inner|outer|full|cross|group|order|by|having|limit|offset|union|all|distinct|insert|into|values|update|set|delete|create|alter|drop|truncate|table|view|index|primary|key|references|default|if|exists|case|when|then|else|end|asc|desc|with|returning|begin|commit|rollback|explain|analyze|true|false)\b/gi;

  function span(className, text) {
    const node = document.createElement('span');
    node.className = className;
    node.textContent = text;
    return node;
  }

  function sync() {
    output.scrollTop = input.scrollTop;
    output.scrollLeft = input.scrollLeft;
  }

  function update() {
    const text = input.value;
    const parts = [];
    let position = 0;
    for (const match of text.matchAll(TOKENS)) {
      parts.push(text.slice(position, match.index));
      parts.push(span(match[1] ? 'sql-comment' : match[2] ? 'sql-string' : 'sql-keyword', match[0]));
      position = match.index + match[0].length;
    }
    // The closing line break keeps the two layers at the same height.
    parts.push(`${text.slice(position)}\n`);
    output.replaceChildren(...parts);
    sync();
  }

  input.addEventListener('input', update);
  input.addEventListener('scroll', sync);
  update();
  return { update };
})();
