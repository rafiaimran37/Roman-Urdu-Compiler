const $ = (id) => document.getElementById(id);

const starterFiles = {
  "main.rc": [
    "// RomanC example",
    "adad a = 10;",
    "adad b = 20;",
    "adad result = a + b;",
    "",
    "agar (result >= 30) {",
    '  likho("Pass");',
    "} warna {",
    '  likho("Fail");',
    "}",
    "",
    "likho(result);",
    "",
  ].join("\n"),
  "functions.rc": "// Add reusable RomanC functions here.\n",
  "grammar.cfg": "Program → Statement*\nStatement → Declaration | Assignment | Conditional | Loop | Output\nDeclaration → adad identifier = expression; | ashariya identifier = expression;\n",
};

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    $("status-analysis").textContent = "Browser storage unavailable";
  }
}

const files = new Map(readStorage("romanc-files", Object.entries(starterFiles)));
let activeFile = files.has("main.rc") ? "main.rc" : files.keys().next().value;
const source = $("source");
const phases = [
  ["Lexical Analysis", "tokens"],
  ["Syntax Analysis", "ast"],
  ["Semantic Analysis", "symbols"],
  ["Intermediate Code", "intermediate"],
  ["Code Optimization", "optimized"],
  ["Target Code Generation", "assembly"],
];
const tabs = [
  ["output", "Output"], ["terminal", "Terminal"], ["problems", "Problems"],
  ["tokens", "Tokens"], ["symbols", "Symbol Table"], ["ast", "AST"],
  ["intermediate", "Intermediate Code"], ["optimized", "Optimized Code"],
  ["assembly", "Assembly"],
];
const emptyPanels = {
  output: "RomanC workspace ready.\nSelect Analyze to preview tokens from the active source file.",
  terminal: "Run a compiled program to view its output.",
  problems: "Run Analyze to check for unrecognized characters.",
  tokens: "Run Analyze to inspect the token stream.",
  ast: "Run Analyze to inspect the Abstract Syntax Tree (AST).",
  symbols: "Run Analyze to inspect the Symbol Table.",
  intermediate: "Compile to generate three-address code.",
  optimized: "Compile to inspect optimized code.",
  assembly: "Compile to generate target pseudo-assembly.",
};
let panels = { ...emptyPanels };
let activeTab = "output";
let activeIcgView = "tac";
let icgRepresentations = { postfix: null, tac: null, ast: null, dag: null };
let optimizationFlow = null;
let extraRepresentations = null;
let verifiedAst = null;
let lastAst = null;
let lastParseInfo = null;
let lastParserArtifacts = null;
let lastSymbols = [];
let editorFontSize = 13;
let constantFolding = readStorage("romanc-constant-folding", true);
let debugState = { steps: [], index: 0, env: {}, output: [] };
let extendedInputReady = false;
const cppKeywords = {
  adad: "int",
  ashariya: "float",
  harf: "char",
  khali: "void",
  agar: "if",
  warna: "else",
  jabtak: "while",
  har: "for",
  wapas: "return",
  chuno: "switch",
  halat: "case",
  aam: "default",
  roko: "break",
  aglay: "continue",
  sach: "true",
  jhoot: "false",
  mantiqi: "bool",
  dugna: "double",
  chhota: "short",
  lamba: "long",
  nishandar: "signed",
  benishan: "unsigned",
  mustaqil: "const",
  karo: "do",
  dhancha: "struct",
  ginti: "enum",
  nayanaam: "typedef",
  hajm: "sizeof",
  sakin: "static",
  bahari: "extern",
  mushtarka: "union",
  jao: "goto",
};
const keywords = new Set(Object.keys(cppKeywords));
const builtins = new Set(["likho", "parho"]);
const basePattern = /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>"(?:\\[^\r\n]|[^"\\\r\n])*")|(?<number>\d+(?:\.\d+)?)|(?<identifier>[A-Za-z_]\w*)|(?<operator>\+\+|==|!=|<=|>=|&&|\|\||[=+\-*/%<>!])|(?<delimiter>[()[\]{},;])|(?<space>\s+)|(?<invalid>[\s\S])/g;
const pattern = new RegExp(String.raw`(?<character>'(?:\\.|[^'\\\r\n])')|` + basePattern.source, "g");

function scan(text) {
  return Array.from(text.matchAll(pattern), (match) => {
    const kind = Object.keys(match.groups).find((key) => match.groups[key] !== undefined);
    return {
      value: match[0],
      offset: match.index,
      kind: kind === "character" ? "string" : kind === "invalid" && [".", ":"].includes(match[0]) ? "delimiter" : kind === "identifier" && (keywords.has(match[0]) || builtins.has(match[0])) ? "keyword" : kind,
    };
  });
}

function cursorPosition(offset = source.selectionStart) {
  const preceding = source.value.slice(0, offset);
  const line = preceding.split("\n").length;
  const column = offset - preceding.lastIndexOf("\n");
  return { line, column };
}

function syncScroll() {
  $("lines").scrollTop = source.scrollTop;
  $("highlight").scrollTop = source.scrollTop;
  $("highlight").scrollLeft = source.scrollLeft;
}

let autoCpp = readStorage("romanc-auto-cpp", true);

function editorText() {
  return autoCpp && activeFile.endsWith(".rc") ? annotateExample(source.value, "live") : source.value;
}

function renderSource() {
  const layer = document.createDocumentFragment();
  const tokens = activeFile.endsWith(".rc") ? scan(editorText()) : [{ value: source.value }];
  for (const { kind, value } of tokens) {
    if (["keyword", "number", "string", "comment", "invalid"].includes(kind)) {
      const span = document.createElement("span");
      span.className = kind;
      span.textContent = value;
      layer.append(span);
    } else {
      layer.append(value);
    }
  }
  layer.append("\n");
  $("highlight").replaceChildren(layer);
  $("lines").textContent = source.value.split("\n").map((_, index) => index + 1).join("\n") + "\n";
  updateCursor();
  syncScroll();
}

function updateCursor() {
  const { line, column } = cursorPosition();
  $("cursor").textContent = "Ln " + line + ", Col " + column;
}

function openFile(name) {
  activeFile = name;
  const saved = files.get(name);
  source.value = name.endsWith(".rc") ? annotateExample(saved, "strip") : saved;
  $("cpp-comments").hidden = !name.endsWith(".rc");
  source.setSelectionRange(0, 0);
  source.scrollTop = source.scrollLeft = 0;
  for (const id of ["editor-file", "status-file"]) $(id).textContent = name;
  $("breadcrumb").textContent = "Project  ›  " + name;
  $("analyze").disabled = !name.endsWith(".rc");
  const buttons = Array.from(files.keys(), (filename) => {
    const button = document.createElement("button");
    const icon = document.createElement("span");
    const label = document.createElement("span");
    icon.className = "file-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "◇";
    label.textContent = filename;
    button.className = "file";
    if (filename === name) button.setAttribute("aria-current", "true");
    button.append(icon, label);
    button.addEventListener("click", () => {
      openFile(filename);
      source.focus();
    });
    return button;
  });
  $("file-list").replaceChildren(...buttons);
  renderSource();
  resetAnalysis();
}

function saveFiles() {
  store("romanc-files", Array.from(files));
}

function addFile(filename, contents) {
  let name = filename;
  const extension = filename.lastIndexOf(".");
  const stem = extension > 0 ? filename.slice(0, extension) : filename;
  const suffix = extension > 0 ? filename.slice(extension) : "";
  for (let copy = 2; files.has(name); copy += 1) {
    name = stem + "-" + copy + suffix;
  }
  files.set(name, contents);
  openFile(name);
  saveFiles();
  source.focus();
}

