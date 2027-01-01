const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const app = fs.readFileSync(__dirname + "/app.js", "utf8");
const context = { document: { getElementById: () => ({ value: "" }) } };
vm.runInNewContext(app.slice(0, app.indexOf("for (const [id, label] of tabs)", app.indexOf("function runProgram"))) +
  "this.examples = examplePrograms;", context);
const { scan, parseTokens, analyzeSemantics, generateIntermediateCode, optimizeIntermediateCode,
  generateAssembly, buildDebugTrace, annotateExample, examples } = context;

const modes = ["LL(1)", "Recursive Descent", "Operator Precedence", "SLR(1)", "CLR(1)", "LALR(1)", "LR(0)", "Shift-Reduce"];
for (const mode of modes) {
  function compile(code) {
    const tokens = scan(code).filter(t => !["space", "comment"].includes(t.kind));
    const ast = parseTokens(tokens, mode);
    analyzeSemantics(ast);
    const ir = optimizeIntermediateCode(generateIntermediateCode(ast));
    if (/\b(?:agar|jabtak|har)\b/.test(code)) assert.ok(ir.some(i => i.type === "goto"));
    generateAssembly(ir);
    return buildDebugTrace(ast).steps.map(step => step.output).join("");
  }
  assert.equal(compile(annotateExample(examples[0].source)), "12345");
  assert.equal(compile(annotateExample(examples[1].source)), "15");
  assert.equal(compile(examples.find((example) => example.name === "Floating-Point (ashariya)").source), "3.25");
  assert.equal(compile("har (ashariya x = 0.5; x < 2; x = x + 0.5) { likho(x); }"), "0.511.5");
  assert.throws(() => compile('ashariya price = "cheap";'), /ashariya.*string literal/i);
  assert.equal(compile("adad i=9; har(adad i=0;i<2;i=i+1){adad j=0;jabtak(j<2){likho(j);j=j+1;}} likho(i);"), "01019");
  assert.equal(compile("jabtak(0){likho(1);}"), "");
  assert.throws(() => compile("har(adad i=0;i<1;i=i+1){} likho(i);"), /declar|declared/i);
  assert.throws(() => compile("har(adad i=0;i<5;i=){}"), {name:"SyntaxError"});
  assert.throws(() => compile("jabtak(1){}"), /20,000/);
  const sample = `adad a = 10;
adad b = 20;
adad result = a + b;
agar (result >= 30) {
  likho("Pass");
} warna {
  likho("Fail");
}
jabtak(a>b){
likho("hello");
a++;}
likho(result);`;
  assert.equal(compile(annotateExample(sample, "live")), "Pass30");
  assert.equal(compile(sample.replace("a>b", "a<b")), "Pass" + "hello".repeat(10) + "30");
  assert.equal(compile("har(adad i=0;i<3;i++){likho(i);}"), "012");
  assert.throws(() => compile("jabtak(0){missing++;}"), /declar/i);
  console.log(mode, "passed");
}

const sample = 'adad a = 10; //int a=10\nadad b = 20;\nlikho("agar"); // note';
const annotated = annotateExample(sample);
assert.equal(annotated, "adad a = 10; //int a = 10;\nadad b = 20; //int b = 20;\nlikho(\"agar\"); //std::cout << (\"agar\") << '\\n';  // note");
assert.equal(annotateExample("ashariya price = 2.5;"), "ashariya price = 2.5; //float price = 2.5;");
assert.equal(annotateExample(annotated), annotated);

const live = code => annotateExample(code, "live");
const original = 'adad a = 10;\nagar (a >= 5) {\n  likho("Pass");\n} warna {\n  likho("Fail");\n}';
const shown = live(original);
assert.equal(shown.split("\n").length, 6);
assert.ok(shown.split("\n").every(line => line.includes(" //")));
assert.equal(annotateExample(shown, "strip"), original);
assert.equal(live("adad a = 11;"), "adad a = 11; //int a = 11;");
assert.equal(live("adad a = 11"), "adad a = 11");
assert.equal(live("har (adad i = 0;"), "har (adad i = 0;");
assert.equal(live("jabtak (a < 3) {"), "jabtak (a < 3) { //while (a < 3) {");
assert.equal(live("} warna {"), "} warna { //} else {");
assert.equal(live("adad a = 3; // note"), "adad a = 3; // note  //int a = 3;");
assert.equal(annotateExample(live("adad a = 3; // note"), "strip"), "adad a = 3; // note");
assert.equal(live('likho("https://a");'), "likho(\"https://a\"); //std::cout << (\"https://a\") << '\\n';");
assert.equal(live("/*\nadad a = 10;\n*/"), "/*\nadad a = 10;\n*/");
console.log("Live C++ annotations passed");

const reference = fs.readFileSync(__dirname + "/words.html", "utf8");
const words = [...reference.matchAll(/<tr><td><code>(\w+)<\/code><\/td><td>(\w+)<\/td>/g)];
assert.equal(new Set(words.map(row => row[1])).size, 32);
for (const [, word, cpp] of words) {
  assert.equal(scan(word)[0].kind, "keyword");
  assert.equal(scan(word + "1")[0].kind, "identifier");
  assert.equal(live(word + ";"), word + "; //" + cpp + ";");
  const tokens = scan("adad " + word + " = 1;").filter(t => t.kind !== "space");
  for (const mode of modes) assert.throws(() => parseTokens(tokens, mode), { name: "SyntaxError" }, mode + " " + word);
}
console.log("32 reserved words passed");
