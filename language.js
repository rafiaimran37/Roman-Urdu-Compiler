// Extended RomanC syntax and execution.
const extendedTypes = new Set(["adad","ashariya","harf","khali","mantiqi","dugna","chhota","lamba","nishandar","benishan"]);
const extendedWords = new Set(["harf","khali","wapas","chuno","halat","aam","roko","aglay","sach","jhoot","mantiqi","dugna","chhota","lamba","nishandar","benishan","mustaqil","karo","dhancha","ginti","nayanaam","hajm","sakin","bahari","mushtarka","jao","parho"]);
const usesExtendedLanguage = tokens => tokens.some(t => extendedWords.has(t.value) && t.kind === "keyword") ||
  tokens.some((t,i) => extendedTypes.has(t.value) && tokens[i+1]?.kind === "identifier" && ["(",";"].includes(tokens[i+2]?.value)) ||
  tokens.some(t => ["!","&&","||"].includes(t.value) || t.kind==="string" && t.value.startsWith("'")) ||
  tokens.some((t,i) => t.value==="-" && ["=","(","+","-","*","/",";","return"].includes(tokens[i-1]?.value));
function parseExtended(tokens, trace) {
  let p = 0;
  const concreteTree={label:"Program",children:[]}, rules=[concreteTree];
  const rule=(label,fn)=>{
    const node={label,children:[]};rules.at(-1).children.push(node);rules.push(node);
    try{return fn();}finally{rules.pop();}
  };
  const peek = () => tokens[p];
  const error = message => {
    const e = new SyntaxError(message + "; found " + (peek()?.value ?? "end of input"));
    e.offset = peek()?.offset ?? (tokens.at(-1)?.offset ?? 0);
    throw e;
  };
  const take = value => {
    if (value !== undefined && peek()?.value !== value) error("Expected " + value);
    if (!peek()) error("Unexpected end of input");
    const t = tokens[p++];
    rules.at(-1).children.push({label:t.value,children:[]});
    trace.push([String(trace.length+1),"extended recursive descent",tokens.slice(p-1).map(x=>x.value).join(" "),"match("+t.value+")"]);
    return t;
  };
  const accept = value => peek()?.value === value ? (take(), true) : false;
  const id = () => { if (peek()?.kind !== "identifier") error("Expected identifier"); return take(); };
  const n = (type, props={}, children=[]) => ({type,...props,children});
  const ident = t => n("Identifier",{name:t.value,offset:t.offset});
  const typeNames = new Set(extendedTypes);
  const sizes = {adad:4,ashariya:4,harf:1,khali:0,mantiqi:1,dugna:8,chhota:2,lamba:8,nishandar:4,benishan:4};
  const precedence = {"||":1,"&&":2,"==":3,"!=":3,"<":4,">":4,"<=":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
  const primary = () => rule("Primary",primaryBody);
  const primaryBody = () => {
    const t = peek();
    if (!t) error("Expected expression");
    if (["!","-","+"].includes(t.value)) { take(); return n("UnaryExpression",{operator:t.value,offset:t.offset},[primary()]); }
    if (accept("hajm")) {
      take("(");
      const type = typeNames.has(peek()?.value) ? take().value : null;
      const expr = type ? null : expression();
      take(")"); return n("SizeofExpression",{dataType:type,offset:t.offset},expr ? [expr] : []);
    }
    if (accept("(")) { const e=expression(); take(")"); return n("ParenthesizedExpression",{offset:t.offset},[e]); }
    if (t.kind === "number" || t.kind === "string" || ["sach","jhoot"].includes(t.value)) {
      take(); return n("Literal",{value:t.value,offset:t.offset});
    }
    if (t.kind === "identifier") {
      take();
      let e = ident(t);
      if (accept("(")) {
        const args=[];
        if (peek()?.value !== ")") do { args.push(expression()); } while (accept(","));
        take(")"); e=n("CallExpression",{name:t.value,offset:t.offset},args);
      }
      while (accept(".")) { const field=id(); e=n("MemberExpression",{name:field.value,offset:field.offset},[e]); }
      return e;
    }
    error("Expected expression");
  };
  const expression = (min=1) => rule("Expression",()=>expressionBody(min));
  const expressionBody = (min) => {
    let left=primary();
    while ((precedence[peek()?.value] ?? 0) >= min) {
      const op=take(); const right=expression(precedence[op.value]+1);
      left=n("BinaryExpression",{operator:op.value,offset:op.offset},[left,right]);
    }
    return left;
  };
  const block = () => rule("Block",blockBody);
  const blockBody = () => {
    take("{"); const body=[];
    while (peek() && peek().value !== "}") body.push(statement());
    take("}"); return n("Block",{},body);
  };
  const statement = () => rule("Statement",statementBody);
  const statementBody = () => {
    const t=peek(); if (!t) error("Expected statement");
    const v=t.value;
    if (v === "{") return block();
    if (["dhancha","mushtarka","ginti"].includes(v)) {
      take(); const name=id(); typeNames.add(name.value); take("{");
      const fields=[];
      if (v === "ginti") {
        let next=0;
        if (peek()?.value !== "}") do {
          const field=id();
          if (accept("=")) { const number=take(); if(number.kind !== "number" || !Number.isInteger(Number(number.value))) error("Expected integer enum value"); next=Number(number.value); }
          fields.push(n("EnumMember",{name:field.value,value:next++,offset:field.offset}));
        } while (accept(",") && peek()?.value !== "}");
      } else {
        while (peek() && peek().value !== "}") {
          const ty=take(); if (!typeNames.has(ty.value)) error("Expected field type");
          const field=id(); take(";"); fields.push(n("Field",{name:field.value,dataType:ty.value,offset:field.offset}));
        }
      }
      take("}"); take(";"); return n("TypeDefinition",{name:name.value,category:v,offset:t.offset},fields);
    }
    if (v === "nayanaam") {
      take(); const ty=take(); if(!typeNames.has(ty.value)) error("Expected type");
      const name=id(); take(";"); typeNames.add(name.value);
      return n("TypeAlias",{name:name.value,dataType:ty.value,offset:t.offset});
    }
    const modifiers=[];
    while (["mustaqil","sakin","bahari","nishandar","benishan"].includes(peek()?.value) &&
      !(["nishandar","benishan"].includes(peek().value) && tokens[p+1]?.kind==="identifier")) modifiers.push(take().value);
    if (typeNames.has(peek()?.value)) {
      const ty=take(); const name=id();
      if (accept("(")) {
        const params=[];
        if (peek()?.value !== ")") do {
          const pt=take(); if(!typeNames.has(pt.value)) error("Expected parameter type");
          const pn=id(); params.push(n("Parameter",{name:pn.value,dataType:pt.value,offset:pn.offset}));
        } while(accept(","));
        take(")");
        const body=accept(";") ? null : block();
        return n("FunctionDefinition",{name:name.value,dataType:ty.value,params,modifiers,offset:t.offset},body ? [body] : []);
      }
      const init=accept("=") ? expression() : null;
      take(";"); return n("VariableDeclaration",{dataType:ty.value,modifiers,offset:t.offset},[ident(name),...(init ? [init] : [n("Literal",{value:"0",offset:t.offset})])]);
    }
    if (modifiers.length) error("Expected a type");
    if (accept("agar")) {
      take("("); const cond=expression(); take(")"); const yes=block();
      const no=accept("warna") ? block() : null;
      return n("IfStatement",{offset:t.offset},[cond,yes,...(no ? [no] : [])]);
    }
    if (accept("jabtak")) {
      take("("); const cond=expression(); take(")");
      return n("Loop",{offset:t.offset},[cond,block()]);
    }
    if (accept("karo")) {
      const body=block(); take("jabtak"); take("("); const cond=expression(); take(")"); take(";");
      return n("DoLoop",{offset:t.offset},[cond,body]);
    }
    if (accept("har")) {
      take("(");
      let init=null,cond=null,update=null;
      if (!accept(";")) { init=statement(); }
      if (!accept(";")) { cond=expression(); take(";"); }
      if (peek()?.value !== ")") update=simple(false);
      take(")");
      return n("Loop",{offset:t.offset,init,update},[cond ?? n("Literal",{value:"sach",offset:t.offset}),block(),...[init,update].filter(Boolean)]);
    }
    if (accept("chuno")) {
      take("("); const value=expression(); take(")"); take("{"); const cases=[];
      while (peek() && peek().value !== "}") {
        const ct=take(); if(!["halat","aam"].includes(ct.value)) error("Expected halat or aam");
        const test=ct.value === "halat" ? expression() : null; take(":"); const body=[];
        while(peek() && !["halat","aam","}"].includes(peek().value)) body.push(statement());
        cases.push(n("Case",{test,offset:ct.offset},body));
      }
      take("}"); return n("SwitchStatement",{offset:t.offset},[value,...cases]);
    }
    if (["roko","aglay","wapas","jao"].includes(v)) {
      take(); let value=null;
      if(v === "jao") value=ident(id());
      else if(v === "wapas" && peek()?.value !== ";") value=expression();
      take(";"); return n({roko:"Break",aglay:"Continue",wapas:"Return",jao:"Goto"}[v],{offset:t.offset},value ? [value] : []);
    }
    if (v === "likho" || v === "parho") {
      take(); take("("); const e=expression(); take(")"); take(";");
      return n(v === "likho" ? "OutputStatement" : "InputStatement",{offset:t.offset},[e]);
    }
    if(t.kind === "identifier" && tokens[p+1]?.value === ":") { take(); take(":"); return n("Label",{name:v,offset:t.offset}); }
    return simple(true);
  };
  const simple = semicolon => {
    const t=peek(); const target=primary(); let result;
    if(accept("++")) result=n("Assignment",{offset:t.offset},[target,n("BinaryExpression",{operator:"+",offset:t.offset},[target,n("Literal",{value:"1",offset:t.offset})])]);
    else if(accept("=")) result=n("Assignment",{offset:t.offset},[target,expression()]);
    else if(target.type === "CallExpression") result=n("ExpressionStatement",{offset:t.offset},[target]);
    else error("Expected assignment or function call");
    if(semicolon) take(";"); return result;
  };
  const body=[]; while(peek()) body.push(statement());
  return n("Program",{extended:true,concreteTree},body);
}

function compileExtended(ast) {
  const symbols=[], instructions=[], types=new Map(), functions=new Map(), globals=new Map(), globalSlots=new Set();
  const sizes={adad:4,ashariya:4,harf:1,khali:0,mantiqi:1,dugna:8,chhota:2,lamba:8,nishandar:4,benishan:4};
  for (const [name,size] of Object.entries(sizes)) types.set(name,{size});
  const fail=(node,message)=>{ const e=new Error(message); e.offset=node.offset ?? 0; throw e; };
  let serial=0, label=0, scope=globals, owner="global", returnType=null;
  const fresh=()=> {const slot="v$"+(++serial);if(owner==="global") globalSlots.add(slot);return slot;}, mark=()=> "E$"+(++label);
  const sym=value=>({kind:"symbol",value}), lit=value=>({kind:"literal",value});
  const emit=(type,props={})=>instructions.push({type,...props});
  const lookup=name=>{for(let s=scope;s;s=s.parent) if(s.has(name)) return s.get(name); return null;};
  const child=()=>{const s=new Map();s.parent=scope;return s;};
  const typeInfo=(name,node)=>{if(!types.has(name)) fail(node,"Unknown type "+name);return types.get(name);};
  const canonical=name=>types.get(name)?.alias ? canonical(types.get(name).alias) : name;
  const numeric=name=>["adad","ashariya","harf","mantiqi","dugna","chhota","lamba","nishandar","benishan"].includes(canonical(name)) || types.get(name)?.category==="ginti";
  const compatible=(a,b)=>a===b || numeric(a)&&numeric(b);
  const declare=(name,type,node,mods=[])=>{
    typeInfo(type,node);
    if(type==="khali") fail(node,"A variable cannot have type khali");
    if(scope.has(name)) fail(node,'Redeclaration of "'+name+'"');
    const item={name,type,slot:fresh(),constant:mods.includes("mustaqil"),owner,mods};
    scope.set(name,item); symbols.push({name,type,scope:owner,status:item.constant?"Constant":"Declared"});return item;
  };
  const field=(node,writing=false)=>{
    if(node.type==="Identifier") {
      const item=lookup(node.name);
      if(!item) fail(node,'Variable "'+node.name+'" is used before declaration.');
      if(writing && item.constant) fail(node,'Cannot modify constant "'+node.name+'".');
      return item;
    }
    if(node.type==="MemberExpression") {
      const base=field(node.children[0],writing);
      const info=typeInfo(canonical(base.type),node);
      const f=info.fields?.get(node.name);
      if(!f) fail(node,"Unknown field "+node.name);
      const key=base.slot+"."+ (info.category==="mushtarka" ? "$storage" : node.name);
      return {type:f.type,slot:key,constant:base.constant};
    }
    fail(node,"Expected an assignable variable");
  };
  const expr=node=>{
    if(node.type==="Literal") {
      const v=node.value;
      if(v==="sach" || v==="jhoot") return {value:lit(v==="sach"),type:"mantiqi"};
      if(v.startsWith("'")) {
        const escapes={"\\n":"\n","\\t":"\t","\\r":"\r","\\'":"'","\\\\":"\\"};
        const raw=v.slice(1,-1),char=escapes[raw] ?? raw;
        return {value:lit(char.charCodeAt(0)),type:"harf"};
      }
      if(v.startsWith('"')) return {value:lit(JSON.parse(v)),type:"string"};
      return {value:lit(Number(v)),type:v.includes(".")?"ashariya":"adad"};
    }
    if(["Identifier","MemberExpression"].includes(node.type)) {
      const item=field(node);
      return {value:item.slot ? sym(item.slot) : lit(item.value),type:item.type};
    }
    if(node.type==="ParenthesizedExpression") return expr(node.children[0]);
    if(node.type==="SizeofExpression") {
      let ty=node.dataType;
      if(!ty) {
        const operand=node.children[0];
        if(operand.type==="Identifier" || operand.type==="MemberExpression") ty=field(operand).type;
        else { const before=instructions.length; ty=expr(operand).type; instructions.splice(before); }
      }
      return {value:lit(typeInfo(canonical(ty),node).size),type:"lamba"};
    }
    if(node.type==="UnaryExpression") {
      const a=expr(node.children[0]), result=fresh();
      if(node.operator==="+") return a;
      emit("binary",{result,operator:node.operator==="!"?"==":"-",left:lit(0),right:a.value});
      return {value:sym(result),type:node.operator==="!"?"mantiqi":a.type};
    }
    if(node.type==="CallExpression") {
      const fn=functions.get(node.name);
      if(!fn) fail(node,"Unknown function "+node.name);
      if(node.children.length!==fn.params.length) fail(node,"Wrong argument count for "+node.name);
      const args=node.children.map((arg,i)=>{const a=expr(arg);if(!compatible(a.type,fn.params[i].dataType)) fail(arg,"Argument type mismatch");return a.value;});
      const result=fresh(); emit("invoke",{name:node.name,args,result});
      return {value:sym(result),type:fn.dataType};
    }
    if(node.type==="BinaryExpression") {
      const a=expr(node.children[0]);
      if(node.operator==="&&" || node.operator==="||") {
        const result=fresh(),done=mark(),rhs=mark();
        emit("assign",{target:result,value:lit(node.operator==="||")});
        if(node.operator==="&&") emit("ifFalse",{condition:a.value,label:done});
        else {emit("ifFalse",{condition:a.value,label:rhs});emit("goto",{label:done});emit("label",{label:rhs});}
        const b=expr(node.children[1]);
        emit("binary",{result,operator:"!=",left:b.value,right:lit(0)});
        emit("label",{label:done});return {value:sym(result),type:"mantiqi"};
      }
      const b=expr(node.children[1]);
      if(!numeric(a.type)||!numeric(b.type)) fail(node,"Numeric operands required");
      const integral=["adad","chhota","lamba","nishandar","benishan","harf"].includes(canonical(a.type)) &&
        ["adad","chhota","lamba","nishandar","benishan","harf"].includes(canonical(b.type));
      const result=fresh(); emit("binary",{result,operator:node.operator,left:a.value,right:b.value,integral});
      return {value:sym(result),type:["==","!=","<",">","<=",">=","&&","||"].includes(node.operator)?"mantiqi":a.type==="dugna"||b.type==="dugna"?"dugna":a.type==="ashariya"||b.type==="ashariya"?"ashariya":a.type};
    }
    fail(node,"Unsupported expression "+node.type);
  };
  const assign=(target,value,node)=>{
    if(value.type==="string" || !compatible(target.type,value.type)) fail(node,"Cannot assign "+value.type+" to "+target.type);
    emit("assign",{target:target.slot,value:value.value,dataType:canonical(target.type),unsigned:target.mods?.includes("benishan") || target.type==="benishan"});
  };
  const scoped=fn=>{const previous=scope;scope=child();try{fn();}finally{scope=previous;}};
  const breakStack=[],continueStack=[],externals=new Set();
  let labels=new Map(), defined=new Set(), jumps=[];
  const userLabel=name=>{if(!labels.has(name)) labels.set(name,mark());return labels.get(name);};
  const statements=items=>{for(const s of items) statement(s);};
  const statement=s=>{
    switch(s.type) {
      case "TypeAlias": case "TypeDefinition": case "FunctionDefinition": return;
      case "Block": scoped(()=>statements(s.children));return;
      case "VariableDeclaration": {
        const [id,init]=s.children;
        if(s.modifiers?.includes("bahari")) {
          let item=lookup(id.name);
          if(!item && scope===globals) {item=declare(id.name,s.dataType,s,s.modifiers);item.external=true;externals.add(item);}
          if(!item || !compatible(item.type,s.dataType)) fail(s,"Unresolved external "+id.name);
          return;
        }
        let item=scope.get(id.name);
        if(item?.external) {
          if(!compatible(item.type,s.dataType)) fail(s,"Conflicting external "+id.name);
          item.external=false;externals.delete(item);item.mods=s.modifiers ?? [];item.constant=item.mods.includes("mustaqil");
        } else item=declare(id.name,s.dataType,s,s.modifiers);
        if(s.modifiers?.includes("sakin") && owner!=="global") {
          const done=mark();item.slot="static$"+item.slot;
          emit("staticGuard",{target:item.slot,label:done});
          if(!types.get(canonical(s.dataType))?.fields || types.get(canonical(s.dataType))?.category==="ginti") assign(item,expr(init),s);
          emit("label",{label:done});return;
        }
        if(types.get(canonical(s.dataType))?.fields && types.get(canonical(s.dataType))?.category!=="ginti") {
          if(init?.value!=="0") fail(s,"Aggregate initialization is unsupported");
        } else assign(item,expr(init),s);
        return;
      }
      case "Assignment": {
        const target=field(s.children[0],true); if(!target.slot) fail(s,"Cannot modify enum constant");
        assign(target,expr(s.children[1]),s);return;
      }
      case "OutputStatement": {
        const value=expr(s.children[0]);
        emit("param",{value:value.value});emit("call",{name:"likho",count:1,dataType:value.type});return;
      }
      case "InputStatement": {const target=field(s.children[0],true);emit("input",{target:target.slot,dataType:target.type});return;}
      case "ExpressionStatement": expr(s.children[0]);return;
      case "IfStatement": {
        const [condition,yes,no]=s.children, otherwise=mark(),end=mark();
        emit("ifFalse",{condition:expr(condition).value,label:otherwise});statement(yes);
        if(no) emit("goto",{label:end});
        emit("label",{label:otherwise});if(no){statement(no);emit("label",{label:end});}return;
      }
      case "Loop": case "DoLoop": scoped(()=>{
        const [condition,body]=s.children, start=mark(),update=mark(),end=mark();
        if(s.init) statement(s.init);
        breakStack.push(end);continueStack.push(update);
        emit("label",{label:start});
        if(s.type!=="DoLoop") emit("ifFalse",{condition:expr(condition).value,label:end});
        statement(body);emit("label",{label:update});
        if(s.update) statement(s.update);
        if(s.type==="DoLoop") emit("ifFalse",{condition:expr(condition).value,label:end});
        emit("goto",{label:start});emit("label",{label:end});
        breakStack.pop();continueStack.pop();
      });return;
      case "SwitchStatement": {
        const [value,...cases]=s.children, test=expr(value), end=mark(), targets=cases.map(()=>mark());
        if(cases.filter(c=>!c.test).length>1) fail(s,"Duplicate aam");
        let fallback=end; const seen=new Set();
        cases.forEach((c,i)=>{
          if(!c.test){fallback=targets[i];return;}
          if(c.test.type!=="Literal") fail(c,"Case must be a literal");
          const key=c.test.value;if(seen.has(key)) fail(c,"Duplicate case");seen.add(key);
          const result=fresh(),next=mark();
          emit("binary",{result,operator:"==",left:test.value,right:expr(c.test).value});
          emit("ifFalse",{condition:sym(result),label:next});emit("goto",{label:targets[i]});emit("label",{label:next});
        });
        emit("goto",{label:fallback});breakStack.push(end);
        scoped(()=>cases.forEach((c,i)=>{emit("label",{label:targets[i]});statements(c.children);}));
        breakStack.pop();emit("label",{label:end});return;
      }
      case "Break": if(!breakStack.length) fail(s,"roko outside loop or switch");emit("goto",{label:breakStack.at(-1)});return;
      case "Continue": if(!continueStack.length) fail(s,"aglay outside loop");emit("goto",{label:continueStack.at(-1)});return;
      case "Return": {
        if(returnType===null) fail(s,"wapas outside function");
        const result=s.children[0]?expr(s.children[0]):null;
        if(returnType==="khali" ? !!result : !result || !compatible(returnType,result.type)) fail(s,"Return type mismatch");
        emit("return",{value:result?.value ?? lit(0)});return;
      }
      case "Label":
        if(defined.has(s.name)) fail(s,"Duplicate label "+s.name);
        defined.add(s.name);emit("label",{label:userLabel(s.name)});return;
      case "Goto": {const name=s.children[0].name;jumps.push([name,s]);emit("goto",{label:userLabel(name)});return;}
      default: fail(s,"Unsupported statement "+s.type);
    }
  };
  for(const s of ast.children) {
    if(s.type==="TypeAlias") {
      if(types.has(s.name)) fail(s,"Duplicate type "+s.name);
      types.set(s.name,{alias:s.dataType,size:typeInfo(s.dataType,s).size});
    } else if(s.type==="TypeDefinition") {
      if(types.has(s.name)) fail(s,"Duplicate type "+s.name);
      const fields=new Map();let size=0;
      for(const f of s.children) {
        if(fields.has(f.name)) fail(f,"Duplicate field "+f.name);
        if(s.category==="ginti") {
          fields.set(f.name,{type:"adad"});
          if(globals.has(f.name)) fail(f,"Duplicate enum member "+f.name);
          globals.set(f.name,{type:s.name,constant:true,value:f.value});
        } else {
          const fs=typeInfo(canonical(f.dataType),f).size;
          size=s.category==="mushtarka"?Math.max(size,fs):size+fs;
          fields.set(f.name,{type:f.dataType});
        }
      }
      types.set(s.name,{category:s.category,fields,size:s.category==="ginti"?4:size});
    } else if(s.type==="FunctionDefinition") {
      typeInfo(s.dataType,s);
      const old=functions.get(s.name);
      if(old && (old.children.length && s.children.length || old.dataType!==s.dataType || old.params.map(p=>p.dataType).join()!==s.params.map(p=>p.dataType).join())) fail(s,"Conflicting function "+s.name);
      if(!old || s.children.length) functions.set(s.name,s);
    }
  }
  statements(ast.children);
  for(const item of externals) fail(ast,"Unresolved external "+item.name);
  const checkLabels=()=>{for(const [name,node] of jumps) if(!defined.has(name)) fail(node,"Unknown label "+name);};
  checkLabels();
  if(functions.has("main")) {
    if(functions.get("main").params.length) fail(functions.get("main"),"main must have no parameters");
    emit("invoke",{name:"main",args:[],result:fresh()});
  }
  emit("halt");
  const functionInfo=new Map();
  for(const [name,fn] of functions) {
    if(!fn.children.length) continue;
    owner=name;returnType=fn.dataType;scope=child();labels=new Map();defined=new Set();jumps=[];
    const params=fn.params.map(p=>declare(p.name,p.dataType,p).slot);
    const start=mark();functionInfo.set(name,{label:start,params});
    emit("label",{label:start});statements(fn.children[0].children);checkLabels();
    if(fn.dataType!=="khali" && !hasReturn(fn.children[0])) fail(fn,"Function "+name+" may finish without wapas");
    emit("return",{value:lit(0)});scope=globals;
  }
  for(const i of instructions) if(i.type==="invoke" && !functionInfo.has(i.name)) fail(functions.get(i.name),"Function has no definition: "+i.name);
  return {symbols,instructions,functionInfo,globalSlots};
}

function hasReturn(node) {
  return node.type==="Return" || node.type==="Block" && node.children.some(hasReturn) ||
    node.type==="IfStatement" && node.children.length===3 && hasReturn(node.children[1]) && hasReturn(node.children[2]);
}

function runExtended(program, readInput=()=>0) {
  const {instructions,functionInfo,globalSlots}=program;
  const labels=new Map(instructions.flatMap((i,p)=>i.type==="label"?[[i.label,p]]:[]));
  const globals=new Map(), frames=[], steps=[];
  let frame=new Map(), pc=0, param=0;
  const globalSlot=name=>name.startsWith("static$") || globalSlots.has(name.split(".")[0]);
  const read=operand=>operand.kind==="literal"?operand.value:(globalSlot(operand.value)?globals:frame).get(operand.value) ?? 0;
  const write=(name,value)=>(globalSlot(name)?globals:frame).set(name,value);
  const record=(label,output=null)=>{
    if(steps.length>=20000) throw new RangeError("Execution stopped after 20,000 steps. Check loop conditions.");
    steps.push({label,env:Object.fromEntries([...globals,...frame]),output});
  };
  const binary=(op,a,b)=>{
    switch(op) {
      case "+":return a+b;case "-":return a-b;case "*":return a*b;
      case "/":if(b===0) throw new Error("Division by zero");return a/b;
      case "%":if(b===0) throw new Error("Division by zero");return a%b;
      case "==":return a===b;case "!=":return a!==b;case "<":return a<b;
      case ">":return a>b;case "<=":return a<=b;case ">=":return a>=b;
      default:throw new Error("Unknown operator "+op);
    }
  };
  while(pc<instructions.length) {
    const i=instructions[pc++];
    switch(i.type) {
      case "halt":return {steps,index:0,env:{},output:[]};
      case "label":break;
      case "assign": {
        let value=read(i.value);
        if(i.dataType==="mantiqi") value=Boolean(value);
        else if(["adad","chhota","lamba","nishandar","benishan","harf"].includes(i.dataType)) {
          value=Math.trunc(Number(value));if(i.unsigned) value=value>>>0;
        }
        write(i.target,value);record(i.target+" = "+value);break;
      }
      case "binary": {
        let value=binary(i.operator,read(i.left),read(i.right));
        if(i.integral && i.operator==="/") value=Math.trunc(value);
        write(i.result,value);record(i.result+" = "+value);break;
      }
      case "param":param=read(i.value);break;
      case "call": {
        const value=i.dataType==="harf"?String.fromCharCode(Number(param)):String(param);
        record("likho("+value+")",value);break;
      }
      case "input": {
        const input=readInput(i.dataType);
        const value=i.dataType==="harf"?String(input).charCodeAt(0):i.dataType==="mantiqi"?input===true||input==="sach"||input==="1":Number(input);
        if(typeof value==="number" && !Number.isFinite(value)) throw new Error("Invalid numeric input");
        write(i.target,value);record("parho -> "+String(value));break;
      }
      case "ifFalse":record("Condition -> "+Boolean(read(i.condition)));if(!read(i.condition)) pc=labels.get(i.label);break;
      case "goto":pc=labels.get(i.label);record("Jump "+i.label);break;
      case "staticGuard":if(globals.has(i.target)) pc=labels.get(i.label);else globals.set(i.target,0);break;
      case "invoke": {
        if(frames.length>=500) throw new RangeError("Function call limit exceeded");
        const fn=functionInfo.get(i.name),args=i.args.map(read);
        frames.push({pc,frame,result:i.result});frame=new Map(fn.params.map((p,index)=>[p,args[index]]));pc=labels.get(fn.label);break;
      }
      case "return": {
        const value=read(i.value),caller=frames.pop();
        if(!caller) throw new Error("Return outside function");
        pc=caller.pc;frame=caller.frame;write(caller.result,value);break;
      }
      default:throw new Error("Unknown instruction "+i.type);
    }
  }
  return {steps,index:0,env:{},output:[]};
}

function generateExtendedPostfix(code) {
  return code.map((i,index)=>{
    let instruction;
    if(i.type==="binary") instruction=displayOperand(i.left)+" "+displayOperand(i.right)+" "+i.operator+" "+i.result+" =";
    else if(i.type==="assign") instruction=displayOperand(i.value)+" "+i.target+" =";
    else if(i.type==="invoke") instruction=i.args.map(displayOperand).join(" ")+" "+i.name+" CALL "+i.result;
    else instruction=renderIntermediateCode([i]);
    return {line:index+1,instruction};
  });
}

function generateExtendedDag(code) {
  const nodes=[], interned=new Map(), values=new Map();
  const intern=(op,left=null,right=null)=>{
    const key=JSON.stringify([op,left,right]);
    if(!interned.has(key)) {
      const node={id:"d"+(nodes.length+1),op,left,right,labels:[]};
      nodes.push(node);interned.set(key,node);
    }
    return interned.get(key);
  };
  const operand=o=>o.kind==="literal"?intern("const "+String(o.value)):values.get(o.value) ?? intern("var "+o.value);
  for(const i of code) {
    if(i.type==="binary") {
      const a=operand(i.left),b=operand(i.right),result=intern(i.operator,a.id,b.id);
      values.set(i.result,result);result.labels.push(i.result);
    } else if(i.type==="assign") {
      const value=operand(i.value);values.set(i.target,value);value.labels.push(i.target);
    } else {
      // Keep value numbering local to straight-line regions and avoid sharing across calls.
      values.clear();interned.clear();
    }
  }
  return {nodes};
}