function switchTab(id) {
  activeTab = id;
  for (const button of $("console-tabs").children) {
    if (!button.id.startsWith("tab-")) continue;
    const selected = button.id === "tab-" + id;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  $("console-content").setAttribute("aria-labelledby", "tab-" + id);
  const showVisualAst = id === "ast" && lastAst !== null;
  const showIcg = id === "intermediate";
  $("icg-panel").hidden = !showIcg;
  $("console-output").hidden = showVisualAst;
  if (showIcg) $("console-output").hidden = true;
  $("ast-visual").hidden = !showVisualAst;
  if (showIcg) renderIcgView();
  else if (!showVisualAst) $("console-output").textContent = panels[id] ?? "This phase requires the compiler backend.";
  $("console-content").scrollTop = 0;
  $("console-content").scrollLeft = 0;
}

function setAnalysis(status, state, summary = status) {
  for (const id of ["pipeline-status", "lexical-status"]) {
    $(id).textContent = status;
    $(id).dataset.state = state;
  }
  $("status-analysis").textContent = summary;
}

function setSyntaxAnalysis(status, state) {
  $("syntax-status").textContent = status;
  $("syntax-status").dataset.state = state;
}

function setSemanticAnalysis(status, state) {
  $("semantic-status").textContent = status;
  $("semantic-status").dataset.state = state;
}

function analyzeSemantics(ast) {
  if (ast.extended) return compileExtended(ast).symbols;
  const entries = [];
  const fail = (node, message) => {
    const error = new Error(message);
    error.offset = node.offset ?? 0;
    throw error;
  };
  const resolve = (scope, name) => {
    for (let current = scope; current; current = current.parent) {
      if (current.symbols.has(name)) return current.symbols.get(name);
    }
    return null;
  };
  const checkExpression = (node, scope) => {
    if (node.type === "Identifier" && !resolve(scope, node.name)) {
      fail(node, 'Variable "' + node.name + '" is used before declaration.');
    }
    node.children.forEach((child) => checkExpression(child, scope));
  };
  const checkStatements = (statements, scope) => {
    for (const statement of statements) {
      if (statement.type === "VariableDeclaration") {
        const [identifier, initializer] = statement.children;
        const type = statement.dataType;
        if (scope.symbols.has(identifier.name)) {
          fail(identifier, 'Variable "' + identifier.name + '" is redeclared in the same scope.');
        }
        if (initializer.type === "Literal" && initializer.value.startsWith('"')) {
          fail(initializer, 'Variable "' + identifier.name + '" of type ' + type + ' cannot be initialized with a string literal.');
        }
        checkExpression(initializer, scope);
        const entry = { name: identifier.name, type, scope: scope.name, status: "Initialized" };
        scope.symbols.set(identifier.name, entry);
        entries.push(entry);
      } else if (statement.type === "Assignment") {
        const [identifier, expression] = statement.children;
        const entry = resolve(scope, identifier.name);
        if (!entry) {
          fail(identifier, 'Variable "' + identifier.name + '" is assigned before declaration.');
        }
        if (expression.type === "Literal" && expression.value.startsWith('"')) {
          fail(expression, 'Variable "' + identifier.name + '" of type ' + entry.type + ' cannot be assigned a string literal.');
        }
        checkExpression(expression, scope);
      } else if (statement.type === "OutputStatement") {
        checkExpression(statement.children[0], scope);
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const loop = { parent: scope, name: "loop", symbols: new Map() };
        if (init) checkStatements([init], loop);
        checkExpression(condition, loop);
        if (update) checkStatements([update], loop);
        checkStatements(body.children, { parent: loop, name: "block", symbols: new Map() });
      } else if (statement.type === "IfStatement") {
        const [condition, ...blocks] = statement.children;
        checkExpression(condition, scope);
        for (const block of blocks) {
          checkStatements(block.children, { parent: scope, name: "block", symbols: new Map() });
        }
      }
    }
  };

  checkStatements(ast.children, { parent: null, name: "global", symbols: new Map() });
  return entries;
}

function formatSymbolTable(entries) {
  const columns = ["Name", "Type", "Scope", "Status"];
  const rows = entries.map(({ name, type, scope, status }) => [name, type, scope, status]);
  const widths = columns.map((column, index) => Math.max(column.length, ...rows.map((row) => row[index].length)));
  const formatRow = (row) => row.map((value, index) => value.padEnd(widths[index])).join("  ").trimEnd();
  return [formatRow(columns), widths.map((width) => "-".repeat(width)).join("  "), ...rows.map(formatRow)].join("\n");
}

function resetAnalysis() {
  panels = { ...emptyPanels };
  icgRepresentations = { postfix: null, tac: null, ast: null, dag: null };
  verifiedAst = null;
  lastAst = null;
  lastParseInfo = null;
  lastSymbols = [];
  debugState = { steps: [], index: 0, env: {}, output: [] };
  setAnalysis("Pending", "pending", "Ready");
  setSyntaxAnalysis("Pending", "pending");
  setSemanticAnalysis("Pending", "pending");
  $("syntax-metrics").textContent = "";
  $("status-parser").textContent = "Parser: " + $("parser").value;
  for (const id of ["icg-status", "opt-status", "target-status"]) {
    $(id).textContent = "Pending";
    $(id).dataset.state = "pending";
  }
  $("compile").disabled = true;
  $("run").disabled = true;
  $("step").disabled = true;
  switchTab(activeTab);
}

function parseTokensRecursiveDescent(tokens, trace) {
  let position = 0;
  const callStack = [];
  const record = (action) => trace.push([
    String(trace.length + 1),
    callStack.join(" > ") || "parseProgram()",
    tokens.slice(position).map(({ value }) => value).join(" ") || "$",
    action,
  ]);
  const enter = (name) => { callStack.push(name); record("enter " + name); };
  const leave = () => { const name = callStack.pop(); record("exit " + name); };
  const current = () => tokens[position];
  const fail = (message) => {
    const token = current();
    const error = new SyntaxError(message + (token ? "; found " + JSON.stringify(token.value) : "; found end of input"));
    error.offset = token?.offset ?? source.value.length;
    throw error;
  };
  const take = (value) => {
    if (current()?.value !== value) fail("Expected " + JSON.stringify(value));
    const token = tokens[position++];
    record("match(" + token.value + ")");
    return token;
  };
  const node = (type, properties = {}, children = []) => ({ type, ...properties, children });
  const parsePrimary = () => {
    enter("parseFactor()");
    const token = current();
    if (!token) fail("Expected an expression");
    if (token.kind === "number" || token.kind === "string") {
      position += 1;
      record("match(" + token.value + ")");
      const result = node("Literal", { value: token.value, offset: token.offset });
      leave();
      return result;
    }
    if (token.kind === "identifier") {
      position += 1;
      record("match(identifier " + token.value + ")");
      const result = node("Identifier", { name: token.value, offset: token.offset });
      leave();
      return result;
    }
    if (token.value === "(") {
      position += 1;
      const expression = parseExpression();
      take(")");
      const result = node("ParenthesizedExpression", { offset: token.offset }, [expression]);
      leave();
      return result;
    }
    fail("Expected a number, string, identifier, or parenthesized expression");
  };
  const parseBinary = (next, operators) => {
    let left = next();
    while (operators.includes(current()?.value)) {
      const operator = tokens[position++];
      record("match(" + operator.value + ")");
      const right = next();
      left = node("BinaryExpression", { operator: operator.value, offset: operator.offset }, [left, right]);
    }
    return left;
  };
  const parseMultiplicative = () => { enter("parseTerm()"); const result = parseBinary(parsePrimary, ["*", "/", "%"]); leave(); return result; };
  const parseAdditive = () => { enter("parseExpression()"); const result = parseBinary(parseMultiplicative, ["+", "-"]); leave(); return result; };
  const parseComparison = () => { enter("parseComparison()"); const result = parseBinary(parseAdditive, ["==", "!=", "<", ">", "<=", ">="]); leave(); return result; };
  const parseExpression = () => parseComparison();
  const parseBlock = () => {
    enter("parseBlock()");
    const opening = take("{");
    const statements = [];
    while (current() && current().value !== "}") statements.push(parseStatement());
    take("}");
    const result = node("Block", { offset: opening.offset }, statements);
    leave();
    return result;
  };
  const parseStatement = () => {
    const token = current();
    if (!token) fail("Expected a statement");
    if (token.value === "adad" || token.value === "ashariya") {
      enter("parseDeclaration()");
      position += 1;
      record("match(" + token.value.toUpperCase() + ")");
      if (current()?.kind !== "identifier") fail("Expected an identifier after " + JSON.stringify(token.value));
      const identifier = tokens[position++];
      take("=");
      const expression = parseExpression();
      take(";");
      const result = node("VariableDeclaration", { offset: token.offset, dataType: token.value }, [
        node("Identifier", { name: identifier.value, offset: identifier.offset }), expression,
      ]);
      leave();
      return result;
    }
    if (token.value === "jabtak" || token.value === "har") {
      return parseLoop(token, current, fail, take, parseStatement, parseExpression, parseBlock);
    }
    if (token.value === "agar") {
      enter("parseIfStatement()");
      position += 1;
      record("match(AGAR)");
      take("(");
      const condition = parseExpression();
      take(")");
      const consequent = parseBlock();
      const children = [condition, consequent];
      if (current()?.value === "warna") {
        position += 1;
        children.push(parseBlock());
      }
      const result = node("IfStatement", { offset: token.offset }, children);
      leave();
      return result;
    }
    if (token.value === "likho") {
      enter("parseOutput()");
      position += 1;
      record("match(LIKHO)");
      take("(");
      const expression = parseExpression();
      take(")");
      take(";");
      const result = node("OutputStatement", { offset: token.offset }, [expression]);
      leave();
      return result;
    }
    if (token.kind === "identifier") {
      enter("parseAssignment()");
      position += 1;
      record("match(identifier " + token.value + ")");
      const result = parseUpdate(token, current, take, parseExpression);
      take(";");
      leave();
      return result;
    }
    fail("Expected a declaration, assignment, loop, conditional, or output statement");
  };

  enter("parseProgram()");
  const statements = [];
  while (position < tokens.length) statements.push(parseStatement());
  const program = node("Program", {}, statements);
  leave();
  record("Accept");
  return program;
}

function makeAstNode(type, properties = {}, children = []) {
  return { type, ...properties, children };
}

function loopUpdate(id, expression) {
  return makeAstNode("Assignment", { offset: id.offset }, [
    makeAstNode("Identifier", { name: id.value, offset: id.offset }), expression,
  ]);
}

// Postfix updates are statements, so their old value is never consumed.
function makeUpdate(id, tail) {
  if (tail.value !== "++") return loopUpdate(id, tail);
  return loopUpdate(id, makeAstNode("BinaryExpression", { operator: "+", offset: tail.offset }, [
    makeAstNode("Identifier", { name: id.value, offset: id.offset }),
    makeAstNode("Literal", { value: "1", offset: tail.offset }),
  ]));
}

function parseUpdate(id, peek, take, parseExpression) {
  if (peek()?.value === "++") return makeUpdate(id, take("++"));
  take("=");
  return makeUpdate(id, parseExpression());
}

function parseLoop(token, peek, fail, take, parseStatement, parseExpression, parseBlock) {
  take(token.value);
  take("(");
  const counted = token.value === "har";
  let init, update;
  if (counted) {
    if (peek()?.value !== "adad" && peek()?.value !== "ashariya") fail("Expected a variable declaration in har initializer");
    init = parseStatement();
  }
  const condition = parseExpression();
  if (counted) {
    take(";");
    const id = peek();
    if (id?.kind !== "identifier") fail("Expected an identifier in har update");
    take(id.value);
    update = parseUpdate(id, peek, take, parseExpression);
  }
  take(")");
  const children = [condition, parseBlock()];
  if (counted) children.push(init, update);
  return makeAstNode("Loop", { offset: token.offset }, children);
}

function createRomanGrammar() {
  const rules = [];
  const add = (lhs, rhs, build) => rules.push({ lhs, rhs, build, label: lhs + " -> " + (rhs.length ? rhs.join(" ") : "epsilon") });
  const fold = (left, pairs) => pairs.reduce((result, pair) => makeAstNode("BinaryExpression", { operator: pair.operator, offset: pair.offset }, [result, pair.right]), left);
  add("Program", ["StmtList"], ([statements]) => makeAstNode("Program", {}, statements));
  add("StmtList", ["Statement", "StmtList"], ([statement, rest]) => [statement, ...rest]);
  add("StmtList", [], () => []);
  add("Statement", ["Decl"], ([statement]) => statement);
  add("Statement", ["Assignment"], ([statement]) => statement);
  add("Statement", ["jabtak", "(", "Expr", ")", "Block"], ([token, , condition, , body]) =>
    makeAstNode("Loop", { offset: token.offset }, [condition, body]));
  add("Statement", ["har", "(", "Decl", "Expr", ";", "Update", ")", "Block"], (v) =>
    makeAstNode("Loop", { offset: v[0].offset }, [v[3], v[7], v[2], v[5]]));
  add("Statement", ["IfStmt"], ([statement]) => statement);
  add("Statement", ["Output"], ([statement]) => statement);
  for (const dataType of ["adad", "ashariya"]) {
    add("Decl", [dataType, "$ID", "=", "Expr", ";"], (values) => {
      const declaration = makeAstNode("VariableDeclaration", { offset: values[0].offset, dataType }, [
        makeAstNode("Identifier", { name: values[1].value, offset: values[1].offset }), values[3],
      ]);
      return declaration;
    });
  }
  add("Assignment", ["Update", ";"], ([update]) => update);
  add("Update", ["$ID", "UpdateTail"], ([id, tail]) => makeUpdate(id, tail));
  add("UpdateTail", ["=", "Expr"], ([, expr]) => expr);
  add("UpdateTail", ["++"], ([token]) => token);
  add("IfStmt", ["agar", "(", "Expr", ")", "Block", "ElseOpt"], (values) => makeAstNode("IfStatement", { offset: values[0].offset }, values[5] ? [values[2], values[4], values[5]] : [values[2], values[4]]));
  add("ElseOpt", ["warna", "Block"], ([, block]) => block);
  add("ElseOpt", [], () => null);
  add("Block", ["{", "StmtList", "}"], (values) => makeAstNode("Block", { offset: values[0].offset }, values[1]));
  add("Output", ["likho", "(", "Expr", ")", ";"], (values) => makeAstNode("OutputStatement", { offset: values[0].offset }, [values[2]]));
  add("Expr", ["AddExpr", "CompareTail"], ([left, tail]) => fold(left, tail));
  for (const operator of ["==", "!=", "<", ">", "<=", ">="]) {
    add("CompareTail", [operator, "AddExpr", "CompareTail"], (values) => [{ operator, right: values[1], offset: values[0].offset }, ...values[2]]);
  }
  add("CompareTail", [], () => []);
  add("AddExpr", ["Term", "AddTail"], ([left, tail]) => fold(left, tail));
  for (const operator of ["+", "-"]) {
    add("AddTail", [operator, "Term", "AddTail"], (values) => [{ operator, right: values[1], offset: values[0].offset }, ...values[2]]);
  }
  add("AddTail", [], () => []);
  add("Term", ["Factor", "MulTail"], ([left, tail]) => fold(left, tail));
  for (const operator of ["*", "/", "%"]) {
    add("MulTail", [operator, "Factor", "MulTail"], (values) => [{ operator, right: values[1], offset: values[0].offset }, ...values[2]]);
  }
  add("MulTail", [], () => []);
  add("Factor", ["$NUM"], ([token]) => makeAstNode("Literal", { value: token.value, offset: token.offset }));
  add("Factor", ["$STR"], ([token]) => makeAstNode("Literal", { value: token.value, offset: token.offset }));
  add("Factor", ["$ID"], ([token]) => makeAstNode("Identifier", { name: token.value, offset: token.offset }));
  add("Factor", ["(", "Expr", ")"], (values) => makeAstNode("ParenthesizedExpression", { offset: values[0].offset }, [values[1]]));

  const nonterminals = new Set(rules.map(({ lhs }) => lhs));
  const terminals = new Set(rules.flatMap(({ rhs }) => rhs.filter((symbol) => !nonterminals.has(symbol))));
  terminals.add("$");
  const first = new Map(Array.from(nonterminals, (symbol) => [symbol, new Set()]));
  const follow = new Map(Array.from(nonterminals, (symbol) => [symbol, new Set()]));
  const firstSequence = (sequence) => {
    const result = new Set();
    let nullable = true;
    for (const symbol of sequence) {
      if (terminals.has(symbol)) {
        result.add(symbol);
        nullable = false;
        break;
      }
      const current = first.get(symbol) ?? new Set();
      for (const item of current) if (item !== "epsilon") result.add(item);
      if (!current.has("epsilon")) {
        nullable = false;
        break;
      }
    }
    return { result, nullable };
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (const rule of rules) {
      const values = firstSequence(rule.rhs);
      const target = first.get(rule.lhs);
      for (const value of values.result) if (!target.has(value)) { target.add(value); changed = true; }
      if (values.nullable && !target.has("epsilon")) { target.add("epsilon"); changed = true; }
    }
  }
  follow.get("Program").add("$");
  changed = true;
  while (changed) {
    changed = false;
    for (const rule of rules) {
      for (let index = 0; index < rule.rhs.length; index += 1) {
        const symbol = rule.rhs[index];
        if (!nonterminals.has(symbol)) continue;
        const suffix = firstSequence(rule.rhs.slice(index + 1));
        const target = follow.get(symbol);
        for (const value of suffix.result) if (!target.has(value)) { target.add(value); changed = true; }
        if (suffix.nullable) {
          for (const value of follow.get(rule.lhs)) if (!target.has(value)) { target.add(value); changed = true; }
        }
      }
    }
  }
  return { rules, nonterminals, terminals, first, follow, firstSequence };
}

function parserTokenSymbol(token) {
  if (!token) return "$";
  if (token.kind === "identifier") return "$ID";
  if (token.kind === "number") return "$NUM";
  if (token.kind === "string") return "$STR";
  return token.value;
}

function parserError(tokens, position, message = "Unexpected token") {
  const token = tokens[position];
  const error = new SyntaxError(message + (token ? "; found " + JSON.stringify(token.value) : "; found end of input"));
  error.offset = token?.offset ?? source.value.length;
  throw error;
}

function traceRow(trace, stack, tokens, position, action) {
  trace.push([String(trace.length + 1), stack, tokens.slice(position).map(({ value }) => value).join(" ") || "$", action]);
}

function parseTokensLL1(tokens, grammar, trace) {
  const table = new Map(Array.from(grammar.nonterminals, (symbol) => [symbol, new Map()]));
  for (const rule of grammar.rules) {
    const first = grammar.firstSequence(rule.rhs);
    const lookaheads = new Set(first.result);
    if (first.nullable) for (const item of grammar.follow.get(rule.lhs)) lookaheads.add(item);
    for (const terminal of lookaheads) {
      if (table.get(rule.lhs).has(terminal)) throw new Error("LL(1) conflict at " + rule.lhs + " / " + terminal);
      table.get(rule.lhs).set(terminal, rule);
    }
  }
  const artifacts = { table, rules: grammar.rules };
  lastParserArtifacts = artifacts;
  const stack = [
    { type: "terminal", symbol: "$" },
    { type: "symbol", symbol: "Program", parent: null, index: 0 },
  ];
  let position = 0;
  let root = null;
  while (stack.length) {
    const entry = stack.pop();
    if (entry.type === "reduce") {
      const result = entry.rule.build(entry.frame.values);
      if (entry.parent) entry.parent.values[entry.index] = result;
      else root = result;
      continue;
    }
    const lookahead = parserTokenSymbol(tokens[position]);
    const displayStack = stack.slice().reverse().map(({ symbol, type }) => type === "reduce" ? "reduce" : symbol).concat(entry.symbol).join(" ");
    if (entry.type === "terminal") {
      if (entry.symbol === "$" && position === tokens.length) {
        traceRow(trace, "$", tokens, position, "Accept");
        break;
      }
      if (entry.symbol !== lookahead) parserError(tokens, position, "Expected " + entry.symbol);
      const token = tokens[position++];
      if (entry.parent) entry.parent.values[entry.index] = token;
      traceRow(trace, displayStack, tokens, position - 1, "Match " + token.value);
      continue;
    }
    const rule = table.get(entry.symbol)?.get(lookahead);
    if (!rule) parserError(tokens, position, "No predictive production for " + entry.symbol);
    traceRow(trace, displayStack, tokens, position, "Predict Production: " + rule.label);
    const frame = { values: [] };
    stack.push({ type: "reduce", rule, frame, parent: entry.parent, index: entry.index });
    for (let index = rule.rhs.length - 1; index >= 0; index -= 1) {
      const symbol = rule.rhs[index];
      stack.push({ type: grammar.nonterminals.has(symbol) ? "symbol" : "terminal", symbol, parent: frame, index });
    }
  }
  return { ast: root, trace, artifacts, metrics: { steps: trace.length, states: 0, calls: 0, mode: "predictive table" } };
}

function parseTokensLR(tokens, grammar, parser, trace) {
  const rules = [{ lhs: "S'", rhs: ["Program"], build: ([program]) => program, label: "S' -> Program" }, ...grammar.rules];
  const nonterminals = new Set([...grammar.nonterminals, "S'"]);
  const byLhs = new Map(Array.from(nonterminals, (symbol) => [symbol, []]));
  rules.forEach((rule, id) => { rule.id = id; byLhs.get(rule.lhs).push(rule); });
  const makeKey = (items, includeLookahead) => items.map(({ production, dot, lookahead }) => production + "/" + dot + (includeLookahead ? "/" + lookahead : "")).sort().join("|");
  const nextSymbol = ({ production, dot }) => rules[production].rhs[dot];
  const closeLR0 = (seed) => {
    const items = new Map(seed.map((item) => [makeKey([item], false), item]));
    const queue = [...items.values()];
    for (let index = 0; index < queue.length; index += 1) {
      const symbol = nextSymbol(queue[index]);
      if (!nonterminals.has(symbol)) continue;
      for (const rule of byLhs.get(symbol)) {
        const item = { production: rule.id, dot: 0 };
        const key = makeKey([item], false);
        if (!items.has(key)) { items.set(key, item); queue.push(item); }
      }
    }
    return [...items.values()];
  };
  const closeLR1 = (seed) => {
    const items = new Map(seed.map((item) => [makeKey([item], true), item]));
    const queue = [...items.values()];
    for (let index = 0; index < queue.length; index += 1) {
      const item = queue[index];
      const symbol = nextSymbol(item);
      if (!nonterminals.has(symbol)) continue;
      const suffix = [...rules[item.production].rhs.slice(item.dot + 1), item.lookahead];
      const lookaheads = grammar.firstSequence(suffix).result;
      for (const rule of byLhs.get(symbol)) for (const lookahead of lookaheads) {
        const child = { production: rule.id, dot: 0, lookahead };
        const key = makeKey([child], true);
        if (!items.has(key)) { items.set(key, child); queue.push(child); }
      }
    }
    return [...items.values()];
  };
  const buildCollection = (canonical) => {
    const close = canonical ? closeLR1 : closeLR0;
    const initial = close(canonical ? [{ production: 0, dot: 0, lookahead: "$" }] : [{ production: 0, dot: 0 }]);
    const states = [{ items: initial, transitions: new Map() }];
    const stateByKey = new Map([[makeKey(initial, canonical), 0]]);
    for (let stateIndex = 0; stateIndex < states.length; stateIndex += 1) {
      const state = states[stateIndex];
      const symbols = [...new Set(state.items.map(nextSymbol).filter(Boolean))].sort();
      for (const symbol of symbols) {
        const moved = state.items.filter((item) => nextSymbol(item) === symbol).map((item) => ({ ...item, dot: item.dot + 1 }));
        const targetItems = close(moved);
        const key = makeKey(targetItems, canonical);
        let target = stateByKey.get(key);
        if (target === undefined) {
          target = states.length;
          stateByKey.set(key, target);
          states.push({ items: targetItems, transitions: new Map() });
        }
        state.transitions.set(symbol, target);
      }
    }
    return states;
  };
  const mergeLALR = (canonicalStates) => {
    const coreKey = (items) => [...new Set(items.map(({ production, dot }) => production + "/" + dot))].sort().join("|");
    const merged = [];
    const coreIndexes = new Map();
    const canonicalToMerged = canonicalStates.map((state) => {
      const key = coreKey(state.items);
      if (!coreIndexes.has(key)) {
        coreIndexes.set(key, merged.length);
        merged.push({ items: [], transitions: new Map(), itemKeys: new Set() });
      }
      const index = coreIndexes.get(key);
      for (const item of state.items) {
        const itemKey = makeKey([item], true);
        if (!merged[index].itemKeys.has(itemKey)) { merged[index].itemKeys.add(itemKey); merged[index].items.push(item); }
      }
      return index;
    });
    canonicalStates.forEach((state, index) => {
      const from = canonicalToMerged[index];
      for (const [symbol, target] of state.transitions) merged[from].transitions.set(symbol, canonicalToMerged[target]);
    });
    return merged;
  };

  const mode = parser === "CLR(1)" || parser === "LALR(1)";
  const canonicalStates = buildCollection(mode);
  let states = canonicalStates;
  if (parser === "LALR(1)") states = mergeLALR(states);
  const terminals = new Set([...grammar.terminals, "$", "$ID", "$NUM", "$STR"]);
  const actions = states.map(() => new Map());
  const conflicts = [];
  const addAction = (state, terminal, action) => {
    const previous = actions[state].get(terminal);
    if (!previous) { actions[state].set(terminal, action); return; }
    if (previous.type === action.type && previous.state === action.state && previous.production === action.production) return;
    conflicts.push({ state, terminal });
    if (previous.type === "accept" || action.type === "accept") { actions[state].set(terminal, previous.type === "accept" ? previous : action); return; }
    if (previous.type === "shift" || action.type === "shift") {
      if (parser === "LR(0)" || parser === "Shift-Reduce") actions[state].set(terminal, previous.type === "shift" ? previous : action);
      return;
    }
    if (action.production < previous.production) actions[state].set(terminal, action);
  };
  states.forEach((state, stateIndex) => {
    for (const [symbol, target] of state.transitions) {
      if (terminals.has(symbol)) addAction(stateIndex, symbol, { type: "shift", state: target });
    }
    for (const item of state.items) {
      const rule = rules[item.production];
      if (item.dot !== rule.rhs.length) continue;
      if (item.production === 0) { addAction(stateIndex, "$", { type: "accept" }); continue; }
      const reductions = parser === "LR(0)" ? terminals : parser === "SLR(1)" || parser === "Shift-Reduce" ? grammar.follow.get(rule.lhs) : [item.lookahead];
      for (const terminal of reductions) addAction(stateIndex, terminal, { type: "reduce", production: item.production });
    }
  });

  const artifacts = { states, canonicalStates, actions, rules, conflicts, parser };
  lastParserArtifacts = artifacts;
  const stateStack = [0];
  const valueStack = [];
  let position = 0;
  let reductions = 0;
  for (let safety = 0; safety < tokens.length * 40 + states.length * 10 + 100; safety += 1) {
    const state = stateStack.at(-1);
    const lookahead = parserTokenSymbol(tokens[position]);
    const action = actions[state].get(lookahead);
    const stackLabel = "States " + stateStack.join(" ") + " | Symbols " + valueStack.map((value) => value.type ?? value.value).join(" ");
    if (!action) parserError(tokens, position, "No " + parser + " action in state " + state);
    if (action.type === "shift") {
      const token = tokens[position++];
      valueStack.push(token);
      stateStack.push(action.state);
      traceRow(trace, stackLabel + " -> State " + action.state, tokens, position - 1, "Shift " + token.value);
    } else if (action.type === "reduce") {
      const rule = rules[action.production];
      const values = rule.rhs.length ? valueStack.splice(-rule.rhs.length) : [];
      if (rule.rhs.length) stateStack.splice(-rule.rhs.length);
      const result = rule.build(values);
      const target = states[stateStack.at(-1)].transitions.get(rule.lhs);
      if (target === undefined) parserError(tokens, position, "Missing goto for " + rule.lhs);
      valueStack.push(result);
      stateStack.push(target);
      reductions += 1;
      traceRow(trace, "States " + stateStack.join(" ") + " | Symbols " + valueStack.map((value) => value.type ?? value.value).join(" "), tokens, position, "Reduce by Rule " + rule.label);
    } else {
      traceRow(trace, stackLabel, tokens, position, "Accept");
      return { ast: valueStack.at(-1), trace, artifacts, metrics: { steps: trace.length, states: states.length, calls: reductions, conflicts: conflicts.length, mode: parser === "CLR(1)" ? "canonical LR(1) lookahead" : parser === "LALR(1)" ? "merged LR(1) lookahead" : parser === "SLR(1)" ? "FOLLOW-set lookahead" : parser === "LR(0)" ? "compact LR(0) states" : "shift-reduce states" } };
    }
  }
  parserError(tokens, position, "Parser step limit exceeded");
}

function parseTokensOperatorPrecedence(tokens, trace) {
  let position = 0;
  const take = (value) => {
    if (tokens[position]?.value !== value) parserError(tokens, position, "Expected " + JSON.stringify(value));
    return tokens[position++];
  };
  const precedence = { "==": 1, "!=": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "+": 2, "-": 2, "*": 3, "/": 3, "%": 3 };
  const parseExpression = () => {
    const values = [];
    const operators = [];
    let expectingValue = true;
    const reduce = () => {
      const operator = operators.pop();
      const right = values.pop();
      const left = values.pop();
      if (!left || !right) parserError(tokens, position, "Missing operand for " + operator.value);
      values.push(makeAstNode("BinaryExpression", { operator: operator.value, offset: operator.offset }, [left, right]));
      traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" ") + " | Values " + values.map(({ type }) => type).join(" "), tokens, position, "Reduce handle: E " + operator.value + " E -> E");
    };
    while (position < tokens.length) {
      const token = tokens[position];
      if (expectingValue) {
        if (token.value === "(") {
          operators.push(take("("));
          traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" "), tokens, position, "=· match (");
        } else if (["number", "string", "identifier"].includes(token.kind)) {
          position += 1;
          values.push(token.kind === "identifier"
            ? makeAstNode("Identifier", { name: token.value, offset: token.offset })
            : makeAstNode("Literal", { value: token.value, offset: token.offset }));
          expectingValue = false;
          traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" ") + " | Values " + values.map(({ type }) => type).join(" "), tokens, position - 1, "Shift operand " + token.value);
        } else {
          parserError(tokens, position, "Expected an operand");
        }
        continue;
      }
      if (token.value === ")") {
        const open = operators.findLastIndex(({ value }) => value === "(");
        if (open === -1) break;
        while (operators.at(-1)?.value !== "(") {
          traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" "), tokens, position, "·> reduce before )");
          reduce();
        }
        operators.pop();
        position += 1;
        traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" "), tokens, position - 1, "=· match )");
        continue;
      }
      if (!Object.hasOwn(precedence, token.value)) break;
      while (operators.length && operators.at(-1).value !== "(") {
        const top = operators.at(-1);
        const relation = precedence[top.value] >= precedence[token.value] ? "·>" : "<·";
        traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" "), tokens, position, relation + " " + top.value + " / " + token.value);
        if (relation === "<·") break;
        reduce();
      }
      if (!operators.length || operators.at(-1).value === "(" || precedence[operators.at(-1).value] < precedence[token.value]) {
        operators.push(token);
        position += 1;
        expectingValue = true;
      }
    }
    if (expectingValue) parserError(tokens, position, "Expected an operand");
    while (operators.length) {
      if (operators.at(-1).value === "(") parserError(tokens, position, "Expected )");
      traceRow(trace, "Operators " + operators.map(({ value }) => value).join(" "), tokens, position, "·> reduce remaining handle");
      reduce();
    }
    return values[0];
  };
  const parseBlock = () => {
    const opening = take("{");
    const statements = parseStatements("}");
    take("}");
    return makeAstNode("Block", { offset: opening.offset }, statements);
  };
  const parseStatement = () => {
    const token = tokens[position];
    if (!token) parserError(tokens, position, "Expected a statement");
    traceRow(trace, "Statement stack", tokens, position, "Read " + token.value + " statement");
    if (token.value === "adad" || token.value === "ashariya") {
      position += 1;
      const identifier = tokens[position++];
      if (identifier?.kind !== "identifier") parserError(tokens, position - 1, "Expected an identifier");
      take("=");
      const expression = parseExpression();
      take(";");
      return makeAstNode("VariableDeclaration", { offset: token.offset, dataType: token.value }, [makeAstNode("Identifier", { name: identifier.value, offset: identifier.offset }), expression]);
    }
    if (token.value === "jabtak" || token.value === "har") {
      return parseLoop(token, () => tokens[position], message => parserError(tokens, position, message), take, parseStatement, parseExpression, parseBlock);
    }
    if (token.value === "agar") {
      position += 1;
      take("(");
      const condition = parseExpression();
      take(")");
      const children = [condition, parseBlock()];
      if (tokens[position]?.value === "warna") { position += 1; children.push(parseBlock()); }
      return makeAstNode("IfStatement", { offset: token.offset }, children);
    }
    if (token.value === "likho") {
      position += 1;
      take("(");
      const expression = parseExpression();
      take(")");
      take(";");
      return makeAstNode("OutputStatement", { offset: token.offset }, [expression]);
    }
    if (token.kind === "identifier") {
      position += 1;
      const result = parseUpdate(token, () => tokens[position], take, parseExpression);
      take(";");
      return result;
    }
    parserError(tokens, position, "Expected a RomanC statement");
  };
  const parseStatements = (until) => {
    const statements = [];
    while (position < tokens.length && tokens[position].value !== until) statements.push(parseStatement());
    return statements;
  };
  const ast = makeAstNode("Program", {}, parseStatements(null));
  if (position < tokens.length) parserError(tokens, position, "Unexpected trailing input");
  return { ast, trace, metrics: { steps: trace.length, states: 0, calls: 0, mode: "operator-precedence relations" } };
}

