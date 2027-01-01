const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const context={document:{getElementById:()=>({value:""})}};
const app=fs.readFileSync(__dirname+"/app.js","utf8");
vm.runInNewContext(fs.readFileSync(__dirname+"/language.js","utf8")+"\n"+
  app.slice(0,app.indexOf('for (const [id, label] of tabs)',app.indexOf("function runProgram"))),context);
const {scan,parseTokens,analyzeSemantics,generateIntermediateCode,optimizeIntermediateCode,
  generateAssembly,buildDebugTrace,compileExtended,runExtended,analyzeControlFlow}=context;
const modes=["LL(1)","Recursive Descent","Operator Precedence","SLR(1)","CLR(1)","LALR(1)","LR(0)","Shift-Reduce"];
function compile(code,mode=modes[0]) {
  const ast=parseTokens(scan(code).filter(t=>!["space","comment"].includes(t.kind)),mode);
  analyzeSemantics(ast);
  const ir=generateIntermediateCode(ast);
  generateAssembly(optimizeIntermediateCode(ir));
  analyzeControlFlow(ir);
  return {ast,ir,output:()=>buildDebugTrace(ast).steps.filter(s=>s.output!==null).map(s=>s.output).join("|")};
}
for(const mode of modes) {
  assert.equal(compile("mantiqi flag=sach; agar(flag && !jhoot){likho(1);} warna {likho(0);}",mode).output(),"1");
  assert.equal(compile("adad i=0; karo {i=i+1; agar(i==2){aglay;} likho(i); agar(i==3){roko;}} jabtak(i<8);",mode).output(),"1|3");
  assert.equal(compile("har(adad i=0;i<4;i++){chuno(i){halat 1: roko; halat 2: likho(i); roko; aam: likho(9);}}",mode).output(),"9|2|9");
  assert.equal(compile("adad add(adad a,adad b){wapas a+b;} khali main(){likho(add(2,3)); wapas;}",mode).output(),"5");
  assert.equal(compile("adad count(){sakin adad n=0; n=n+1; wapas n;} likho(count()); likho(count());",mode).output(),"1|2");
  assert.equal(compile("dhancha Point {adad x; adad y;}; Point p; p.x=4; p.y=3; likho(p.x+p.y);",mode).output(),"7");
  assert.equal(compile("mushtarka U {adad a; adad b;}; U u; u.a=7; likho(u.b);",mode).output(),"7");
  assert.equal(compile("ginti Color {Red=2,Blue}; Color c=Blue; likho(c);",mode).output(),"3");
  assert.equal(compile("nayanaam lamba Big; Big x=8; mustaqil adad y=2; likho(hajm(Big)); likho(x+y);",mode).output(),"8|10");
  assert.equal(compile("harf c='A'; likho(c);",mode).output(),"A");
  assert.equal(compile("adad x=0; start: x=x+1; agar(x<3){jao start;} likho(x);",mode).output(),"3");
  assert.throws(()=>compile("mustaqil adad x=1; x=2;",mode),/constant/i);
  assert.throws(()=>compile("roko;",mode),/outside/i);
}
const input=compile("adad x=0; parho(x); likho(x);");
assert.equal(runExtended(compileExtended(input.ast),()=>42).steps.at(-1).output,"42");
const loop=compile("adad x=0; jabtak(x<3){x=x+1;}");
assert.ok(analyzeControlFlow(loop.ir).loops.length);
console.log("Extended language and control-flow tests passed");

for (const source of [
  "adad x=7/2; likho(x);",
  "adad x=1; har(adad i=0;i<4;i++){x=x+i;} likho(x);",
  "adad f(adad x){wapas x*2;} likho(f(4));",
  "adad f(){sakin adad x=0; x=x+1; wapas x;} likho(f()); likho(f());",
  "adad x=0; karo {x=x+1;} jabtak(x<3); likho(x);",
  "adad x=2; chuno(x){halat 2: likho(8); roko; aam: likho(0);}",
  "bahari adad x; adad x=4; likho(x);",
  "adad x=1; mantiqi b=jhoot && (x>0); likho(b);"
]) {
  const {ast}=compile("mantiqi flag=sach; "+source);
  const program=compileExtended(ast);
  const output=p=>Array.from(runExtended(p).steps).filter(s=>s.output!==null).map(s=>s.output).join("|");
  assert.equal(output({...program,instructions:optimizeIntermediateCode(program.instructions)}),output(program),source);
}
console.log("Optimized execution equivalence passed");
