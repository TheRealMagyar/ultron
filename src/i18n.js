// Languages. The key is always the Hungarian text, i18n.add() adds the translation.
const i18n = (() => {
  const KEY = 'home-server-language';
  const LOCALES = { hu: 'hu-HU', en: 'en-GB' };
  const ATTRIBUTES = ['title', 'aria-label', 'placeholder'];
  const english = new Map();
  let patterns = [];
  // Until someone chooses, the language of the system decides.
  let language = localStorage.getItem(KEY) || (navigator.language.startsWith('hu') ? 'hu' : 'en');
  if (language !== 'hu') language = 'en';

  // The texts of index.html: [text node, Hungarian text] or [element, attribute, Hungarian text].
  const staticTexts = [];
  const staticAttributes = [];
  // The texts set by the code: element -> Map(property -> function that gives the text).
  const bound = new Map();

  function fill(text, vars) {
    return text.replace(/\{(\w+)\}/g, (match, name) => (vars && name in vars ? vars[name] : match));
  }

  function t(text, vars) {
    return fill((language === 'en' && english.get(text)) || text, vars);
  }

  function toPattern(text) {
    const source = text.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*)');
    return { text, names: [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]), regex: new RegExp(`^${source}$`) };
  }

  // Translates a Hungarian text that is already filled in. Unknown text stays unchanged.
  function message(text) {
    if (language === 'hu' || !text) return text;
    if (english.has(text)) return english.get(text);
    for (const { text: key, names, regex } of patterns) {
      const match = regex.exec(text);
      if (match) return t(key, Object.fromEntries(names.map((name, index) => [name, match[index + 1]])));
    }
    return text;
  }

  function write(element, property, value) {
    if (property.includes('-')) element.setAttribute(property, value);
    else element[property] = value;
  }

  function bind(element, property, produce) {
    if (!bound.has(element)) bound.set(element, new Map());
    bound.get(element).set(property, produce);
    write(element, property, produce());
  }

  function setText(element, text, vars, property = 'textContent') {
    bind(element, property, () => t(text, vars));
  }

  function setMessage(element, text, property = 'textContent') {
    bind(element, property, () => message(text));
  }

  function apply() {
    document.documentElement.lang = language;
    for (const entry of staticTexts) {
      // What the code has rewritten since then is left alone.
      if (entry.node.isConnected && entry.node.data === entry.shown) {
        entry.shown = entry.before + t(entry.text) + entry.after;
        entry.node.data = entry.shown;
      }
    }
    for (const entry of staticAttributes) {
      if (entry.element.getAttribute(entry.name) === entry.shown) {
        entry.shown = t(entry.text);
        entry.element.setAttribute(entry.name, entry.shown);
      }
    }
    for (const [element, properties] of bound) {
      if (!element.isConnected) {
        bound.delete(element);
        continue;
      }
      for (const [property, produce] of properties) write(element, property, produce());
    }
  }

  function scan() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const [, before, content, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.data);
      if (content && !node.parentElement.closest('script, textarea, pre, code, [translate="no"]')) {
        staticTexts.push({ node, before, after, shown: node.data, text: content.replace(/\s+/g, ' ') });
      }
    }
    for (const name of ATTRIBUTES) {
      document.querySelectorAll(`[${name}]`).forEach((element) => {
        const text = element.getAttribute(name);
        staticAttributes.push({ element, name, text, shown: text });
      });
    }
  }

  function add(translations) {
    for (const [hungarian, translation] of Object.entries(translations)) {
      english.set(hungarian, translation);
      if (/\{\w+\}/.test(hungarian)) patterns.push(toPattern(hungarian));
    }
    // Patterns with more fixed text are more precise, so they come first.
    const weight = ({ text }) => text.replace(/\{\w+\}/g, '').length;
    patterns = patterns.sort((a, b) => weight(b) - weight(a));
    apply();
  }

  function setLanguage(next) {
    language = next === 'en' ? 'en' : 'hu';
    localStorage.setItem(KEY, language);
    window.api.app.setLanguage(language);
    apply();
    window.dispatchEvent(new Event('languagechange-app'));
  }

  scan();
  window.api.app.setLanguage(language);

  return {
    get language() { return language; },
    get locale() { return LOCALES[language]; },
    add, t, message, setText, setMessage, setLanguage,
  };
})();