function parseTokens(tokens, parser = $("parser").value) {
  const trace = [];
  lastParserArtifacts = null;
  let result;
  try {
    if (typeof usesExtendedLanguage === "function" && usesExtendedLanguage(tokens)) {
      const ast = parseExtended(tokens, trace);
      result = { ast, metrics: { steps: trace.length, states: 0, calls: 0, mode: "Extended language · shared recursive parser" } };
    } else if (parser === "Recursive Descent") {
      result = { ast: parseTokensRecursiveDescent(tokens, trace), trace, metrics: { steps: trace.length, states: 0, calls: trace.filter((row) => row[3].startsWith("enter ")).length, mode: "recursive call stack" } };
    } else if (parser === "LL(1)") {
      result = parseTokensLL1(tokens, createRomanGrammar(), trace);
    } else if (parser === "Operator Precedence") {
      result = parseTokensOperatorPrecedence(tokens, trace);
    } else {
      result = parseTokensLR(tokens, createRomanGrammar(), parser, trace);
    }
    lastParseInfo = { parser, ...result.metrics, trace, artifacts: result.artifacts ?? lastParserArtifacts };
    if (!result.ast.extended) result.ast.concreteTree = buildConcreteTree(tokens, createRomanGrammar());
    return result.ast;
  } catch (error) {
    lastParseInfo = { parser, steps: trace.length, states: error.states ?? 0, calls: 0, mode: parser, trace, error, artifacts: lastParserArtifacts };
    throw error;
  }
}

function formatAstTree(ast) {
  const label = (node) => {
    const detail = node.name ?? node.operator ?? node.value;
    return node.type + (detail === undefined ? "" : " " + detail);
  };
  const lines = ["Parser: " + $("parser").value, label(ast)];
  const append = (node, prefix, last) => {
    lines.push(prefix + (last ? "\\-- " : "|-- ") + label(node));
    const childPrefix = prefix + (last ? "    " : "|   ");
    node.children.forEach((child, index) => append(child, childPrefix, index === node.children.length - 1));
  };
  ast.children.forEach((child, index) => append(child, "", index === ast.children.length - 1));
  return lines.join("\n");
}

function analyze() {
  verifiedAst = null;
  lastAst = null;
  lastParseInfo = null;
  lastSymbols = [];
  debugState = { steps: [], index: 0, env: {}, output: [] };
  $("compile").disabled = true;
  $("run").disabled = true;
  $("step").disabled = true;
  panels.intermediate = emptyPanels.intermediate;
  panels.optimized = emptyPanels.optimized;
  panels.assembly = emptyPanels.assembly;
  for (const id of ["icg-status", "opt-status", "target-status"]) {
    $(id).textContent = "Pending";
    $(id).dataset.state = "pending";
  }
  setSemanticAnalysis("Pending", "pending");
  $("syntax-metrics").textContent = "";
  const tokens = scan(source.value).filter(({ kind }) => kind !== "space" && kind !== "comment");
  const diagnostics = [];
  const rows = tokens.map(({ offset, kind, value }) => {
    const { line, column } = cursorPosition(offset);
    const location = line + ":" + column;
    if (kind === "invalid") diagnostics.push(location + "  Unrecognized character " + JSON.stringify(value));
    return location.padEnd(9) + kind.padEnd(13) + value;
  });
  panels.tokens = rows.join("\n") || "No tokens found.";
  panels.problems = diagnostics.join("\n") || "No unrecognized characters found.";
  panels.output = activeFile + " · " + tokens.length + " tokens · " + diagnostics.length + " lexical issues";
  setAnalysis(diagnostics.length ? "Issues" : "Scanned", diagnostics.length ? "issues" : "complete", panels.output);
  if (diagnostics.length) {
    setSyntaxAnalysis("Blocked", "issues");
    setSemanticAnalysis("Blocked", "issues");
    switchTab("problems");
    return;
  }

  try {
    const ast = parseTokens(tokens);
    updateParseMetrics();
    lastAst = ast;
    panels.ast = formatAstTree(ast);
    renderVisualAst(ast);
    panels.problems = "No syntax errors found.";
    setSyntaxAnalysis("Parsed", "complete");
    try {
      lastSymbols = analyzeSemantics(ast);
      panels.symbols = formatSymbolTable(lastSymbols);
      panels.problems = "No semantic errors found.";
      setSemanticAnalysis("Verified", "complete");
      verifiedAst = ast;
      $("compile").disabled = false;
      switchTab("ast");
    } catch (error) {
      const { line, column } = cursorPosition(error.offset);
      panels.problems = line + ":" + column + "  " + error.message;
      setSemanticAnalysis("Semantic Error", "issues");
      switchTab("problems");
    }
  } catch (error) {
    updateParseMetrics();
    const { line, column } = cursorPosition(error.offset);
    panels.problems = line + ":" + column + "  " + error.message;
    setSyntaxAnalysis("Syntax Error", "issues");
    setSemanticAnalysis("Blocked", "issues");
    switchTab("problems");
  }
}

function parseMetricsText(info = lastParseInfo) {
  if (!info) return "No parser run";
  const metrics = [info.steps + " steps"];
  if (info.states) metrics.push(info.states + " states");
  if (info.calls) metrics.push(info.calls + " calls");
  metrics.push(info.mode);
  if (info.conflicts) metrics.push(info.conflicts + " resolved conflicts");
  return metrics.join(" · ");
}

function updateParseMetrics() {
  const details = parseMetricsText();
  const parser = $("parser").value;
  $("status-parser").textContent = "Parser: " + parser + " · " + details;
  $("syntax-metrics").textContent = details;
  panels.output = activeFile + " · " + lastParseInfo.steps + " parser steps · " + details;
  $("status-analysis").textContent = panels.output;
}

