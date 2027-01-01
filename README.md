# RomanC Studio

A browser-based Roman Urdu compiler studio. Open `index.html` in a browser. No build step is required.

## Language

The reference in `words.html` lists the 32 case-sensitive reserved words. The language supports declarations, numeric and character types, booleans, constants, functions, structs, unions, enums, aliases, sizeof, static locals, external declarations, labels, jumps, conditionals, loops, and switch statements. Use `likho(expression);` for output and `parho(variable);` for interactive input.

A function named `main` is called after top-level statements. Function prototypes and definitions can appear in the same program. External declarations resolve within the current program. Union fields share a value slot; byte-level reinterpretation is not modeled. Numeric values use JavaScript numbers, so sizes and arithmetic do not fully emulate a C++ ABI.

## Compiler views

Analyze checks syntax and semantics. Compile produces intermediate and optimized code. Intermediate Code includes parse trees, annotated AST, postfix, TAC, quadruples, triples, backpatch targets and expression DAGs. Code Optimization displays leaders, basic blocks, control-flow edges, cycles and natural loops. The optimizer folds constants and conservatively hoists eligible loop-invariant operations.

The original parser modes remain available for the original grammar. Extended syntax uses a shared recursive-descent parser across the mode selector. Target output is educational pseudo-assembly.

## Tests

Run `node loops.test.cjs` and `node language.test.cjs` from this directory.