function renderVisualAst(ast) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const boxHeight = 62;
  const horizontalGap = 28;
  const verticalGap = 46;
  const makeSvgElement = (name, attributes = {}) => {
    const element = document.createElementNS(svgNamespace, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  };
  const nodeInfo = (node) => {
    if (node.type === "Identifier") return { type: "Identifier", first: "variable", second: "name: " + node.name, category: "identifier" };
    if (node.type === "Literal") {
      const string = node.value.startsWith('"');
      return { type: string ? "StringLiteral" : "NumericLiteral", first: "constant", second: "value: " + node.value, category: "literal" };
    }
    let second = "";
    if (node.type === "VariableDeclaration" || node.type === "Assignment") second = "op: =";
    else if (node.type === "BinaryExpression") second = "op: " + node.operator;
    else if (node.type === "IfStatement") second = "agar";
    else if (node.type === "OutputStatement") second = "likho";
    else if (node.type === "Block") second = "body";
    else if (node.type === "Program") second = "root";
    return { type: node.type, first: node.type, second, category: "statement" };
  };
  const buildLayout = (node) => {
    const info = nodeInfo(node);
    const boxWidth = Math.max(184, Math.min(290, Math.max(info.first.length, info.second.length) * 7.2 + 28));
    const children = (node.children ?? []).map(buildLayout);
    const childrenWidth = children.reduce((sum, child) => sum + child.width, 0) + horizontalGap * Math.max(0, children.length - 1);
    return { node, info, boxWidth, width: Math.max(boxWidth, childrenWidth), children, x: 0, y: 0 };
  };
  const tree = buildLayout(ast);
  const place = (layout, left, depth) => {
    layout.x = left + (layout.width - layout.boxWidth) / 2;
    layout.y = 20 + depth * (boxHeight + verticalGap);
    const childrenWidth = layout.children.reduce((sum, child) => sum + child.width, 0) + horizontalGap * Math.max(0, layout.children.length - 1);
    let childLeft = left + (layout.width - childrenWidth) / 2;
    for (const child of layout.children) {
      place(child, childLeft, depth + 1);
      childLeft += child.width + horizontalGap;
    }
  };
  place(tree, 20, 0);
  const nodes = [];
  const edges = [];
  const collect = (layout) => {
    nodes.push(layout);
    layout.children.forEach((child, index) => {
      edges.push({ parent: layout, child, label: edgeLabel(layout.node, index) });
      collect(child);
    });
  };
  const edgeLabel = (node, index) => {
    if (node.type === "Loop") return ["condition", "body", "initializer", "update"][index];
    if (node.type === "IfStatement") return ["condition", "if-body", "else-body"][index] ?? "body";
    if (node.type === "Program" || node.type === "Block") return "body";
    if (node.type === "VariableDeclaration") return index === 0 ? "name" : "value";
    if (node.type === "Assignment") return index === 0 ? "target" : "value";
    if (node.type === "OutputStatement") return "value";
    if (node.type === "BinaryExpression") return index === 0 ? "left" : "right";
    return "child";
  };
  collect(tree);
  const height = 40 + (Math.max(0, ...nodes.map((node) => node.y)) + boxHeight);
  const width = Math.max(40 + tree.width, ...nodes.map((node) => node.x + node.boxWidth + 20));
  const svg = makeSvgElement("svg", { xmlns: svgNamespace, width, height, viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": "Abstract Syntax Tree diagram" });
  for (const { parent, child, label } of edges) {
    const startX = parent.x + parent.boxWidth / 2;
    const startY = parent.y + boxHeight;
    const endX = child.x + child.boxWidth / 2;
    const endY = child.y;
    svg.append(makeSvgElement("line", { x1: startX, y1: startY, x2: endX, y2: endY, stroke: "#64748b", "stroke-width": 1.5 }));
    const text = makeSvgElement("text", { x: (startX + endX) / 2, y: (startY + endY) / 2 - 3, "text-anchor": "middle", fill: "#334155", "font-size": 10 });
    text.textContent = label;
    svg.append(text);
  }
  const colors = {
    statement: { fill: "#cde4ff", stroke: "#5b8def" },
    identifier: { fill: "#bbf7d0", stroke: "#22c55e" },
    literal: { fill: "#fef08a", stroke: "#eab308" },
  };
  for (const layout of nodes) {
    const color = colors[layout.info.category];
    const group = makeSvgElement("g");
    const rect = makeSvgElement("rect", { x: layout.x, y: layout.y, width: layout.boxWidth, height: boxHeight, rx: 4, fill: color.fill, stroke: color.stroke, "stroke-width": 1.5 });
    const title = makeSvgElement("title");
    title.textContent = layout.info.type + (layout.info.second ? " / " + layout.info.second : "");
    const first = makeSvgElement("text", { x: layout.x + layout.boxWidth / 2, y: layout.y + 25, "text-anchor": "middle", fill: "#0f172a", "font-size": 12, "font-weight": 600 });
    first.textContent = layout.info.first;
    const second = makeSvgElement("text", { x: layout.x + layout.boxWidth / 2, y: layout.y + 45, "text-anchor": "middle", fill: "#0f172a", "font-size": 11 });
    second.textContent = layout.info.second.length > 32 ? layout.info.second.slice(0, 29) + "..." : layout.info.second;
    group.append(rect, title, first, second);
    svg.append(group);
  }
  $("ast-visual").replaceChildren(svg);
}

const examplePrograms = [
  {
    name: "Count up with jabtak",
    source: "adad i = 1;\njabtak (i <= 5) {\n  likho(i);\n  i = i + 1;\n}\n",
  },
  {
    name: "Sum with har",
    source: "adad total = 0;\nhar (adad i = 1; i <= 5; i = i + 1) {\n  total = total + i;\n}\nlikho(total);\n",
  },
  {
    name: "Grade Check (agar/warna)",
    source: 'adad marks = 78;\nagar (marks >= 50) {\n  likho("Pass");\n} warna {\n  likho("Fail");\n}\n',
  },
  {
    name: "Arithmetic & Precedence",
    source: "adad result = 2 + 3 * 4;\nlikho(result);\n",
  },
  {
    name: "Floating-Point (ashariya)",
    source: "ashariya price = 2.5;\nashariya tax = 0.75;\nashariya total = price + tax;\nlikho(total);\n",
  },
  {
    name: "Nested Conditionals",
    source: 'adad score = 84;\nagar (score >= 50) {\n  agar (score >= 80) {\n    likho("Distinction");\n  } warna {\n    likho("Pass");\n  }\n} warna {\n  likho("Fail");\n}\n',
  },
  {
    name: "Semantic Error Demo",
    source: "likho(total);\n",
  },
];

// Use lexer tokens so strings and existing comments retain their original text.
// Keep generated text outside the textarea so it never changes caret or parser offsets.
// Strip matching annotations when reopening an exported or previously saved file.
function annotateExample(text, mode = "export") {
  const lines = text.split("\n");
  const rows = lines.map(() => []);
  let row = 0;
  for (const token of scan(text)) {
    token.value.split("\n").forEach((value, i) => {
      if (i) row++;
      if (value) rows[row].push({ kind: token.kind, value });
    });
  }
  return lines.map((line, i) => {
    const tokens = rows[i];
    if (tokens.some(t => t.kind === "invalid" || t.value.startsWith("/*") ||
        (t.kind === "comment" && !t.value.startsWith("//")))) return line;
    const comment = tokens.find(t => t.kind === "comment")?.value || "";
    const code = line.slice(0, line.length - comment.length).trimEnd();
    if (!/[;{}]$/.test(code)) return line;
    const syntax = tokens.filter(t => !["space", "comment"].includes(t.kind));
    const depth = syntax.reduce((n, t) => n + (t.value === "(") - (t.value === ")"), 0);
    if (depth !== 0) return line;
    const translated = tokens.filter(t => t.kind !== "comment")
      .map(t => t.kind === "keyword" ? cppKeywords[t.value] ?? t.value : t.value).join("").trim();
    const equivalent = translated.replace(/^likho\s*\((.*)\)\s*;$/, "std::cout << ($1) << '\\n';");
    const previous = comment.slice(2).trimStart();
    const exact = previous === equivalent || previous.startsWith(equivalent + "  //");
    const oldInt = /^int\s+\w+\s*=/.test(previous) &&
      previous.replace(/\s|;$/g, "") === equivalent.replace(/\s|;$/g, "");
    if (mode === "strip") {
      const suffix = "  //" + equivalent;
      if (comment.endsWith(suffix)) return line.slice(0, -suffix.length);
      if (exact) return code + previous.slice(equivalent.length);
      return oldInt ? code : line;
    }
    if (mode === "live") {
      if (exact || oldInt || comment.endsWith("  //" + equivalent)) return line;
      return line + (comment ? "  //" : " //") + equivalent;
    }
    if (exact) return code + " //" + previous;
    return code + " //" + equivalent + (comment && !oldInt ? "  " + comment : "");
  }).join("\n");
}

function makeDrawerCard(title, content, tag = "p") {
  const card = document.createElement("section");
  const heading = document.createElement("h3");
  const body = document.createElement(tag);
  card.className = "drawer-card";
  heading.textContent = title;
  body.textContent = content;
  card.append(heading, body);
  return card;
}

function makeLabTable(headers, rows) {
  const table = document.createElement("table");
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const body = document.createElement("tbody");
  table.className = "lab-table";
  for (const header of headers) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = header;
    headRow.append(cell);
  }
  head.append(headRow);
  for (const row of rows) {
    const tableRow = document.createElement("tr");
    for (const value of row) {
      const cell = document.createElement("td");
      cell.textContent = value;
      tableRow.append(cell);
    }
    body.append(tableRow);
  }
  table.append(head, body);
  return table;
}

function makeLabSection(title, content) {
  const section = document.createElement("section");
  const heading = document.createElement("h3");
  section.className = "drawer-card";
  heading.textContent = title;
  section.append(heading, content);
  return section;
}

function firstStatementTokens(tokens) {
  if (!tokens.length) return [];
  if (!["agar", "jabtak", "har"].includes(tokens[0].value)) {
    const end = tokens.findIndex(({ value }) => value === ";");
    return tokens.slice(0, end === -1 ? tokens.length : end + 1);
  }
  let index = 0;
  const consumeBlock = () => {
    let depth = 0;
    for (; index < tokens.length; index += 1) {
      if (tokens[index].value === "{") depth += 1;
      if (tokens[index].value === "}") depth -= 1;
      if (depth === 0 && index > 0) {
        index += 1;
        return;
      }
    }
  };
  while (index < tokens.length && tokens[index].value !== "{") index += 1;
  if (index < tokens.length) consumeBlock();
  if (tokens[index]?.value === "warna") {
    index += 1;
    while (index < tokens.length && tokens[index].value !== "{") index += 1;
    if (index < tokens.length) consumeBlock();
  }
  return tokens.slice(0, index);
}

function buildParsingTrace(tokens, parser) {
  try {
    parseTokens(tokens, parser);
  } catch {
    return lastParseInfo?.trace ?? [];
  }
  return lastParseInfo?.trace ?? [];
}

function grammarSetRows(grammar) {
  return [...grammar.nonterminals].map((name) => [
    name,
    [...grammar.first.get(name)].join(", ") || "∅",
    [...grammar.follow.get(name)].join(", ") || "∅",
  ]);
}

function makePreformattedLabTable(headers, rows) {
  const table = makeLabTable(headers, rows);
  table.classList.add("studio-table");
  return table;
}

function predictiveGrammarConflicts(grammar) {
  const entries = new Map();
  for (const rule of grammar.rules) {
    const first = grammar.firstSequence(rule.rhs);
    const lookaheads = new Set(first.result);
    if (first.nullable) for (const terminal of grammar.follow.get(rule.lhs)) lookaheads.add(terminal);
    for (const terminal of lookaheads) {
      const key = rule.lhs + "\u0000" + terminal;
      if (!entries.has(key)) entries.set(key, []);
      entries.get(key).push(rule.label);
    }
  }
  return [...entries].filter(([, rules]) => rules.length > 1).map(([key, rules]) => {
    const [nonterminal, lookahead] = key.split("\u0000");
    return [nonterminal, lookahead, rules.join(" | ")];
  });
}

function leftRecursionRows(grammar) {
  const recursive = grammar.rules.filter((rule) => rule.rhs[0] === rule.lhs);
  if (!recursive.length) {
    return [["Active RomanC grammar", "No productions begin with their own non-terminal.", "No rewrite required; the active grammar is unchanged."]];
  }
  const rows = [];
  for (const nonterminal of new Set(recursive.map(({ lhs }) => lhs))) {
    const recursiveRules = recursive.filter((rule) => rule.lhs === nonterminal);
    const baseRules = grammar.rules.filter((rule) => rule.lhs === nonterminal && rule.rhs[0] !== nonterminal);
    const helper = nonterminal + "′";
    rows.push([
      nonterminal,
      recursiveRules.map((rule) => rule.label).concat(baseRules.map((rule) => rule.label)).join("\n"),
      baseRules.map((rule) => nonterminal + " -> " + (rule.rhs.length ? rule.rhs.join(" ") + " " : "") + helper).concat([
        helper + " -> " + recursiveRules.map((rule) => rule.rhs.slice(1).join(" ") + " " + helper).join(" | ") + " | epsilon",
      ]).join("\n"),
    ]);
  }
  return rows;
}

function formatLrItem(item, rules, lookahead) {
  const rule = rules[item.production];
  const rhs = [...rule.rhs];
  rhs.splice(item.dot, 0, "·");
  return rule.lhs + " -> " + (rhs.join(" ") || "·") + (lookahead ? ", " + item.lookahead : "");
}

function lrCollectionRows(artifacts, lookahead) {
  if (!artifacts) return [["—", "Run Analyze to generate the LR collection.", "—"]];
  return artifacts.states.map((state, index) => [
    "I" + index,
    state.items.map((item) => formatLrItem(item, artifacts.rules, lookahead)).join("\n"),
    [...state.transitions].map(([symbol, target]) => symbol + " → I" + target).join(", ") || "—",
  ]);
}

function lrTableRows(artifacts) {
  if (!artifacts) return [["—", "—", "—"]];
  return artifacts.actions.map((actions, index) => {
    const action = [...actions].map(([symbol, item]) => {
      if (item.type === "shift") return symbol + ": S" + item.state;
      if (item.type === "reduce") return symbol + ": r" + item.production + " (" + artifacts.rules[item.production].label + ")";
      return symbol + ": Accept";
    }).join("\n") || "—";
    const goto = [...artifacts.states[index].transitions]
      .filter(([symbol]) => artifacts.rules.some((rule) => rule.lhs === symbol))
      .map(([symbol, target]) => symbol + ": " + target).join("\n") || "—";
    return [String(index), action, goto];
  });
}

function llTableRows(grammar, artifacts) {
  const entries = [];
  if (artifacts?.table) {
    for (const [name, row] of artifacts.table) {
      for (const [lookahead, rule] of row) entries.push([name, lookahead, rule.label]);
    }
    return entries;
  }
  for (const rule of grammar.rules) {
    const first = grammar.firstSequence(rule.rhs);
    const lookaheads = new Set(first.result);
    if (first.nullable) for (const lookahead of grammar.follow.get(rule.lhs)) lookaheads.add(lookahead);
    for (const lookahead of lookaheads) entries.push([rule.lhs, lookahead, rule.label]);
  }
  return entries;
}

function renderParserSteps(body, parser = $("parser").value, container = null) {
  const parserGroups = [
    { id: "top-down", label: "Top-Down Parsers", parsers: ["Recursive Descent", "LL(1)"] },
    { id: "bottom-up", label: "Bottom-Up Parsers", parsers: ["Operator Precedence", "SLR(1)", "CLR(1)", "LALR(1)"] },
  ];
  const activeGroup = parserGroups.find((group) => group.parsers.includes(parser)) ?? parserGroups[0];
  if (!container) {
    container = document.createElement("div");
    container.className = "parser-lab-content";
    body.append(container);
  }
  container.replaceChildren();
  const lab = container;
  const groupTabs = document.createElement("div");
  groupTabs.className = "parser-lab-tabs";
  groupTabs.setAttribute("role", "tablist");
  groupTabs.setAttribute("aria-label", "Parser strategy");
  for (const group of parserGroups) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(group.id === activeGroup.id));
    button.textContent = group.label;
    button.addEventListener("click", () => {
      const selected = group.parsers.includes(parser) ? parser : group.parsers[0];
      $("parser").value = selected;
      updateParser();
      renderParserSteps(body, selected, container);
    });
    groupTabs.append(button);
  }
  const parserChoices = document.createElement("div");
  parserChoices.className = "parser-lab-choices";
  parserChoices.setAttribute("role", "group");
  parserChoices.setAttribute("aria-label", activeGroup.label);
  for (const name of activeGroup.parsers) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(name === parser));
    button.textContent = name;
    button.addEventListener("click", () => {
      $("parser").value = name;
      updateParser();
      renderParserSteps(body, name, container);
    });
    parserChoices.append(button);
  }
  lab.append(groupTabs, parserChoices);

  const grammar = createRomanGrammar();
  const tokens = scan(source.value).filter(({ kind }) => kind !== "space" && kind !== "comment");
  let parsedAst = null;
  try {
    parsedAst = parseTokens(tokens, parser);
  } catch {
    // Keep the parser's partial trace and generated tables for the syntax-error view.
  }
  const info = lastParseInfo;
  const trace = info?.trace ?? [];
  const artifacts = info?.artifacts ?? null;
  const successful = Boolean(parsedAst) && !info?.error;
  const traceTable = makePreformattedLabTable(["Step", "Stack", "Input", "Action / Rule"], trace);
  const tree = successful ? formatAstTree(parsedAst) : "Parse tree is unavailable until the input is accepted.";
  const firstFollow = makeLabTable(["Non-Terminal", "FIRST", "FOLLOW"], grammarSetRows(grammar));
  const conflicts = artifacts?.conflicts?.length
    ? artifacts.conflicts.map(({ state, terminal }) => ["I" + state, terminal, "Parser action conflict"])
    : predictiveGrammarConflicts(grammar);
  const ambiguity = conflicts.length
    ? "The active grammar produced conflicts for this parser: " + conflicts.map(([, terminal]) => terminal).join(", ") + ". A conflict is evidence to investigate, but is not by itself proof of ambiguity."
    : "No ambiguity-related parser conflicts were found for the active RomanC grammar and current input. This conflict check is diagnostic, not a formal proof of unambiguity.";
  const recursionRows = leftRecursionRows(grammar);
  const determinism = conflicts.length
    ? "The active grammar has overlapping predictive choices. Left factoring or a different parser strategy is needed for the reported lookaheads."
    : "No overlapping FIRST/FOLLOW predictive choices were found in the active grammar; no left-factoring transformation is required.";
  const syntaxStatus = info?.error ? "Stopped: " + info.error.message : successful ? "Accepted input with " + trace.length + " trace steps." : "Analyze the source to populate parser output.";

  if (parser === "Recursive Descent" || parser === "LL(1)") {
    lab.append(
      makeLabSection("Step 1 · Ambiguity check", makeDrawerCard("Active grammar and parser result", ambiguity)),
      makeLabSection("Step 2 · Left recursion check / removal", makePreformattedLabTable(
        ["Non-Terminal", "Before", "After"],
        recursionRows,
      )),
      makeLabSection("Step 3 · Deterministic grammar check", makeDrawerCard(
        "Predictive choices",
        determinism + (conflicts.length ? "\n" + conflicts.map(([name, lookahead, rules]) => name + " / " + lookahead + ": " + rules).join("\n") : ""),
      )),
    );
    if (parser === "LL(1)") {
      lab.append(makeLabSection("Step 4 · FIRST and FOLLOW", firstFollow));
      lab.append(makeLabSection("Step 5 · LL(1) Parsing Table M", makePreformattedLabTable(
        ["Non-Terminal", "Lookahead", "Production"],
        llTableRows(grammar, artifacts),
      )));
      lab.append(makeLabSection("Step 6 · Stack implementation trace", traceTable));
      lab.append(makeLabSection("Step 7 · Parse Tree from the current parse", makeDrawerCard("Accepted parser result", tree, "pre")));
    } else {
      const functionRows = [["main()", tokens.length ? tokens[0].value : "$", "parseProgram(); accept only when input == '$'"]];
      trace.filter(([, , , action]) => action.startsWith("enter ")).forEach(([, , input, action]) => {
        functionRows.push([action.slice("enter ".length), input, "Called for the active input"]);
      });
      lab.append(makeLabSection("Step 4 · Recursive-descent functions", makePreformattedLabTable(
        ["Function call", "Current input", "Logic / result"],
        functionRows,
      )));
      lab.append(makeLabSection("Step 5 · LL(1) table", makeDrawerCard(
        "Not used by Recursive Descent",
        "Recursive Descent selects its function from the current lookahead; it does not consult an LL(1) parsing table.",
      )));
      lab.append(makeLabSection("Step 6 · Function-call and input trace", traceTable));
      lab.append(makeLabSection("Step 7 · Parse Tree from the current parse", makeDrawerCard("Accepted parser result", tree, "pre")));
    }
  } else if (parser === "Operator Precedence") {
    const terminals = ["==", "!=", "<", ">", "<=", ">=", "+", "-", "*", "/", "%", "(", ")", "id", "$"];
    const precedence = { "==": 1, "!=": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "+": 2, "-": 2, "*": 3, "/": 3, "%": 3 };
    const relation = (left, right) => {
      if (left === "$" && right === "$") return "Accept";
      if (left === "$" || left === "(" && right !== ")") return "<";
      if (right === "$" || right === ")" && left !== "(" || left === "id" && right !== "id") return ">";
      if (left === "(" && right === ")") return "=";
      if (left === "id" || left === ")") return ">";
      if (right === "id" || right === "(") return "<";
      return precedence[left] < precedence[right] ? "<" : ">";
    };
    const tableRows = terminals.map((left) => [left, ...terminals.map((right) => relation(left, right))]);
    const relationTableContainer = document.createElement("div");
    relationTableContainer.className = "parser-lab-table-scroll";
    relationTableContainer.append(makeLabTable(["Stack ↓ / Input →", ...terminals], tableRows));
    const operatorRules = [
      { lhs: "E", alternatives: [["E", "+", "T"], ["E", "-", "T"], ["T"]] },
      { lhs: "T", alternatives: [["T", "*", "F"], ["T", "/", "F"], ["F"]] },
      { lhs: "F", alternatives: [["(", "E", ")"], ["id"]] },
    ];
    const operatorNonterminals = new Set(operatorRules.map(({ lhs }) => lhs));
    const operatorProductions = operatorRules.flatMap(({ lhs, alternatives }) => alternatives.map((rhs) => ({ lhs, rhs })));
    const hasEpsilon = operatorProductions.some(({ rhs }) => rhs.length === 0);
    const hasAdjacentVariables = operatorProductions.some(({ rhs }) =>
      rhs.some((symbol, index) => operatorNonterminals.has(symbol) && operatorNonterminals.has(rhs[index + 1])),
    );
    const operatorGrammarRows = operatorRules.map(({ lhs, alternatives }) => [
      lhs,
      lhs + " -> " + alternatives.map((rhs) => rhs.join(" ") || "epsilon").join(" | "),
    ]);
    lab.append(
      makeLabSection("Step 1 · Ambiguity and operator-grammar check", makeLabTable(["Grammar check", "Active expression grammar"], [
        ["Parser result", syntaxStatus],
        ["Ambiguity / conflicts", ambiguity],
        ...operatorGrammarRows.map(([lhs, production]) => ["Production " + lhs, production]),
        ["Epsilon productions", hasEpsilon ? "Present; conversion is required." : "None in the expression grammar."],
        ["Adjacent non-terminals", hasAdjacentVariables ? "Present; conversion is required." : "None in the expression grammar."],
        ["Grammar conversion", hasEpsilon || hasAdjacentVariables ? "Convert the active grammar to operator form before applying precedence relations." : "No conversion from a non-operator grammar is required."],
      ])),
      makeLabSection("Step 2 · Operator Relational Table", relationTableContainer),
      makeLabSection("Step 3 · Stack implementation trace", traceTable),
      makeLabSection("Step 4 · Parse Tree from the current reductions", makeDrawerCard("Accepted parser result", tree, "pre")),
    );
  } else {
    const canonical = artifacts?.canonicalStates ?? artifacts?.states ?? [];
    const augmented = "S′ -> Program\n" + grammar.rules.map((rule) => rule.label).join("\n");
    const canonicalArtifacts = artifacts ? { ...artifacts, states: canonical } : null;
    lab.append(
      makeLabSection("Step 1 · Grammar and ambiguity check", makeDrawerCard("Current parse result", syntaxStatus + "\n" + ambiguity)),
      makeLabSection("Step 2 · Augmented grammar", makeDrawerCard("S′ -> Program", augmented, "pre")),
      makeLabSection(
        "Step 3 · Canonical collection of " + (parser === "CLR(1)" || parser === "LALR(1)" ? "LR(1)" : "LR(0)") + " items",
        makeLabSection("CLOSURE(I) adds productions after the dot; GOTO(I, X) advances the dot to construct DFA transitions.", makePreformattedLabTable(
          ["State", "Items", "GOTO transitions"],
          lrCollectionRows(canonicalArtifacts, parser === "CLR(1)" || parser === "LALR(1)"),
        )),
      ),
    );
    if (parser === "LALR(1)" && artifacts) {
      const groups = new Map();
      canonical.forEach((state, index) => {
        const core = [...new Set(state.items.map(({ production, dot }) => production + "/" + dot))].sort().join("|");
        if (!groups.has(core)) groups.set(core, []);
        groups.get(core).push(index);
      });
      const merged = [...groups.values()].filter((group) => group.length > 1).map((group, index) => [
        "Merged " + index,
        group.map((state) => "I" + state).join(", "),
        [...new Set(group.flatMap((state) => canonical[state].items.map((item) => item.lookahead)))].sort().join(", "),
      ]);
      lab.append(makeLabSection("Step 4 · LALR merged states", makeLabTable(
        ["Merged core", "Canonical CLR states", "Combined lookaheads"],
        merged.length ? merged : [["No merge", "All states have distinct LR(0) cores", "—"]],
      )));
    }
    if (parser === "SLR(1)") {
      const slrContents = document.createElement("div");
      slrContents.append(
        makeLabSection("FIRST and FOLLOW sets", firstFollow),
        makeLabSection("SLR(1) Parsing Table", makePreformattedLabTable(
        ["State", "Action (Shift / Reduce / Accept)", "Goto"],
        lrTableRows(artifacts),
        )),
      );
      lab.append(makeLabSection("Step 4 · FIRST/FOLLOW and SLR(1) Parsing Table", slrContents));
    } else if (parser === "LALR(1)") {
      lab.append(makeLabSection("Step 5 · LALR(1) Parsing Table", makePreformattedLabTable(
        ["State", "Action (Shift / Reduce / Accept)", "Goto"],
        lrTableRows(artifacts),
      )));
    } else {
      lab.append(makeLabSection("Step 4 · " + parser + " Parsing Table", makePreformattedLabTable(
      ["State", "Action (Shift / Reduce / Accept)", "Goto"],
      lrTableRows(artifacts),
    )));
    }
    const traceStep = parser === "LALR(1)" ? 6 : parser === "SLR(1)" ? 5 : 5;
    const treeStep = traceStep + 1;
    lab.append(makeLabSection("Step " + traceStep + " · Stack implementation trace", traceTable));
    lab.append(makeLabSection("Step " + treeStep + " · Parse Tree from the current reductions", makeDrawerCard("Accepted parser result", tree, "pre")));
  }
  lab.append(makeDrawerCard("Current result", syntaxStatus));
}

function buildDfaSvg() {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  const element = (name, attributes = {}) => {
    const item = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    return item;
  };
  svg.setAttribute("viewBox", "0 0 820 370");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Finite automaton for RomanC lexical tokens");
  svg.setAttribute("width", "820");
  svg.setAttribute("height", "370");
  const defs = element("defs");
  const marker = element("marker", { id: "dfa-arrow", markerWidth: 8, markerHeight: 8, refX: 6, refY: 3, orient: "auto", markerUnits: "strokeWidth" });
  marker.append(element("path", { d: "M0,0 L0,6 L7,3 z", fill: "var(--muted)" }));
  defs.append(marker);
  svg.append(defs);
  const states = [
    { id: "qID", y: 34, input: "letter / _" },
    { id: "qNUM", y: 84, input: "digit" },
    { id: "qSTR", y: 134, input: "quote" },
    { id: "qOP", y: 184, input: "operator" },
    { id: "qDEL", y: 234, input: "delimiter" },
    { id: "qSLASH", y: 284, input: "/" },
    { id: "qCOMMENT", y: 334, input: "// or /*" },
  ];
  const start = element("circle", { cx: 45, cy: 184, r: 17, fill: "var(--panel)", stroke: "var(--accent)", "stroke-width": 2 });
  svg.append(start);
  const startLabel = element("text", { x: 45, y: 188, "text-anchor": "middle", fill: "var(--text)", "font-size": 10 });
  startLabel.textContent = "q0";
  svg.append(startLabel);
  svg.append(element("line", { x1: 5, y1: 184, x2: 25, y2: 184, stroke: "var(--muted)", "stroke-width": 1.5, "marker-end": "url(#dfa-arrow)" }));
  const transitions = [
    ["qID", "Identifier; reserved-word lookup marks keywords", "[a-z_0-9]*"],
    ["qNUM", "Number literal", "[0-9.]*"],
    ["qSTR", "String literal", "escaped chars until closing quote"],
    ["qOP", "Operator", "optional second char: =, &, |, +"],
    ["qDEL", "Delimiter", "single character"],
    ["qSLASH", "/ operator or comment prefix", "/ or * begins comment"],
    ["qCOMMENT", "Line or block comment", "consume comment body"],
  ];
  states.forEach((state, index) => {
    const midX = 140;
    const cy = 184;
    const path = element("path", {
      d: "M62 " + cy + " C105 " + cy + " 145 " + state.y + " 190 " + state.y,
      fill: "none", stroke: "var(--muted)", "stroke-width": 1.5, "marker-end": "url(#dfa-arrow)",
    });
    svg.append(path);
    const inputLabel = element("text", {
      x: midX, y: (cy + state.y) / 2 - 3, "text-anchor": "middle",
      fill: "var(--muted)", "font-size": 9,
    });
    inputLabel.textContent = state.input;
    svg.append(inputLabel);

    const x = 210;
    const loop = element("path", {
      d: "M" + (x + 13) + " " + (state.y - 8) + " C" + (x + 42) + " " + (state.y - 22) + " " + (x + 42) + " " + (state.y + 22) + " " + (x + 13) + " " + (state.y + 8),
      fill: "none", stroke: "var(--muted)", "stroke-width": 1.2, "marker-end": "url(#dfa-arrow)",
    });
    svg.append(loop);
    const accepting = element("circle", { cx: x, cy: state.y, r: 19, fill: "var(--panel)", stroke: "var(--accent)", "stroke-width": 2 });
    svg.append(accepting);
    svg.append(element("circle", { cx: x, cy: state.y, r: 23, fill: "none", stroke: "var(--string)", "stroke-width": 1.5 }));
    const stateText = element("text", { x, y: state.y + 3, "text-anchor": "middle", fill: "var(--text)", "font-size": 8, "font-weight": 600 });
    stateText.textContent = state.id;
    svg.append(stateText);

    const result = element("text", { x: 260, y: state.y + 4, fill: "var(--text)", "font-size": 10 });
    result.textContent = transitions[index][1];
    svg.append(result);
    const rule = element("text", { x: 570, y: state.y + 4, fill: "var(--muted)", "font-size": 9 });
    rule.textContent = transitions[index][2];
    svg.append(rule);
  });
  return svg;
}

function renderParsingLab(body) {
  renderParserSteps(body);
}

function renderDfa(body) {
  const diagram = document.createElement("div");
  diagram.className = "drawer-diagram";
  diagram.append(buildDfaSvg());
  body.append(makeLabSection("Lexical Token DFA", diagram));
  const tokens = activeFile.endsWith(".rc") ? scan(source.value) : [];
  const counts = new Map();
  for (const { kind } of tokens) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const labels = { keyword: "Keyword", identifier: "Identifier", number: "Number", string: "String", operator: "Operator", delimiter: "Delimiter", comment: "Comment", invalid: "Invalid", space: "Whitespace" };
  const rows = [...counts.entries()].map(([kind, count]) => [labels[kind] ?? kind, String(count)]);
  const summary = rows.length ? makeLabTable(["Token Type", "Count"], rows) : makeLabTable(["Token Type", "Count"], [["No source tokens", "0"]]);
  const total = document.createElement("p");
  total.className = "drawer-summary";
  total.textContent = "Current file: " + activeFile + " · " + tokens.length + " scanned tokens";
  const section = makeLabSection("Current File Token Breakdown", summary);
  section.append(total);
  body.append(section);
}

let modalScreen = null;
let modalOpener = null;

function studioCard(title, content) {
  const card = document.createElement("section");
  const heading = document.createElement("h2");
  card.className = "studio-card";
  heading.textContent = title;
  card.append(heading, content);
  return card;
}

function renderSemanticEvaluation(ast) {
  if (ast?.extended) {
    const content = document.createElement("div");
    const graph = document.createElement("div");
    graph.className = "icg-graph";
    graph.append(renderPointerAstSvg(buildExtraRepresentations(ast, []).annotated));
    content.append(
      makeLabSection("Annotated AST", graph),
      makeLabSection("Semantic rules", makeLabTable(["Construct", "Check"], [
        ["Declaration", "Resolve type and bind name in the current scope"],
        ["Assignment", "Resolve target and check type and const qualification"],
        ["Function call", "Check parameter count and types"],
        ["Return", "Check the declared return type"],
        ["Break / continue", "Resolve enclosing control-flow target"],
        ["Goto", "Resolve label within the function"]
      ]))
    );
    return content;
  }
  if (!ast) return makeDrawerCard("SDD Evaluation", "Analyze a syntactically valid RomanC program to annotate its expression tree.");

  const values = new WeakMap();
  const steps = [];
  const environment = new Map();
  const evaluate = (node, scope) => {
    if (node.type === "Literal") {
      const value = /^\d+(?:\.\d+)?$/.test(node.value) ? Number(node.value) : null;
      values.set(node, value);
      return value;
    }
    if (node.type === "Identifier") {
      const value = scope.has(node.name) ? scope.get(node.name) : null;
      values.set(node, value);
      return value;
    }
    if (node.type === "ParenthesizedExpression") {
      const value = evaluate(node.children[0], scope);
      values.set(node, value);
      return value;
    }
    if (node.type !== "BinaryExpression") return null;
    const [leftNode, rightNode] = node.children;
    const left = evaluate(leftNode, scope);
    const right = evaluate(rightNode, scope);
    let value = null;
    if (typeof left === "number" && typeof right === "number") {
      switch (node.operator) {
        case "+": value = left + right; break;
        case "-": value = left - right; break;
        case "*": value = left * right; break;
        case "/": value = right === 0 ? null : left / right; break;
        case "%": value = right === 0 ? null : left % right; break;
        case "==": value = left === right; break;
        case "!=": value = left !== right; break;
        case "<": value = left < right; break;
        case ">": value = left > right; break;
        case "<=": value = left <= right; break;
        case ">=": value = left >= right; break;
        default: break;
      }
    }
    values.set(node, value);
    if (value !== null) {
      steps.push([
        String(steps.length + 1),
        String(left) + " " + node.operator + " " + String(right),
        String(value),
      ]);
    }
    return value;
  };
  const visitStatements = (statements, scope) => {
    for (const statement of statements) {
      if (statement.type === "VariableDeclaration") {
        const [identifier, expression] = statement.children;
        scope.set(identifier.name, evaluate(expression, scope));
      } else if (statement.type === "Assignment" || statement.type === "AssignmentStatement") {
        const [identifier, expression] = statement.children;
        scope.set(identifier.name, evaluate(expression, scope));
      } else if (statement.type === "OutputStatement" || statement.type === "PrintStatement") {
        evaluate(statement.children[0], scope);
      } else if (statement.type === "IfStatement") {
        const [condition, ...blocks] = statement.children;
        const result = evaluate(condition, scope);
        if (typeof result === "boolean") {
          const selected = result ? blocks[0] : blocks[1];
          if (selected) visitStatements(selected.children, new Map(scope));
        } else {
          for (const block of blocks) visitStatements(block.children, new Map(scope));
        }
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const loopScope = new Map(scope);
        if (init) visitStatements([init], loopScope);
        if (condition) evaluate(condition, loopScope);
        visitStatements(body.children, loopScope);
        if (update) visitStatements([update], loopScope);
      }
    }
  };
  visitStatements(ast.children, environment);

  const treeLines = [];
  const appendTree = (node, prefix, last) => {
    const detail = node.name ?? node.operator ?? node.value;
    let label = node.type + (detail === undefined ? "" : " " + detail);
    if (values.has(node) && values.get(node) !== null) label += " [dv=" + values.get(node) + "]";
    treeLines.push(prefix + (prefix ? (last ? "\\-- " : "|-- ") : "") + label);
    const childPrefix = prefix + (prefix ? (last ? "    " : "|   ") : "");
    node.children.forEach((child, index) => appendTree(child, childPrefix, index === node.children.length - 1));
  };
  appendTree(ast, "", true);

  const content = document.createElement("div");
  content.append(
    makeLabSection("Grammar productions", makeDrawerCard(
      "RomanC expression and declaration rules",
      "Decl -> adad id = Expr ;\nAssignment -> id = Expr ;\nExpr -> AddExpr CompareTail\nCompareTail -> comparison AddExpr CompareTail | epsilon\nAddExpr -> Term AddTail\nAddTail -> + Term AddTail | - Term AddTail | epsilon\nTerm -> Factor MulTail\nMulTail -> * Factor MulTail | / Factor MulTail | % Factor MulTail | epsilon\nFactor -> number | id | ( Expr )",
    )),
    makeLabSection("SDD semantic rules", makeLabTable(["Production", "Synthesized attribute rule"], [
      ["Factor -> number", "Factor.dv = number.value"],
      ["Factor -> id", "Factor.dv = lookup(id)"],
      ["Factor -> ( Expr )", "Factor.dv = Expr.dv"],
      ["Term -> Factor MulTail", "MulTail.in = Factor.dv; Term.dv = MulTail.out"],
      ["MulTail -> * Factor MulTail₁", "MulTail₁.in = MulTail.in × Factor.dv"],
      ["MulTail -> / Factor MulTail₁", "MulTail₁.in = MulTail.in ÷ Factor.dv"],
      ["MulTail -> epsilon", "MulTail.out = MulTail.in"],
      ["AddExpr -> Term AddTail", "AddTail.in = Term.dv; AddExpr.dv = AddTail.out"],
      ["AddTail -> + Term AddTail₁", "AddTail₁.in = AddTail.in + Term.dv"],
      ["AddTail -> - Term AddTail₁", "AddTail₁.in = AddTail.in - Term.dv"],
      ["AddTail -> epsilon", "AddTail.out = AddTail.in"],
      ["CompareTail -> comparison AddExpr CompareTail₁", "CompareTail₁.in = apply(comparison, CompareTail.in, AddExpr.dv)"],
      ["CompareTail -> epsilon", "CompareTail.out = CompareTail.in"],
      ["Decl -> adad id = Expr", "bind(id, Expr.dv)"],
    ])),
    makeLabSection("Annotated parse tree", makeDrawerCard("Attributes", treeLines.join("\n"), "pre")),
    makeLabSection("SDD evaluation steps", makeLabTable(
      ["Step", "Expression", "Computed value"],
      steps.length ? steps : [["—", "No fully numeric expression could be evaluated.", "—"]],
    )),
    makeLabSection("Known declaration values (control flow is not executed)", makeLabTable(
      ["Variable", "Synthesized value"],
      [...environment].map(([name, value]) => [name, value === null ? "not statically evaluable" : String(value)]),
    )),
  );
  return content;
}

function openStudioScreen(view, title) {
  const modal = $("screen-modal");
  const body = $("screen-modal-body");
  modalOpener = document.activeElement;
  modalScreen = view;
  $("screen-modal-title").textContent = title;
  $("screen-modal-parser").textContent = $("parser").value;
  body.replaceChildren();
  if (view === "parsing-lab") {
    renderParsingLab(body);
  } else if (view === "dfa") {
    renderDfa(body);
  } else if (view === "ast") {
    const diagram = document.createElement("div");
    diagram.className = "studio-ast-visual";
    if (lastAst) {
      const svg = $("ast-visual").querySelector("svg");
      if (svg) diagram.append(svg.cloneNode(true));
    }
    body.append(studioCard("Visual AST", diagram));
    renderParserSteps(body);
  } else if (view === "tokens") {
    const tokens = scan(source.value).filter(({ kind }) => kind !== "space" && kind !== "comment");
    const rows = tokens.map(({ offset, kind, value }) => {
      const { line, column } = cursorPosition(offset);
      return [line + ":" + column, kind, value];
    });
    const table = makeLabTable(["Location", "Token Type", "Value"], rows);
    table.classList.add("studio-table");
    body.append(studioCard("Token Stream", table));
    const dfa = document.createElement("div");
    dfa.className = "drawer-diagram";
    dfa.append(buildDfaSvg());
    body.append(studioCard("Lexical DFA", dfa));
  } else if (view === "symbols") {
    const rows = lastSymbols.map(({ name, type, scope, status }) => [name, type, scope, status]);
    const table = makeLabTable(["Name", "Type", "Scope", "Status"], rows);
    table.classList.add("studio-table");
    body.append(studioCard("Symbol Table", table));
    body.append(studioCard("Semantic Analyzer · SDD", renderSemanticEvaluation(lastAst)));
  } else if (view === "intermediate") {
    const content = document.createElement("div");
    content.className = "icg-modal-content";
    renderIcgRepresentation(content, activeIcgView);
    body.append(studioCard(title + " · " + icgViewLabels[activeIcgView], content));
  } else if (["intermediate", "optimized", "assembly"].includes(view)) {
    const lines = (panels[view] ?? "").split("\n").filter(Boolean).map((instruction, index) => [String(index + 1), instruction]);
    const table = makeLabTable(["#", "Instruction"], lines);
    table.classList.add("studio-table");
    body.append(studioCard(title, table));
    if (view === "optimized" && optimizationFlow) body.append(studioCard("Loop optimization analysis", renderControlFlow(optimizationFlow)));
  } else {
    const pre = document.createElement("pre");
    pre.className = "studio-code";
    pre.textContent = panels[view] ?? "No content is available for this view yet.";
    body.append(pre);
  }
  modal.hidden = false;
  $("screen-modal-close").focus();
}

function closeStudioScreen() {
  $("screen-modal").hidden = true;
  modalScreen = null;
  if (modalOpener?.isConnected) modalOpener.focus();
}

function addDrawerExpandButton(body, view, title) {
  const button = document.createElement("button");
  button.className = "drawer-open-screen";
  button.textContent = "Expand Screen  ⤢";
  button.addEventListener("click", () => openStudioScreen(view, title));
  body.prepend(button);
}

function renderDrawer(screen) {
  const drawer = $("studio-drawer");
  const body = $("drawer-body");
  const titles = { examples: "Example Programs", reference: "Language Reference", settings: "Compiler Settings", "parsing-lab": "Parsing Lab", dfa: "DFA Visualizer" };
  $("drawer-title").textContent = titles[screen];
  body.replaceChildren();
  drawer.classList.toggle("drawer-wide", screen === "parsing-lab" || screen === "dfa");
  if (screen === "examples") {
    for (const example of examplePrograms) {
      const button = document.createElement("button");
      button.textContent = example.name;
      button.addEventListener("click", () => {
        source.value = example.source;
        files.set(activeFile, source.value);
        renderSource();
        resetAnalysis();
        saveFiles();
        analyze();
        drawer.hidden = true;
        $("toggle-examples").setAttribute("aria-expanded", "false");
      });
      const card = document.createElement("section");
      card.className = "drawer-card";
      card.append(button);
      body.append(card);
    }
  } else if (screen === "reference") {
    body.append(
      Object.assign(document.createElement("a"), { href: "words.html", target: "_blank", rel: "noopener", textContent: "All 32 reserved words and built-ins ↗" }),
      makeDrawerCard("Loops", "jabtak (i < 5) { i++; }\nhar (adad i = 0; i < 5; i++) { likho(i); }", "pre"),
      makeDrawerCard("Keywords", "adad  Declare an integer variable\nashariya  Declare a floating-point variable\nagar  Begin a conditional\nwarna  Alternate conditional branch\nlikho  Print a value", "pre"),
      makeDrawerCard("Operators", "+  Addition     -  Subtraction\n*  Multiplication     /  Division\n%  Remainder\n==  Equal     !=  Not equal\n<  Less than     >  Greater than\n<=  Less than or equal\n>=  Greater than or equal", "pre"),
      makeDrawerCard("Grammar", "Declaration: adad|ashariya <identifier> = <expr>;\nAssignment: <identifier> = <expr>; or <identifier>++;\nConditional: agar (<expr>) { <statements> } warna { <statements> }\nOutput: likho(<expr>);\nExpressions: comparisons, + -, * / %, literals, names, ( <expr> )", "pre"),
    );
  } else if (screen === "settings") {
    const fontSetting = document.createElement("label");
    const fontValue = document.createElement("span");
    const fontSlider = document.createElement("input");
    fontSetting.className = "drawer-setting";
    fontSetting.append("Editor Font Size ", fontValue);
    fontSlider.type = "range";
    fontSlider.min = "12";
    fontSlider.max = "16";
    fontSlider.step = "1";
    fontSlider.value = String(editorFontSize);
    fontSlider.addEventListener("input", () => {
      editorFontSize = Number(fontSlider.value);
      document.documentElement.style.setProperty("--editor-font-size", editorFontSize + "px");
      fontValue.textContent = editorFontSize + "px";
    });
    fontValue.textContent = editorFontSize + "px";
    fontSetting.append(fontSlider);

    const foldingSetting = document.createElement("label");
    const foldingToggle = document.createElement("input");
    foldingSetting.className = "drawer-setting";
    foldingToggle.type = "checkbox";
    foldingToggle.checked = constantFolding;
    foldingToggle.addEventListener("change", () => {
      constantFolding = foldingToggle.checked;
      store("romanc-constant-folding", constantFolding);
    });
    foldingSetting.append(foldingToggle, " Constant Folding");

    const themeButton = document.createElement("button");
    themeButton.textContent = document.documentElement.dataset.theme === "light" ? "Switch to dark theme" : "Switch to light theme";
    themeButton.addEventListener("click", () => {
      const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      applyTheme(theme);
      store("romanc-theme", theme);
      themeButton.textContent = theme === "light" ? "Switch to dark theme" : "Switch to light theme";
    });
    const themeSetting = document.createElement("label");
    themeSetting.className = "drawer-setting";
    themeSetting.textContent = "Theme";
    themeSetting.append(themeButton);

    const card = document.createElement("section");
    card.className = "drawer-card";
    card.append(fontSetting, foldingSetting, themeSetting);
    body.append(card);
  } else if (screen === "parsing-lab") {
    renderParsingLab(body);
    addDrawerExpandButton(body, screen, "Parsing Lab");
  } else {
    renderDfa(body);
    addDrawerExpandButton(body, screen, "DFA Visualizer");
  }
  drawer.hidden = false;
  for (const id of ["toggle-examples", "toggle-reference", "toggle-settings", "toggle-parsing-lab", "toggle-dfa"]) {
    $(id).setAttribute("aria-expanded", String(id === "toggle-" + screen));
  }
}

function toggleDrawer(screen) {
  const drawer = $("studio-drawer");
  const toggle = $("toggle-" + screen);
  if (!drawer.hidden && toggle.getAttribute("aria-expanded") === "true") {
    drawer.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    return;
  }
  renderDrawer(screen);
}

function literalOperand(node) {
  if (node.value === "sach" || node.value === "jhoot") return { kind: "literal", value: node.value === "sach" };
  if (node.value.startsWith('"')) return { kind: "literal", value: JSON.parse(node.value) };
  return { kind: "literal", value: Number(node.value) };
}

function displayOperand(operand) {
  return operand.kind === "literal" && typeof operand.value === "string"
    ? JSON.stringify(operand.value)
    : String(operand.value);
}

function generateIntermediateCode(ast) {
  if (ast.extended) return compileExtended(ast).instructions;
  const instructions = [];
  let temporary = 0;
  let label = 0;
  let names = new Map();
  const nextTemporary = () => {
    let name;
    do { name = "t" + ++temporary; } while (names.has(name));
    return name;
  };
  const nextLabel = () => "L" + ++label;
  const lowerExpression = (node) => {
    if (node.type === "Literal") return literalOperand(node);
    if (node.type === "Identifier") return { kind: "symbol", value: names.get(node.name) };
    if (node.type === "ParenthesizedExpression") return lowerExpression(node.children[0]);
    const [leftNode, rightNode] = node.children;
    const result = nextTemporary();
    instructions.push({
      type: "binary",
      result,
      operator: node.operator,
      left: lowerExpression(leftNode),
      right: lowerExpression(rightNode),
    });
    return { kind: "symbol", value: result };
  };
  const lowerStatements = (statements, scope = new Map(names)) => {
    const outer = names;
    names = scope;
    for (const statement of statements) {
      if (statement.type === "VariableDeclaration" || statement.type === "Assignment" || statement.type === "AssignmentStatement") {
        const [identifier, expression] = statement.children;
        const value = lowerExpression(expression);
        if (statement.type === "VariableDeclaration") {
          const name = identifier.name;
          names.set(name, names.has(name) ? name + "." + identifier.offset : name);
        }
        instructions.push({ type: "assign", target: names.get(identifier.name), value });
      } else if (statement.type === "OutputStatement" || statement.type === "PrintStatement") {
        instructions.push({ type: "param", value: lowerExpression(statement.children[0]) });
        instructions.push({ type: "call", name: "likho", count: 1 });
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const start = nextLabel(), end = nextLabel();
        const enclosing = names;
        names = new Map(names);
        if (init) lowerStatements([init], names);
        instructions.push({ type: "label", label: start });
        instructions.push({ type: "ifFalse", condition: lowerExpression(condition), label: end });
        lowerStatements(body.children);
        if (update) lowerStatements([update]);
        names = enclosing;
        instructions.push({ type: "goto", label: start }, { type: "label", label: end });
      } else if (statement.type === "IfStatement") {
        const [condition, consequent, alternate] = statement.children;
        const elseLabel = nextLabel();
        const endLabel = alternate ? nextLabel() : null;
        instructions.push({ type: "ifFalse", condition: lowerExpression(condition), label: elseLabel });
        lowerStatements(consequent.children);
        if (alternate) instructions.push({ type: "goto", label: endLabel });
        instructions.push({ type: "label", label: elseLabel });
        if (alternate) {
          lowerStatements(alternate.children);
          instructions.push({ type: "label", label: endLabel });
        }
      }
    }
    names = outer;
  };
  lowerStatements(ast.children);
  return instructions;
}

function renderIntermediateCode(instructions) {
  // TAC remains the executable intermediate stream used by optimization and code generation.
  return instructions.map((instruction) => {
    if (instruction.type === "binary") {
      return instruction.result + " = " + displayOperand(instruction.left) + " " + instruction.operator + " " + displayOperand(instruction.right);
    }
    if (instruction.type === "assign") return instruction.target + " = " + displayOperand(instruction.value);
    if (instruction.type === "param") return "param " + displayOperand(instruction.value);
    if (instruction.type === "call") return "call " + instruction.name + ", " + instruction.count;
    if (instruction.type === "ifFalse") return "ifFalse " + displayOperand(instruction.condition) + " goto " + instruction.label;
    if (instruction.type === "goto") return "goto " + instruction.label;
    if (instruction.type === "invoke") return instruction.result + " = call " + instruction.name + "(" + instruction.args.map(displayOperand).join(", ") + ")";
    if (instruction.type === "return") return "return " + displayOperand(instruction.value);
    if (instruction.type === "input") return "input " + instruction.target;
    if (instruction.type === "staticGuard") return "staticGuard " + instruction.target + " goto " + instruction.label;
    if (instruction.type === "halt") return "halt";
    return instruction.label + ":";
  }).join("\n") || "No instructions generated.";
}

const icgViewLabels = {
  postfix: "Postfix Notation",
  tac: "Three-Address Code",
  ast: "AST with Pointers",
  dag: "Directed Acyclic Graph",
  quad: "Quadruples", triple: "Triples", patch: "Backpatching",
  "parse-tree": "Parse Tree", annotated: "Annotated AST / SDD",
};

// Postfix writes operands before operators and emits branch targets as separate lines.
function generatePostfixNotation(ast) {
  if (ast.extended) return generateExtendedPostfix(generateIntermediateCode(ast));
  const lines = [];
  let label = 0;
  const nextLabel = () => "L" + ++label;
  const expression = (node) => {
    if (node.type === "Literal") return node.value;
    if (node.type === "Identifier") return node.name;
    if (node.type === "ParenthesizedExpression") return expression(node.children[0]);
    return expression(node.children[0]) + " " + expression(node.children[1]) + " " + node.operator;
  };
  const emit = (instruction) => lines.push({ line: lines.length + 1, instruction });
  const statements = (items) => {
    for (const statement of items) {
      if (statement.type === "VariableDeclaration" || statement.type === "Assignment") {
        const [identifier, value] = statement.children;
        emit(expression(value) + " " + identifier.name + " =");
      } else if (statement.type === "OutputStatement") {
        emit(expression(statement.children[0]) + " likho");
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const start = nextLabel(), end = nextLabel();
        if (init) statements([init]);
        emit(start + ":");
        emit("IF_FALSE " + expression(condition) + " GOTO " + end);
        statements(body.children);
        if (update) statements([update]);
        emit("GOTO " + start);
        emit(end + ":");
      } else if (statement.type === "IfStatement") {
        const [condition, consequent, alternate] = statement.children;
        const alternateLabel = nextLabel();
        const endLabel = alternate ? nextLabel() : alternateLabel;
        emit("IF_FALSE " + expression(condition) + " GOTO " + alternateLabel);
        statements(consequent.children);
        if (alternate) emit("GOTO " + endLabel);
        emit(alternateLabel + ":");
        if (alternate) {
          statements(alternate.children);
          emit(endLabel + ":");
        }
      }
    }
  };
  statements(ast.children);
  return lines;
}

function describeIcgAstNode(node) {
  if (node.type === "Identifier") return "Identifier: " + node.name;
  if (node.type === "Literal") return "Literal: " + node.value;
  if (node.type === "BinaryExpression") return "BinaryExpression: " + node.operator;
  return node.type;
}

function buildConcreteTree(tokens, grammar) {
  const table = new Map(Array.from(grammar.nonterminals, symbol => [symbol, new Map()]));
  for (const rule of grammar.rules) {
    const first = grammar.firstSequence(rule.rhs);
    const lookaheads = new Set(first.result);
    if (first.nullable) for (const token of grammar.follow.get(rule.lhs)) lookaheads.add(token);
    for (const token of lookaheads) table.get(rule.lhs).set(token, rule);
  }
  let position = 0;
  const expand = symbol => {
    if (!grammar.nonterminals.has(symbol)) {
      const token = tokens[position++];
      return { label: token?.value ?? symbol, children: [] };
    }
    const rule = table.get(symbol)?.get(parserTokenSymbol(tokens[position]));
    if (!rule) return { label: symbol, children: [] };
    return { label: symbol, children: rule.rhs.length ? rule.rhs.map(expand) : [{ label: "epsilon", children: [] }] };
  };
  return expand("Program");
}

// Resolve forward and backward branch targets using pending instruction lists.
function backpatchBranches(code) {
  const addresses = new Map(), pending = new Map(), rows = [], patched = code.map(i => ({ ...i }));
  const resolve = (index, label, address) => {
    patched[index].targetAddress = address;
    rows.push([String(index), label, String(address)]);
  };
  code.forEach((instruction, index) => {
    if (instruction.type === "label") {
      addresses.set(instruction.label, index);
      for (const jump of pending.get(instruction.label) ?? []) resolve(jump, instruction.label, index);
      pending.delete(instruction.label);
    } else if (["goto", "ifFalse", "staticGuard"].includes(instruction.type)) {
      if (addresses.has(instruction.label)) resolve(index, instruction.label, addresses.get(instruction.label));
      else pending.set(instruction.label, [...(pending.get(instruction.label) ?? []), index]);
    }
  });
  for (const [label, indices] of pending) for (const index of indices) rows.push([String(index), label, "Unresolved"]);
  rows.sort((a, b) => Number(a[0]) - Number(b[0]));
  return { code: patched, rows, unresolved: pending };
}

function buildExtraRepresentations(ast, code) {
  let next = 0;
  const attributes = new WeakMap(), environment = new Map();
  const synthesize = node => {
    if (node.type === "Literal") {
      const value = node.value.startsWith("'") ? node.value : literalOperand(node).value;
      attributes.set(node, "value=" + String(value)); return value;
    }
    if (node.type === "Identifier") {
      const value = environment.get(node.name);
      if (value !== undefined) attributes.set(node, "value=" + String(value));
      return value;
    }
    if (node.type === "ParenthesizedExpression") return synthesize(node.children[0]);
    if (node.type === "BinaryExpression") {
      const a = synthesize(node.children[0]), b = synthesize(node.children[1]);
      if (typeof a !== "number" || typeof b !== "number") return undefined;
      let value;
      switch (node.operator) {
        case "+": value = a + b; break; case "-": value = a - b; break;
        case "*": value = a * b; break; case "/": if (b !== 0) value = a / b; break;
        case "%": if (b !== 0) value = a % b; break; case "==": value = a === b; break;
        case "!=": value = a !== b; break; case "<": value = a < b; break;
        case ">": value = a > b; break; case "<=": value = a <= b; break; case ">=": value = a >= b; break;
      }
      if (value !== undefined) attributes.set(node, "value=" + String(value));
      return value;
    }
    if (node.type === "VariableDeclaration" || node.type === "Assignment") {
      const [id, expression] = node.children;
      const value = synthesize(expression);
      if (id.type === "Identifier") environment.set(id.name, value);
      return undefined;
    }
    if (["Loop", "DoLoop", "IfStatement", "SwitchStatement", "FunctionDefinition"].includes(node.type)) {
      const saved = new Map(environment);
      environment.clear();
      node.children.forEach(synthesize);
      environment.clear();
      // Control flow may modify any visible variable.
      for (const key of saved.keys()) environment.set(key, undefined);
      return undefined;
    }
    node.children.forEach(synthesize);
    return undefined;
  };
  synthesize(ast);
  const pointerTree = (node, annotated = false) => {
    const detail = node.name ?? node.operator ?? node.value ?? node.label ?? "";
    let label = annotated ? node.type + (detail !== "" ? " " + detail : "") : String(node.label);
    if (annotated && node.dataType) label += " [type=" + node.dataType + "]";
    if (annotated && attributes.has(node)) label += " [" + attributes.get(node) + "]";
    const children = node.children.map(child => pointerTree(child, annotated));
    return { id: "n" + ++next, label, children, edgeLabels: children.map((_, i) => annotated ? astEdgeLabel(node, i) ?? "child" : "") };
  };
  const quad = [], triple = [], references = new Map();
  const operand = value => value.kind === "symbol" && references.has(value.value)
    ? "(" + references.get(value.value) + ")" : displayOperand(value);
  code.forEach((i, index) => {
    let op = i.type, a = "", b = "", result = "", ta, tb;
    if (i.type === "binary") {
      op = i.operator; a = displayOperand(i.left); b = displayOperand(i.right); result = i.result;
      ta = operand(i.left); tb = operand(i.right);
      references.set(i.result, index);
    } else if (i.type === "assign") {
      op = "="; a = displayOperand(i.value); result = i.target;
      ta = i.target; tb = operand(i.value);
    } else if (i.type === "ifFalse") {
      op = "ifFalse"; a = displayOperand(i.condition); result = i.label;
      ta = operand(i.condition); tb = i.label;
    } else if (i.type === "goto" || i.type === "label") result = i.label;
    else if (i.type === "param" || i.type === "return") { a = displayOperand(i.value); ta = operand(i.value); }
    else if (i.type === "invoke") {
      a = i.name; b = i.args.map(displayOperand).join(", "); result = i.result;
      ta = i.name; tb = i.args.map(operand).join(", "); references.set(i.result, index);
    } else if (i.type === "call") { a = i.name; b = String(i.count); }
    else if (i.type === "input" || i.type === "staticGuard") { a = i.target; result = i.label ?? ""; }
    quad.push([String(index), op, a, b, result]);
    triple.push([String(index), op, ta ?? (a || result), tb ?? b]);
  });
  const patch = backpatchBranches(code).rows;
  return { quad, triple, patch, "parse-tree": pointerTree(ast.concreteTree ?? { label: "Program", children: [] }), annotated: pointerTree(ast, true) };
}

function astEdgeLabel(node, index) {
  if (node.type === "Loop") return ["condition", "body", "initializer", "update"][index];
  if (node.type === "IfStatement") return ["condition", "then", "else"][index] ?? "child";
  if (node.type === "VariableDeclaration") return index === 0 ? "name" : "value";
  if (node.type === "Assignment") return index === 0 ? "target" : "value";
  if (node.type === "OutputStatement") return "value";
  if (node.type === "BinaryExpression") return index === 0 ? "left" : "right";
  if (node.type === "Program" || node.type === "Block") return "statement";
  return "child";
}

// AST pointers use left/right for binary operands and child/next for ordered child lists.
function generatePointerAst(ast) {
  const nodes = [];
  let nextId = 0;
  const visit = (sourceNode) => {
    const node = {
      id: "n" + ++nextId,
      label: describeIcgAstNode(sourceNode),
      left: null,
      right: null,
      child: null,
      next: null,
      children: [],
      edgeLabels: [],
    };
    nodes.push(node);
    for (const [index, childSource] of sourceNode.children.entries()) {
      const child = visit(childSource);
      node.children.push(child);
      node.edgeLabels.push(astEdgeLabel(sourceNode, index));
    }
    if (sourceNode.type === "BinaryExpression") {
      node.left = node.children[0]?.id ?? null;
      node.right = node.children[1]?.id ?? null;
    } else if (node.children.length) {
      node.child = node.children[0].id;
      node.children.forEach((child, index) => {
        child.next = node.children[index + 1]?.id ?? null;
      });
    }
    return node;
  };
  const root = visit(ast);
  return { nodes, root };
}

// DAG interning reuses structurally identical expressions and accumulates attached labels.
function generateExpressionDag(ast) {
  if (ast.extended) return generateExtendedDag(generateIntermediateCode(ast));
  const nodes = [];
  const interned = new Map();
  const versions = new Map();
  let region = 0;
  const intern = (op, left = null, right = null) => {
    const key = JSON.stringify([op, left, right]);
    if (interned.has(key)) return interned.get(key);
    const node = { id: "d" + (nodes.length + 1), op, left, right, labels: [] };
    nodes.push(node);
    interned.set(key, node);
    return node;
  };
  const expression = (node) => {
    if (node.type === "Literal") return intern("const " + node.value);
    if (node.type === "Identifier") return intern("var " + node.name + "@" + region + "." + (versions.get(node.name) ?? 0));
    if (node.type === "ParenthesizedExpression") return expression(node.children[0]);
    const left = expression(node.children[0]);
    const right = expression(node.children[1]);
    return intern(node.operator, left.id, right.id);
  };
  const attach = (node, label) => {
    const root = expression(node);
    if (!root.labels.includes(label)) root.labels.push(label);
  };
  const restoreVersions = (snapshot) => {
    versions.clear();
    for (const [name, version] of snapshot) versions.set(name, version);
  };
  const statements = (items) => {
    for (const statement of items) {
      if (statement.type === "VariableDeclaration") {
        const [identifier, value] = statement.children;
        attach(value, identifier.name + " (declaration)");
        versions.set(identifier.name, (versions.get(identifier.name) ?? 0) + 1);
      } else if (statement.type === "Assignment") {
        const [identifier, value] = statement.children;
        attach(value, identifier.name + " (assignment)");
        versions.set(identifier.name, (versions.get(identifier.name) ?? 0) + 1);
      } else if (statement.type === "OutputStatement") {
        attach(statement.children[0], "likho");
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const incomingVersions = new Map(versions);
        region += 1;
        if (init) statements([init]);
        region += 1;
        attach(condition, init ? "har condition" : "jabtak condition");
        statements(body.children);
        if (update) statements([update]);
        restoreVersions(incomingVersions);
        region += 1;
      } else if (statement.type === "IfStatement") {
        const [condition, consequent, alternate] = statement.children;
        attach(condition, "agar condition");
        const incomingVersions = new Map(versions);
        region += 1;
        statements(consequent.children);
        restoreVersions(incomingVersions);
        region += 1;
        if (alternate) statements(alternate.children);
        restoreVersions(incomingVersions);
        region += 1;
      }
    }
  };
  statements(ast.children);
  return { nodes, roots: nodes.filter((node) => node.labels.length) };
}

function makeIcgSvgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function renderIcgNode(svg, node, x, y, secondary = "", shared = false) {
  const width = 190;
  const height = 54;
  const group = makeIcgSvgElement("g");
  const rect = makeIcgSvgElement("rect", {
    x, y, width, height, rx: 4, fill: "var(--panel)", stroke: "var(--accent)", "stroke-width": shared ? 2.5 : 1.5,
  });
  const title = makeIcgSvgElement("title");
  title.textContent = node.id + ": " + (node.label ?? node.op);
  const primary = makeIcgSvgElement("text", {
    x: x + width / 2, y: y + 22, "text-anchor": "middle", fill: "var(--text)", "font-size": 11, "font-weight": 600,
  });
  primary.textContent = node.id + " · " + (node.label ?? node.op);
  const detail = makeIcgSvgElement("text", {
    x: x + width / 2, y: y + 41, "text-anchor": "middle", fill: "var(--muted)", "font-size": 10,
  });
  detail.textContent = secondary;
  group.append(rect, title, primary, detail);
  svg.append(group);
  return { width, height };
}

function renderPointerAstSvg(root) {
  const gapX = 22;
  const gapY = 48;
  const nodeWidth = 190;
  const nodeHeight = 54;
  const layout = (node) => {
    const children = node.children.map(layout);
    const childrenWidth = children.reduce((sum, child) => sum + child.width, 0) + gapX * Math.max(0, children.length - 1);
    return { node, children, width: Math.max(nodeWidth, childrenWidth), x: 0, y: 0 };
  };
  const tree = layout(root);
  const place = (item, left, depth) => {
    item.x = left + (item.width - nodeWidth) / 2;
    item.y = 20 + depth * (nodeHeight + gapY);
    const childrenWidth = item.children.reduce((sum, child) => sum + child.width, 0) + gapX * Math.max(0, item.children.length - 1);
    let childLeft = left + (item.width - childrenWidth) / 2;
    for (const child of item.children) {
      place(child, childLeft, depth + 1);
      childLeft += child.width + gapX;
    }
  };
  place(tree, 20, 0);
  const items = [];
  const edges = [];
  const collect = (item) => {
    items.push(item);
    item.children.forEach((child, index) => {
      edges.push({ parent: item, child, label: item.node.edgeLabels[index] });
      collect(child);
    });
  };
  collect(tree);
  const height = Math.max(100, ...items.map((item) => item.y + nodeHeight + 20));
  const width = Math.max(360, tree.width + 40);
  const svg = makeIcgSvgElement("svg", { viewBox: "0 0 " + width + " " + height, width, height, role: "img", "aria-label": "Pointer-linked abstract syntax tree" });
  for (const { parent, child, label } of edges) {
    const x1 = parent.x + nodeWidth / 2;
    const y1 = parent.y + nodeHeight;
    const x2 = child.x + nodeWidth / 2;
    const y2 = child.y;
    svg.append(makeIcgSvgElement("line", { x1, y1, x2, y2, stroke: "var(--muted)", "stroke-width": 1.5 }));
    const edge = makeIcgSvgElement("text", { x: (x1 + x2) / 2, y: (y1 + y2) / 2, "text-anchor": "middle", fill: "var(--muted)", "font-size": 9 });
    edge.textContent = label;
    svg.append(edge);
  }
  for (const item of items) renderIcgNode(svg, item.node, item.x, item.y);
  return svg;
}

function renderDagSvg(dag) {
  if (!dag.nodes.length) return null;
  const nodeById = new Map(dag.nodes.map((node) => [node.id, node]));
  const ranks = new Map();
  const rankOf = (node) => {
    if (ranks.has(node.id)) return ranks.get(node.id);
    const children = [node.left, node.right].filter(Boolean).map((id) => rankOf(nodeById.get(id)));
    const rank = children.length ? Math.max(...children) + 1 : 0;
    ranks.set(node.id, rank);
    return rank;
  };
  dag.nodes.forEach(rankOf);
  const layers = new Map();
  for (const node of dag.nodes) {
    const rank = ranks.get(node.id);
    if (!layers.has(rank)) layers.set(rank, []);
    layers.get(rank).push(node);
  }
  const maxRank = Math.max(...layers.keys());
  const maxLayerSize = Math.max(...[...layers.values()].map((layer) => layer.length));
  const width = Math.max(360, maxLayerSize * 212 + 36);
  const height = (maxRank + 1) * 100 + 36;
  const positions = new Map();
  for (const [rank, layer] of layers) {
    const layerWidth = layer.length * 212 - 22;
    const startX = (width - layerWidth) / 2;
    layer.forEach((node, index) => positions.set(node.id, {
      x: startX + index * 212,
      y: 18 + (maxRank - rank) * 100,
    }));
  }
  const svg = makeIcgSvgElement("svg", { viewBox: "0 0 " + width + " " + height, width, height, role: "img", "aria-label": "Expression DAG with shared nodes" });
  const markerId = "icg-dag-arrow-" + (++renderDagSvg.markerNumber);
  const defs = makeIcgSvgElement("defs");
  const marker = makeIcgSvgElement("marker", { id: markerId, markerWidth: 8, markerHeight: 8, refX: 7, refY: 3, orient: "auto", markerUnits: "strokeWidth" });
  marker.append(makeIcgSvgElement("path", { d: "M0,0 L0,6 L7,3 z", fill: "var(--muted)" }));
  defs.append(marker);
  svg.append(defs);
  for (const node of dag.nodes) {
    for (const [pointer, childId] of [["left", node.left], ["right", node.right]]) {
      if (!childId) continue;
      const from = positions.get(node.id);
      const to = positions.get(childId);
      const offset = node.left === node.right ? pointer === "left" ? -12 : 12 : 0;
      const startX = from.x + 95;
      const startY = from.y + 54;
      const endX = to.x + 95;
      const endY = to.y;
      const curve = "M" + startX + " " + startY + " C" + (startX + offset) + " " + (startY + 28) + " " + (endX + offset) + " " + (endY - 28) + " " + endX + " " + endY;
      svg.append(makeIcgSvgElement("path", {
        d: curve, fill: "none", stroke: "var(--muted)", "stroke-width": 1.5, "marker-end": "url(#" + markerId + ")",
      }));
      const label = makeIcgSvgElement("text", { x: (startX + endX) / 2 + offset, y: (startY + endY) / 2, "text-anchor": "middle", fill: "var(--muted)", "font-size": 9 });
      label.textContent = pointer;
      svg.append(label);
    }
  }
  const incoming = new Map();
  for (const node of dag.nodes) {
    for (const childId of [node.left, node.right]) {
      if (childId) incoming.set(childId, (incoming.get(childId) ?? 0) + 1);
    }
  }
  for (const node of dag.nodes) {
    const position = positions.get(node.id);
    const shared = (incoming.get(node.id) ?? 0) > 1 || node.labels.length > 1;
    const detail = node.labels.join(", ") || (shared ? "shared node" : "operand");
    renderIcgNode(svg, { ...node, label: node.op }, position.x, position.y, detail, shared);
  }
  return svg;
}
renderDagSvg.markerNumber = 0;

function isValidDag(dag) {
  if (!dag?.nodes?.length) return false;
  const hasExpression = dag.nodes.some((node) => node.left !== null || node.right !== null);
  if (!hasExpression) return false;
  const incoming = new Map();
  for (const node of dag.nodes) {
    for (const childId of [node.left, node.right]) {
      if (!childId) continue;
      incoming.set(childId, (incoming.get(childId) ?? 0) + 1);
    }
  }
  return [...incoming.values()].some((count) => count > 1) || dag.nodes.some((node) => node.labels.length > 1);
}

function renderIcgRepresentation(target, view) {
  const section = document.createElement("section");
  const heading = document.createElement("h2");
  const description = document.createElement("p");
  section.className = "icg-view";
  heading.textContent = icgViewLabels[view];
  description.className = "icg-description";
  const showPlaceholder = () => {
    const message = document.createElement("p");
    message.className = "icg-placeholder";
    message.textContent = "Compile a verified program to generate this representation.";
    section.append(message);
  };
  if (["quad", "triple", "patch", "parse-tree", "annotated"].includes(view)) {
    section.append(heading, description);
    description.textContent = "Derived from the last compiled program.";
    if (!extraRepresentations) showPlaceholder();
    else if (view === "parse-tree" || view === "annotated") {
      const graph = document.createElement("div");
      graph.className = "icg-graph";
      graph.append(renderPointerAstSvg(extraRepresentations[view]));
      section.append(graph);
    } else {
      const headers = view === "quad" ? ["#", "Operator", "Arg 1", "Arg 2", "Result"] :
        view === "triple" ? ["#", "Operator", "Arg 1", "Arg 2"] : ["Instruction", "Pending target", "Resolved address"];
      section.append(makeLabTable(headers, extraRepresentations[view]));
    }
  } else if (view === "postfix") {
    description.textContent = "Operands come first; operators follow. Conditional branches are shown as explicit jumps and labels.";
    section.append(heading, description);
    if (icgRepresentations.postfix === null) showPlaceholder();
    else {
      const rows = icgRepresentations.postfix.map(({ line, instruction }) => [String(line), instruction]);
      const table = makeLabTable(["Line", "Postfix instruction"], rows.length ? rows : [["-", "No statements generated."]]);
      table.classList.add("icg-table");
      section.append(table);
    }
  } else if (view === "tac") {
    description.textContent = "Three-address instructions remain the input to the existing optimizer and target-code generator.";
    section.append(heading, description);
    if (icgRepresentations.tac === null) showPlaceholder();
    else {
      const lines = icgRepresentations.tac.split("\n");
      const table = makeLabTable(["Line", "Instruction"], lines.map((line, index) => [String(index + 1), line]));
      table.classList.add("icg-table");
      section.append(table);
    }
  } else if (view === "ast") {
    description.textContent = "Binary operands use left/right pointers; ordered statement children use child/next pointers.";
    section.append(heading, description);
    if (!icgRepresentations.ast) showPlaceholder();
    else {
      const toolbar = document.createElement("div");
      toolbar.className = "icg-graph-toolbar";
      const fitButton = document.createElement("button");
      fitButton.type = "button";
      fitButton.textContent = "Fit to Screen";
      fitButton.setAttribute("aria-pressed", "true");
      const graph = document.createElement("div");
      graph.className = "icg-graph icg-ast-fit";
      fitButton.addEventListener("click", () => {
        const fitted = graph.classList.toggle("icg-ast-fit");
        fitButton.setAttribute("aria-pressed", String(fitted));
      });
      toolbar.append(fitButton);
      graph.append(renderPointerAstSvg(icgRepresentations.ast.root));
      section.append(toolbar, graph);
    }
  } else {
    description.textContent = "Identical expression nodes are interned once; highlighted nodes show shared sub-expressions.";
    section.append(heading, description);
    if (!icgRepresentations.dag) showPlaceholder();
    else if (!isValidDag(icgRepresentations.dag)) {
      const note = document.createElement("p");
      note.className = "icg-placeholder icg-dag-empty";
      note.textContent = "No DAG generated because there are no repeated/shared sub-expressions in this code (no repetition found).";
      section.append(note);
    } else {
      const rows = icgRepresentations.dag.nodes.map((node) => [node.id, node.op, node.left ?? "-", node.right ?? "-", node.labels.join(", ") || "-"]);
      const table = makeLabTable(["Node ID", "Op", "Left", "Right", "Attached labels / variables"], rows);
      table.classList.add("icg-table");
      const graph = document.createElement("div");
      graph.className = "icg-graph";
      graph.append(renderDagSvg(icgRepresentations.dag));
      section.append(table, graph);
    }
  }
  target.replaceChildren(section);
}

function renderIcgView() {
  for (const button of $("icg-subtabs").querySelectorAll("[data-icg-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.icgView === activeIcgView));
  }
  renderIcgRepresentation($("icg-view-content"), activeIcgView);
}

function analyzeControlFlow(instructions) {
  const leaders = new Set(instructions.length ? [0] : []);
  const labels = new Map();
  instructions.forEach((instruction, index) => {
    if (instruction.type === "label") { labels.set(instruction.label, index); leaders.add(index); }
    if (["goto", "ifFalse", "staticGuard", "halt", "return"].includes(instruction.type) && index + 1 < instructions.length) leaders.add(index + 1);
  });
  for (const instruction of instructions) {
    if (["goto", "ifFalse", "staticGuard"].includes(instruction.type) && !labels.has(instruction.label)) throw new Error("Unknown jump target " + instruction.label);
  }
  const starts = [...leaders].sort((a, b) => a - b);
  const blocks = starts.map((start, index) => ({ id: "B" + (index + 1), start, end: (starts[index + 1] ?? instructions.length) - 1, successors: [], predecessors: [] }));
  const blockAt = new Map(blocks.map(block => [block.start, block]));
  blocks.forEach((block, index) => {
    const last = instructions[block.end];
    const add = target => {
      if (!target || block.successors.includes(target.id)) return;
      block.successors.push(target.id);
      target.predecessors.push(block.id);
    };
    if (["goto", "ifFalse", "staticGuard"].includes(last.type)) add(blockAt.get(labels.get(last.label)));
    if (!["goto", "halt", "return"].includes(last.type)) add(blocks[index + 1]);
  });
  const byId = new Map(blocks.map(block => [block.id, block]));
  const reachable = new Set();
  const visit = id => { if (reachable.has(id)) return; reachable.add(id); byId.get(id).successors.forEach(visit); };
  if (blocks.length) visit(blocks[0].id);
  const dominators = new Map(blocks.map(block => [block.id, new Set(block === blocks[0] ? [block.id] : reachable)]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const block of blocks.slice(1).filter(b => reachable.has(b.id))) {
      const predecessors = block.predecessors.filter(id => reachable.has(id));
      const next = new Set([block.id, ...[...reachable].filter(id => predecessors.length && predecessors.every(p => dominators.get(p).has(id)))]);
      if ([...next].some(id => !dominators.get(block.id).has(id)) || next.size !== dominators.get(block.id).size) { dominators.set(block.id, next); changed = true; }
    }
  }
  const backEdges = [];
  const loops = [];
  for (const block of blocks.filter(b => reachable.has(b.id))) for (const target of block.successors) {
    if (!dominators.get(block.id).has(target)) continue;
    backEdges.push([block.id, target]);
    const members = new Set([target, block.id]);
    const pending = block.id === target ? [] : [block.id];
    while (pending.length) for (const pred of byId.get(pending.pop()).predecessors) {
      if (!reachable.has(pred) || members.has(pred)) continue;
      members.add(pred); pending.push(pred);
    }
    loops.push({ header: target, latch: block.id, blocks: [...members] });
  }
  const colors = new Map();
  const cycleEdges = [];
  const detect = id => {
    colors.set(id, 1);
    for (const next of byId.get(id).successors) {
      if (colors.get(next) === 1) cycleEdges.push([id, next]);
      else if (!colors.has(next)) detect(next);
    }
    colors.set(id, 2);
  };
  for (const block of blocks) if (!colors.has(block.id)) detect(block.id);
  return { blocks, reachable, dominators, backEdges, loops, cycleEdges };
}

function renderControlFlow(instructions) {
  const flow = analyzeControlFlow(instructions);
  const content = document.createElement("div");
  content.append(makeLabSection("Leaders", makeLabTable(["Instruction", "Reason"], flow.blocks.map(b => [String(b.start + 1), b.start === 0 ? "Entry" : instructions[b.start].type === "label" ? "Jump target" : "After branch"]))));
  content.append(makeLabSection("Basic blocks", makeLabTable(["Block", "Instructions", "Predecessors", "Successors"], flow.blocks.map(b => [b.id, (b.start + 1) + "–" + (b.end + 1), b.predecessors.join(", ") || "—", b.successors.join(", ") || "—"]))));
  content.append(makeLabSection("Control-flow graph (CFG / PFG)", makeLabTable(["Block", "Outgoing edges"], flow.blocks.map(b => [b.id, b.successors.join(", ") || "Exit"]))));
  if (flow.blocks.length) {
    const width = 240 + flow.blocks.length * 14;
    const height = flow.blocks.length * 88 + 20;
    const svg = makeIcgSvgElement("svg", { viewBox: "0 0 " + width + " " + height, width, height, role: "img", "aria-label": "Control-flow graph" });
    const markerId = "flow-arrow-" + (++renderDagSvg.markerNumber);
    const defs = makeIcgSvgElement("defs");
    const marker = makeIcgSvgElement("marker", { id: markerId, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: "auto" });
    marker.append(makeIcgSvgElement("path", { d: "M0 0 L8 4 L0 8 Z", fill: "var(--accent)" }));
    defs.append(marker); svg.append(defs);
    const positions = new Map(flow.blocks.map((b, index) => [b.id, 12 + index * 88]));
    let lane = 0;
    for (const block of flow.blocks) for (const target of block.successors) {
      const y = positions.get(block.id), end = positions.get(target);
      const x = 210 + (lane++ % flow.blocks.length) * 14;
      const d = end === y + 88 ? "M100 " + (y + 48) + " V" + end :
        "M190 " + (y + 24) + " H" + x + " V" + (end + 24) + " H190";
      svg.append(makeIcgSvgElement("path", { d, fill: "none", stroke: "var(--accent)", "stroke-width": 1.5, "marker-end": "url(#" + markerId + ")" }));
    }
    for (const block of flow.blocks) {
      const y = positions.get(block.id);
      svg.append(makeIcgSvgElement("rect", { x: 10, y, width: 180, height: 48, rx: 5, fill: "var(--panel)", stroke: "var(--accent)" }));
      const label = makeIcgSvgElement("text", { x: 100, y: y + 28, "text-anchor": "middle", fill: "var(--text)", "font-size": 13 });
      label.textContent = block.id + " (" + (block.start + 1) + "-" + (block.end + 1) + ")"; svg.append(label);
    }
    const graph = document.createElement("div"); graph.className = "icg-graph"; graph.append(svg);
    content.append(makeLabSection("Control-flow graph", graph));
  }
  content.append(makeLabSection("Control-flow analysis", makeLabTable(["Analysis", "Result"], [
    ["Cycles", flow.cycleEdges.map(e => e.join(" → ")).join(", ") || "None"],
    ["Natural loops", flow.loops.map(l => "Header " + l.header + ", latch " + l.latch + ", blocks " + l.blocks.join(", ")).join(" | ") || "None"],
    ["Dominators", flow.blocks.filter(b => flow.reachable.has(b.id)).map(b => b.id + ": " + [...flow.dominators.get(b.id)].join(", ")).join(" | ") || "None"],
  ])));
  return content;
}

function hoistLoopInvariants(instructions) {
  const code = instructions.map(i => ({ ...i }));
  let moved = true;
  while (moved) {
    moved = false;
    const flow = analyzeControlFlow(code);
    const definitions = new Map();
    code.forEach((i, index) => {
      const name = i.type === "binary" ? i.result : i.type === "assign" || i.type === "input" ? i.target : i.type === "invoke" ? i.result : null;
      if (name) definitions.set(name, [...(definitions.get(name) ?? []), index]);
    });
    for (const loop of flow.loops) {
      const header = flow.blocks.find(b => b.id === loop.header);
      const outside = header.predecessors.filter(p => !loop.blocks.includes(p));
      if (outside.length !== 1 || header.start === 0) continue;
      const pre = flow.blocks.find(b => b.id === outside[0]);
      if (pre.end !== header.start - 1 || ["goto", "ifFalse", "staticGuard"].includes(code[pre.end].type)) continue;
      const members = flow.blocks.filter(b => loop.blocks.includes(b.id));
      if (members.some(b => code.slice(b.start, b.end + 1).some(i => ["invoke", "input", "staticGuard"].includes(i.type)))) continue;
      for (const block of members) {
        for (let index = block.start; index <= block.end; index++) {
          const i = code[index];
          if (i.type !== "binary" || !["+", "-", "*", "==", "!=", "<", ">", "<=", ">="].includes(i.operator) || definitions.get(i.result)?.length !== 1) continue;
          const invariant = operand => {
            if (operand.kind === "literal") return true;
            const defs = definitions.get(operand.value);
            if (defs?.length !== 1 || defs[0] >= header.start) return false;
            const origin = flow.blocks.find(b => b.start <= defs[0] && b.end >= defs[0]);
            return flow.dominators.get(pre.id)?.has(origin.id);
          };
          if (!invariant(i.left) || !invariant(i.right)) continue;
          code.splice(index, 1);
          code.splice(header.start, 0, i);
          moved = true;
          break;
        }
        if (moved) break;
      }
      if (moved) break;
    }
  }
  return code;
}

function optimizeIntermediateCode(instructions) {
  return hoistLoopInvariants(optimizeLocalConstants(instructions));
}

function optimizeLocalConstants(instructions) {
  const knownValues = new Map();
  const resolve = (operand) => {
    let value = operand;
    const seen = new Set();
    while (value.kind === "symbol" && knownValues.has(value.value) && !seen.has(value.value)) {
      seen.add(value.value);
      value = knownValues.get(value.value);
    }
    return value;
  };
  const fold = (operator, left, right) => {
    if (left.kind !== "literal" || right.kind !== "literal" || typeof left.value !== "number" || typeof right.value !== "number") return null;
    switch (operator) {
      case "+": return left.value + right.value;
      case "-": return left.value - right.value;
      case "*": return left.value * right.value;
      case "/": return right.value === 0 ? null : left.value / right.value;
      case "%": return right.value === 0 ? null : left.value % right.value;
      case "==": return left.value === right.value;
      case "!=": return left.value !== right.value;
      case "<": return left.value < right.value;
      case ">": return left.value > right.value;
      case "<=": return left.value <= right.value;
      case ">=": return left.value >= right.value;
      default: return null;
    }
  };
  return instructions.map((instruction) => {
    if (instruction.type === "binary") {
      const left = resolve(instruction.left);
      const right = resolve(instruction.right);
      let folded = constantFolding ? fold(instruction.operator, left, right) : null;
      if (folded !== null && instruction.integral && instruction.operator === "/") folded = Math.trunc(folded);
      if (folded !== null) {
        const value = { kind: "literal", value: folded };
        knownValues.set(instruction.result, value);
        return { type: "assign", target: instruction.result, value };
      }
      knownValues.delete(instruction.result);
      return { ...instruction, left, right };
    }
    if (instruction.type === "assign") {
      const value = resolve(instruction.value);
      let known = value;
      if (value.kind === "literal" && instruction.dataType) {
        let converted = value.value;
        if (instruction.dataType === "mantiqi") converted = Boolean(converted);
        else if (["adad", "chhota", "lamba", "nishandar", "benishan", "harf"].includes(instruction.dataType)) {
          converted = Math.trunc(Number(converted));
          if (instruction.unsigned) converted = converted >>> 0;
        }
        known = { kind: "literal", value: converted };
      }
      knownValues.set(instruction.target, known.kind === "literal" ? known : { kind: "symbol", value: instruction.target });
      return { ...instruction, value };
    }
    if (instruction.type === "param") return { ...instruction, value: resolve(instruction.value) };
    if (instruction.type === "ifFalse") {
      const result = { ...instruction, condition: resolve(instruction.condition) };
      knownValues.clear();
      return result;
    }
    if (["goto", "label", "invoke", "return", "halt", "input", "staticGuard"].includes(instruction.type)) {
      knownValues.clear();
    }
    return instruction;
  });
}

function generateAssembly(instructions) {
  const comparisons = new Map();
  const comparisonSets = { "==": "EQ", "!=": "NE", "<": "LT", ">": "GT", "<=": "LE", ">=": "GE" };
  const falseJumps = { "==": "JNE", "!=": "JE", "<": "JGE", ">": "JLE", "<=": "JGT", ">=": "JLT" };
  const arithmetic = { "+": "ADD", "-": "SUB", "*": "MUL", "/": "DIV", "%": "MOD" };
  const output = [];
  for (const instruction of instructions) {
    if (instruction.type === "binary" && Object.hasOwn(comparisonSets, instruction.operator)) {
      comparisons.set(instruction.result, instruction);
      output.push("CMP " + displayOperand(instruction.left) + ", " + displayOperand(instruction.right));
      output.push("SET" + comparisonSets[instruction.operator] + " " + instruction.result);
    } else if (instruction.type === "binary") {
      output.push(arithmetic[instruction.operator] + " " + instruction.result + ", " + displayOperand(instruction.left) + ", " + displayOperand(instruction.right));
    } else if (instruction.type === "assign") {
      output.push("MOV " + instruction.target + ", " + displayOperand(instruction.value));
    } else if (instruction.type === "param") {
      output.push("PARAM " + displayOperand(instruction.value));
    } else if (instruction.type === "call") {
      output.push("OUT");
    } else if (instruction.type === "ifFalse") {
      const comparison = instruction.condition.kind === "symbol" ? comparisons.get(instruction.condition.value) : null;
      if (comparison) {
        output.push("CMP " + displayOperand(comparison.left) + ", " + displayOperand(comparison.right));
        output.push(falseJumps[comparison.operator] + " " + instruction.label);
      } else {
        output.push("CMP " + displayOperand(instruction.condition) + ", 0");
        output.push("JE " + instruction.label);
      }
    } else if (instruction.type === "goto") {
      output.push("JMP " + instruction.label);
    } else if (instruction.type === "invoke") {
      output.push("CALL " + instruction.name + ", " + instruction.args.map(displayOperand).join(", ") + " -> " + instruction.result);
    } else if (instruction.type === "return") {
      output.push("RET " + displayOperand(instruction.value));
    } else if (instruction.type === "input") {
      output.push("IN " + instruction.target);
    } else if (instruction.type === "staticGuard") {
      output.push("STATIC_GUARD " + instruction.target + ", " + instruction.label);
    } else if (instruction.type === "halt") {
      output.push("HALT");
    } else {
      output.push(instruction.label + ":");
    }
  }
  return output.join("\n") || "No target instructions generated.";
}

function compileProgram() {
  if (!verifiedAst) return;
  extendedInputReady = false;
  try {
    debugState = buildDebugTrace(verifiedAst);
  } catch (error) {
    debugState = { steps: [], error: error.message };
  }
  const intermediate = generateIntermediateCode(verifiedAst);
  optimizationFlow = intermediate;
  extraRepresentations = buildExtraRepresentations(verifiedAst, intermediate);
  const optimized = optimizeIntermediateCode(intermediate);
  icgRepresentations = {
    postfix: generatePostfixNotation(verifiedAst),
    tac: renderIntermediateCode(intermediate),
    ast: generatePointerAst(verifiedAst),
    dag: generateExpressionDag(verifiedAst),
  };
  panels.intermediate = icgRepresentations.tac;
  panels.optimized = renderIntermediateCode(optimized);
  panels.assembly = generateAssembly(optimized);
  $("icg-status").textContent = "Generated";
  $("icg-status").dataset.state = "complete";
  $("opt-status").textContent = "Optimized";
  $("opt-status").dataset.state = "complete";
  $("target-status").textContent = "Generated";
  $("target-status").dataset.state = "complete";
  $("pipeline-status").textContent = "Compiled";
  $("pipeline-status").dataset.state = "complete";
  $("run").disabled = false;
  $("step").disabled = Boolean(debugState.error);
  renderIcgView();
  switchTab("intermediate");
}

function buildDebugTrace(ast) {
  if (ast.extended) return runExtended(compileExtended(ast));
  const state = { steps: [], index: 0, env: {}, output: [] };
  const globalScope = { parent: null, values: Object.create(null) };
  const findScope = (scope, name) => {
    for (let current = scope; current; current = current.parent) {
      if (Object.hasOwn(current.values, name)) return current;
    }
    throw new Error('Variable "' + name + '" is not available while stepping.');
  };
  const visibleValues = (scope) => {
    const chain = [];
    for (let current = scope; current; current = current.parent) chain.unshift(current.values);
    return Object.fromEntries(chain.flatMap((values) => Object.entries(values)));
  };
  const evaluate = (node, scope) => {
    if (node.type === "Literal") return literalOperand(node).value;
    if (node.type === "Identifier") return findScope(scope, node.name).values[node.name];
    if (node.type === "ParenthesizedExpression") return evaluate(node.children[0], scope);
    const [leftNode, rightNode] = node.children;
    const left = evaluate(leftNode, scope);
    const right = evaluate(rightNode, scope);
    switch (node.operator) {
      case "+": return left + right;
      case "-": return left - right;
      case "*": return left * right;
      case "/": return left / right;
      case "%": return left % right;
      case "==": return left === right;
      case "!=": return left !== right;
      case "<": return left < right;
      case ">": return left > right;
      case "<=": return left <= right;
      case ">=": return left >= right;
      default: throw new Error("Unsupported operator " + node.operator);
    }
  };
  const record = (label, scope, output = null) => {
    if (state.steps.length >= 20000) throw new RangeError("Execution stopped after 20,000 steps. Check loop conditions and updates.");
    state.steps.push({ label, env: visibleValues(scope), output });
  };
  const execute = (statements, scope) => {
    for (const statement of statements) {
      if (statement.type === "VariableDeclaration") {
        const [identifier, initializer] = statement.children;
        const value = evaluate(initializer, scope);
        scope.values[identifier.name] = value;
        record(statement.dataType + " " + identifier.name + " = " + String(value), scope);
      } else if (statement.type === "Assignment" || statement.type === "AssignmentStatement") {
        const [identifier, expression] = statement.children;
        const value = evaluate(expression, scope);
        findScope(scope, identifier.name).values[identifier.name] = value;
        record(identifier.name + " = " + String(value), scope);
      } else if (statement.type === "OutputStatement" || statement.type === "PrintStatement") {
        const value = String(evaluate(statement.children[0], scope));
        record("likho(" + value + ")", scope, value);
      } else if (statement.type === "Loop") {
        const [condition, body, init, update] = statement.children;
        const loop = { parent: scope, values: Object.create(null) };
        if (init) execute([init], loop);
        while (true) {
          const result = Boolean(evaluate(condition, loop));
          record((init ? "har" : "jabtak") + " (...) -> " + result, loop);
          if (!result) break;
          execute(body.children, { parent: loop, values: Object.create(null) });
          if (update) execute([update], loop);
        }
      } else if (statement.type === "IfStatement") {
        const [condition, consequent, alternate] = statement.children;
        const result = Boolean(evaluate(condition, scope));
        record("agar (...) -> " + (result ? "true" : "false"), scope);
        const branch = result ? consequent : alternate;
        if (branch) execute(branch.children, { parent: scope, values: Object.create(null) });
      }
    }
  };
  execute(ast.children, globalScope);
  return state;
}

function prepareExtendedInput() {
  if (!verifiedAst?.extended || extendedInputReady) return true;
  try {
    debugState = runExtended(compileExtended(verifiedAst), type => {
      const value = window.prompt("parho — enter " + type);
      if (value === null) throw new Error("Input cancelled.");
      return value;
    });
    extendedInputReady = true;
    return true;
  } catch (error) {
    panels.terminal = error.message;
    switchTab("terminal");
    return false;
  }
}

function stepProgram() {
  if (!prepareExtendedInput()) return;
  if (!debugState.steps.length) {
    panels.terminal = "No executable statements to step through.";
    switchTab("terminal");
    return;
  }
  if (debugState.index >= debugState.steps.length) {
    debugState = { steps: debugState.steps, index: 0, env: {}, output: [] };
  }
  const step = debugState.steps[debugState.index];
  const stepNumber = debugState.index + 1;
  debugState.index += 1;
  debugState.env = { ...step.env };
  if (step.output !== null) debugState.output.push(step.output);
  const variables = Object.entries(debugState.env)
    .map(([name, value]) => name + " = " + String(value))
    .join(", ") || "(none)";
  panels.terminal = "Step " + stepNumber + " of " + debugState.steps.length + ": " + step.label +
    "\nVariables: " + variables +
    "\nOutput:\n" + (debugState.output.length ? debugState.output.join("\n") : "(none)");
  switchTab("terminal");
  if (debugState.index === debugState.steps.length) {
    debugState = { steps: debugState.steps, index: 0, env: {}, output: [] };
  }
}

function runProgram() {
  if (!verifiedAst) return;
  if (!prepareExtendedInput()) return;
  if (debugState.error) {
    panels.terminal = debugState.error;
    switchTab("terminal");
    return;
  }
  const outputs = debugState.steps.filter(step => step.output !== null).map(step => step.output);
  panels.terminal = "> Running " + activeFile + "...\n" +
    (outputs.length ? outputs.join("\n") + "\n" : "") +
    "[Process exited with code 0]";
  switchTab("terminal");
  $("status-analysis").textContent = "Executed";
}

for (const [id, label] of tabs) {
  const button = document.createElement("button");
  button.id = "tab-" + id;
  button.setAttribute("role", "tab");
  button.setAttribute("aria-controls", "console-content");
  button.textContent = label;
  button.addEventListener("click", () => switchTab(id));
  $("console-tabs").append(button);
}
$("console-tabs").append($("expand-screen"));
$("icg-subtabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-icg-view]");
  if (!button) return;
  activeIcgView = button.dataset.icgView;
  renderIcgView();
});
$("console-tabs").addEventListener("keydown", (event) => {
  const index = tabs.findIndex(([id]) => id === activeTab);
  const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
  if (!Object.hasOwn(targets, event.key)) return;
  event.preventDefault();
  const [id] = tabs[(targets[event.key] + tabs.length) % tabs.length];
  switchTab(id);
  $("tab-" + id).focus();
});
for (const [index, [label, tab]] of phases.entries()) {
  const card = document.createElement("article");
  const header = document.createElement("header");
  const badge = document.createElement("span");
  const metric = document.createElement("small");
  const details = document.createElement("button");
  card.className = "phase";
  badge.className = "badge";
  badge.textContent = index < 3 ? "Pending" : "Unavailable";
  if (index === 0) badge.id = "lexical-status";
  if (index === 1) badge.id = "syntax-status";
  if (index === 2) badge.id = "semantic-status";
  if (index === 3) badge.id = "icg-status";
  if (index === 4) badge.id = "opt-status";
  if (index === 5) badge.id = "target-status";
  if (index === 1) {
    metric.id = "syntax-metrics";
    metric.className = "phase-metrics";
  }
  details.textContent = "View details";
  details.setAttribute("aria-label", "View " + label + " details");
  details.addEventListener("click", () => {
    openStudioScreen(tab, label);
  });
  header.append(label, badge);
  card.append(header);
  if (index === 1) card.append(metric);
  card.append(details);
  $("phases").append(card);
}

for (const id of ["explorer", "pipeline"]) {
  const toggle = $("toggle-" + id);
  const panel = $(id);
  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }
  setOpen(!matchMedia("(max-width: 650px)").matches);
  toggle.addEventListener("click", () => setOpen(panel.hidden));
}

const consoleResizer = $("console-resizer");
const workbench = document.querySelector(".workbench");
let resizeStart = null;
consoleResizer.addEventListener("pointerdown", (event) => {
  resizeStart = { y: event.clientY, height: $("console-content").parentElement.getBoundingClientRect().height };
  consoleResizer.setPointerCapture(event.pointerId);
});
consoleResizer.addEventListener("pointermove", (event) => {
  if (!resizeStart) return;
  const maxHeight = window.innerHeight * 0.75;
  const height = Math.min(maxHeight, Math.max(110, resizeStart.height + resizeStart.y - event.clientY));
  workbench.style.setProperty("--console-height", height + "px");
});
const stopResizing = () => { resizeStart = null; };
consoleResizer.addEventListener("pointerup", stopResizing);
consoleResizer.addEventListener("pointercancel", stopResizing);
consoleResizer.addEventListener("dblclick", () => {
  const compact = 180;
  const expanded = window.innerHeight * 0.55;
  const current = $("console-content").parentElement.getBoundingClientRect().height;
  workbench.style.setProperty("--console-height", Math.abs(current - compact) < Math.abs(current - expanded) ? expanded + "px" : compact + "px");
});

function updateCppButton() {
  $("cpp-comments").textContent = "Auto C++ " + (autoCpp ? "on" : "off");
  $("cpp-comments").setAttribute("aria-pressed", String(autoCpp));
}
updateCppButton();
$("cpp-comments").addEventListener("click", () => {
  autoCpp = !autoCpp;
  store("romanc-auto-cpp", autoCpp);
  updateCppButton();
  renderSource();
  source.focus();
});

source.addEventListener("copy", event => {
  if (!autoCpp || !activeFile.endsWith(".rc") || !event.clipboardData) return;
  if (source.selectionStart !== 0 || source.selectionEnd !== source.value.length) return;
  event.clipboardData.setData("text/plain", editorText());
  event.preventDefault();
});

source.addEventListener("input", () => {
  files.set(activeFile, source.value);
  renderSource();
  resetAnalysis();
  saveFiles();
});
source.addEventListener("scroll", syncScroll);
source.addEventListener("selectionchange", updateCursor);
$("new-file").addEventListener("click", () => addFile("untitled.rc", ""));
$("open-file").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    addFile(file.name, await file.text());
  } catch {
    $("status-analysis").textContent = "Could not open " + file.name;
  }
});
$("download").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([editorText()], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = activeFile;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("analyze").addEventListener("click", analyze);
$("compile").addEventListener("click", compileProgram);
$("run").addEventListener("click", runProgram);
$("step").addEventListener("click", stepProgram);
$("toggle-examples").addEventListener("click", () => toggleDrawer("examples"));
$("toggle-reference").addEventListener("click", () => toggleDrawer("reference"));
$("toggle-settings").addEventListener("click", () => toggleDrawer("settings"));
$("toggle-parsing-lab").addEventListener("click", () => toggleDrawer("parsing-lab"));
$("toggle-dfa").addEventListener("click", () => toggleDrawer("dfa"));
$("expand-screen").addEventListener("click", () => {
  const current = tabs.find(([id]) => id === activeTab);
  openStudioScreen(activeTab, current?.[1] ?? "Output");
});
$("screen-modal-close").addEventListener("click", closeStudioScreen);
$("screen-modal").addEventListener("click", (event) => {
  if (event.target === $("screen-modal")) closeStudioScreen();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("screen-modal").hidden) closeStudioScreen();
});
$("show-problems").addEventListener("click", () => {
  switchTab("problems");
  $("tab-problems").focus();
});
function updateParser() {
  $("status-parser").textContent = "Parser: " + $("parser").value;
}
$("parser").addEventListener("change", () => {
  updateParser();
  if (activeFile.endsWith(".rc")) analyze();
  if (!$("studio-drawer").hidden && $("drawer-title").textContent === "Parsing Lab") renderDrawer("parsing-lab");
  if (modalScreen) {
    const title = $("screen-modal-title").textContent;
    openStudioScreen(modalScreen, title);
  }
});

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme").textContent = theme === "light" ? "Dark theme" : "Light theme";
}
applyTheme(readStorage("romanc-theme", "dark"));
$("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(theme);
  store("romanc-theme", theme);
});
updateParser();
openFile(activeFile);
