package birtstudio;

import org.eclipse.birt.report.model.api.ExpressionType;
import org.mozilla.javascript.CompilerEnvirons;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.EvaluatorException;
import org.mozilla.javascript.Parser;
import org.mozilla.javascript.Token;
import org.mozilla.javascript.ast.*;

import java.util.*;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Finds what reads a name in JavaScript, and writes the new name there. The code is parsed: a text, a comment or an
 * object of the script that only looks the same is left alone, and all the rest stays to the last character.
 */
final class JsRenames {
    private JsRenames() {}

    /** A name, or with `start` every name that starts so, such as "Orders::". */
    record Key(String old, String name, boolean start) {
        boolean is(String read) {
            return read != null && (start ? read.startsWith(old) : read.equals(old));
        }

        String next(String read) {
            return name + read.substring(old.length());
        }
    }

    /** Sees every part of the code, and marks in `code` what changes. */
    interface Rule {
        void on(AstNode node, Code code);
    }

    /** `stuck`: one of the places reads the name in a way that cannot be written again. */
    record Result(String text, int places, boolean stuck) {}

    /** What to look for. `old` is a text that is in every code to change, unless it is written with a backslash. */
    record Search(String old, List<Rule> rules) {
        /** Also finds them in the texts that BIRT runs as code. */
        static Search of(Key key, Rule... rules) {
            List<Rule> all = new ArrayList<>(List.of(rules));
            all.add(evaluated(key.old(), List.of(rules)));
            all.add(rowExpression(key.old(), List.of(rules)));
            return new Search(key.old(), all);
        }

        /** Quick answer before the real search. */
        boolean mayBeIn(String source) {
            return !rules.isEmpty() && source != null && (source.contains(old) || source.indexOf('\\') >= 0);
        }

        Result in(String source) {
            if (!mayBeIn(source)) return new Result(source, 0, false);
            Code code = Code.of(source);
            // BIRT cannot run it either: nothing reads the name there
            if (code == null) return new Result(source, 0, false);
            for (AstNode node : code.nodes) for (Rule rule : rules) rule.on(node, code);
            return code.result();
        }

        boolean reads(String source) {
            return in(source).places() > 0;
        }
    }

    // ---- Rules --------------------------------------------------------------

    /** `path["Old"]` and `path.Old`, where `path` is such as `params`, `row._outer` or `dimension["D"]`. */
    static Rule member(Key key, String... path) {
        return (node, code) -> {
            String read = memberOf(node);
            if (key.is(read) && code.isPath(targetOf(node), path)) code.renameMember(node, key.next(read));
        };
    }

    /** `row[Old]`, which BIRT only takes in the text of a formula. */
    static Rule withoutQuotes(Key key, String... path) {
        return (node, code) -> {
            if (node instanceof ElementGet get && bare(get.getElement()) instanceof Name name && key.is(name.getIdentifier()) && code.isPath(targetOf(node), path)) {
                code.writeName(name, key.next(name.getIdentifier()));
            }
        };
    }

    /** `x.method("Old")`, unless `x` is an object that the script made. */
    static Rule argument(Key key, String... methods) {
        Set<String> all = Set.of(methods);
        return (node, code) -> {
            String method = methodOf(node);
            if (method == null || !all.contains(method) || code.isOwnMethod((FunctionCall) node)) return;
            AstNode given = firstArgument(node);
            String read = textOf(given);
            if (key.is(read)) code.write(given, key.next(read), 1);
        };
    }

    /** `x.property = "Old"`, unless `x` is an object that the script made. */
    static Rule assigned(Key key, String property) {
        return (node, code) -> {
            if (!(node instanceof Assignment to) || to.getOperator() != Token.ASSIGN) return;
            AstNode left = bare(to.getLeft());
            String read = textOf(to.getRight());
            if (key.is(read) && property.equals(memberOf(left)) && !code.isOwn(targetOf(left))) code.write(to.getRight(), key.next(read), 1);
        };
    }

    /** `reportContext.evaluate("...")` runs a text as code. */
    static Rule evaluated(String old, List<Rule> rules) {
        Search inside = new Search(old, rules);
        return (node, code) -> {
            if ("evaluate".equals(methodOf(node)) && code.isPath(receiverOf(node), "reportContext")) code.writeCode(firstArgument(node), inside.in(textOf(firstArgument(node))));
        };
    }

    private static Rule rowExpression(String old, List<Rule> rules) {
        Search inside = new Search(old, rules);
        return (node, code) -> {
            if (ROW_EXPRESSION.equals(methodOf(node)) && !code.isOwnMethod((FunctionCall) node)) code.writeCode(firstArgument(node), inside.in(textOf(firstArgument(node))));
        };
    }

    /** The older `this.getRowData().getExpressionValue("...")` takes a formula as text. */
    static final String ROW_EXPRESSION = "getExpressionValue";

    // ---- Parts of the code --------------------------------------------------

    private static AstNode bare(AstNode node) {
        while (node instanceof ParenthesizedExpression p) node = p.getExpression();
        return node;
    }

    /** "x" in `a.x` and `a["x"]`. Null for the rest, also when the name is computed. */
    static String memberOf(AstNode node) {
        if (node instanceof PropertyGet get) return get.getProperty().getIdentifier();
        return node instanceof ElementGet get ? textOf(get.getElement()) : null;
    }

    private static AstNode targetOf(AstNode node) {
        return bare(node instanceof PropertyGet get ? get.getTarget() : node instanceof ElementGet get ? get.getTarget() : null);
    }

    /** "f" in `a.f(...)` and `f(...)`. */
    static String methodOf(AstNode node) {
        if (!(node instanceof FunctionCall call) || node instanceof NewExpression) return null;
        AstNode called = bare(call.getTarget());
        return called instanceof Name name ? name.getIdentifier() : memberOf(called);
    }

    /** `a` in `a.f(...)`. */
    static AstNode receiverOf(AstNode node) {
        return node instanceof FunctionCall call ? targetOf(bare(call.getTarget())) : null;
    }

    static AstNode firstArgument(AstNode node) {
        return node instanceof FunctionCall call && !call.getArguments().isEmpty() ? call.getArguments().getFirst() : null;
    }

    /** What a text of the code says, without its quotes and escapes. */
    static String textOf(AstNode node) {
        node = bare(node);
        if (node instanceof StringLiteral s) return s.getValue();
        if (!(node instanceof TemplateLiteral t) || !t.getSubstitutions().isEmpty()) return null;
        StringBuilder out = new StringBuilder();
        for (TemplateCharacters part : t.getTemplateStrings()) out.append(part.getValue());
        return out.toString();
    }

    /** The code, or null when it is not valid. */
    static AstRoot parse(String source) {
        CompilerEnvirons env = new CompilerEnvirons();
        Context cx = Context.enter();
        try {
            // The version BIRT runs reports with
            cx.setLanguageVersion(Context.VERSION_ES6);
            env.initFromContext(cx);
            return new Parser(env, env.getErrorReporter()).parse(source, "expression", 1);
        } catch (EvaluatorException e) {
            return null;
        } finally {
            Context.exit();
        }
    }

    // ---- One code -----------------------------------------------------------

    static final class Code {
        // BIRT runs the scripts of a scripted data set as functions: they may return
        private static final String AS_FUNCTION = "(function(){";

        private record Edit(int end, String text) {}

        private final String source;
        /** Where the code starts in what was parsed. */
        private final int shift;
        private final AstRoot root;
        private final List<AstNode> nodes = new ArrayList<>();
        /** The parser does not tell where the default value of a parameter is. */
        private final Map<AstNode, AstNode> holders = new IdentityHashMap<>();
        /** By the part of the code where the variables live: what each one is given, null for what is not known. */
        private final Map<AstNode, Map<String, List<AstNode>>> variables = new IdentityHashMap<>();
        private final Map<String, List<AstNode>> globals = new HashMap<>();
        private final NavigableMap<Integer, Edit> edits = new TreeMap<>();
        private int places;
        private boolean stuck;

        private Code(String source, AstRoot root, int shift) {
            this.source = source;
            this.root = root;
            this.shift = shift;
            collect(root);
            for (AstNode node : nodes) declare(node);
            for (AstNode node : nodes) giveValues(node);
        }

        static Code of(String source) {
            AstRoot root = parse(source);
            if (root != null) return new Code(source, root, 0);
            root = parse(AS_FUNCTION + source + "\n})");
            return root == null ? null : new Code(source, root, AS_FUNCTION.length());
        }

        private void collect(AstNode from) {
            from.visit(node -> {
                nodes.add(node);
                if (node instanceof FunctionNode f && f.getDefaultParams() != null) {
                    for (Object o : f.getDefaultParams()) {
                        if (!(o instanceof AstNode value)) continue;
                        holders.put(value, f);
                        collect(value);
                    }
                }
                return true;
            });
        }

        Result result() {
            StringBuilder out = new StringBuilder(source);
            // From the end: the positions before stay right
            edits.descendingMap().forEach((start, edit) -> out.replace(start, edit.end(), edit.text()));
            return new Result(out.toString(), places, stuck);
        }

        // ---- Variables of the script ----

        private AstNode above(AstNode node) {
            return holders.containsKey(node) ? holders.get(node) : node.getParent();
        }

        private void declare(AstNode node) {
            if (node instanceof VariableDeclaration all) {
                // As this engine does: `const` lives in the whole function, as `var`
                AstNode scope = all.getType() == Token.LET ? blockOf(all) : functionOf(all);
                for (VariableInitializer one : all.getVariables()) declare(scope, one.getTarget());
            } else if (node instanceof FunctionNode f) {
                for (AstNode param : f.getParams()) declare(f, param);
                if (f.getFunctionName() != null) {
                    AstNode scope = f.getFunctionType() == FunctionNode.FUNCTION_STATEMENT ? functionOf(above(f)) : f;
                    declare(scope, f.getFunctionName());
                }
            } else if (node instanceof CatchClause c) {
                declare(c, c.getVarName());
            }
        }

        private void declare(AstNode scope, AstNode target) {
            for (Name name : namesIn(target)) variables.computeIfAbsent(scope, s -> new HashMap<>()).computeIfAbsent(name.getIdentifier(), s -> new ArrayList<>());
        }

        /** The variables that `target` gives a value to: several in `{a, b: c} = x`. */
        private static List<Name> namesIn(AstNode target) {
            List<Name> out = new ArrayList<>();
            target = bare(target);
            if (target instanceof Name name) out.add(name);
            else if (target instanceof Assignment withDefault) out.addAll(namesIn(withDefault.getLeft()));
            else if (target instanceof ArrayLiteral all) for (AstNode one : all.getElements()) out.addAll(namesIn(one));
            else if (target instanceof ObjectLiteral all) for (AbstractObjectProperty one : all.getElements()) if (one instanceof ObjectProperty p) out.addAll(namesIn(p.getValue()));
            return out;
        }

        private AstNode functionOf(AstNode node) {
            while (node != null && !(node instanceof FunctionNode)) node = above(node);
            return node == null ? root : node;
        }

        private AstNode blockOf(AstNode node) {
            for (AstNode up = above(node); up != null; up = above(up)) if (up instanceof Scope || up instanceof Block || up instanceof SwitchStatement) return up;
            return root;
        }

        private void giveValues(AstNode node) {
            if (node instanceof VariableInitializer one) {
                if (bare(one.getTarget()) instanceof Name name) {
                    if (one.getInitializer() != null) valuesOf(name).add(one.getInitializer());
                } else unknown(one.getTarget());
            } else if (node instanceof Assignment to) {
                if (to.getOperator() == Token.ASSIGN && bare(to.getLeft()) instanceof Name name) valuesOf(name).add(to.getRight());
                else unknown(to.getLeft());
            } else if (node instanceof ForInLoop loop) {
                if (loop.getIterator() instanceof VariableDeclaration all) for (VariableInitializer one : all.getVariables()) unknown(one.getTarget());
                else unknown(loop.getIterator());
            } else if (node instanceof CatchClause c) {
                for (Name name : namesIn(c.getVarName())) variables.get(c).get(name.getIdentifier()).add(null);
            } else if (node instanceof FunctionNode f) {
                for (AstNode param : f.getParams()) for (Name name : namesIn(param)) variables.get(f).get(name.getIdentifier()).add(null);
                if (f.getFunctionName() != null && f.getFunctionType() == FunctionNode.FUNCTION_STATEMENT) {
                    variables.get(functionOf(above(f))).get(f.getFunctionName().getIdentifier()).add(f);
                }
            }
        }

        private void unknown(AstNode target) {
            for (Name name : namesIn(target)) valuesOf(name).add(null);
        }

        private List<AstNode> declared(Name name) {
            for (AstNode up = name; up != null; up = above(up)) {
                Map<String, List<AstNode>> here = variables.get(up);
                if (here != null && here.containsKey(name.getIdentifier())) return here.get(name.getIdentifier());
            }
            return null;
        }

        private List<AstNode> valuesOf(Name name) {
            List<AstNode> own = declared(name);
            return own != null ? own : globals.computeIfAbsent(name.getIdentifier(), n -> new ArrayList<>());
        }

        /** `path` read from a name that BIRT gives, not from a variable of the script. */
        boolean isPath(AstNode node, String... path) {
            for (int i = path.length - 1; i > 0; i--) {
                if (!path[i].equals(memberOf(node))) return false;
                node = targetOf(node);
            }
            return node instanceof Name name && path[0].equals(name.getIdentifier()) && declared(name) == null;
        }

        /** A plain object, a list, a function... that the script made: BIRT knows nothing of its names. */
        boolean isOwn(AstNode node) {
            return isOwn(node, 8);
        }

        private boolean isOwn(AstNode node, int depth) {
            node = bare(node);
            if (node == null || depth == 0) return false;
            if (node instanceof ObjectLiteral || node instanceof ArrayLiteral || node instanceof FunctionNode || node instanceof StringLiteral || node instanceof NumberLiteral) return true;
            if (node instanceof NewExpression made) {
                return made.getTarget() instanceof Name type && (declared(type) != null || Set.of("Object", "Array", "Map", "Set").contains(type.getIdentifier()));
            }
            if (node instanceof Name name) return allOwn(valuesOf(name), depth);
            if (memberOf(node) == null || !isOwn(targetOf(node), depth - 1)) return false;
            List<AstNode> held = heldBy(targetOf(node), memberOf(node));
            return held.isEmpty() || allOwn(held, depth);
        }

        private boolean allOwn(List<AstNode> values, int depth) {
            return !values.isEmpty() && values.stream().allMatch(value -> isOwn(value, depth - 1));
        }

        /** What an object written in the script has under a name. */
        private List<AstNode> heldBy(AstNode object, String name) {
            List<AstNode> out = new ArrayList<>();
            for (AstNode value : object instanceof Name variable ? valuesOf(variable) : List.of(object)) {
                if (!(bare(value) instanceof ObjectLiteral all)) continue;
                for (AbstractObjectProperty one : all.getElements()) {
                    if (!(one instanceof ObjectProperty p)) continue;
                    if (name.equals(p.getKey() instanceof Name key ? key.getIdentifier() : textOf(p.getKey()))) out.add(p.getValue());
                }
            }
            return out;
        }

        boolean isOwnMethod(FunctionCall call) {
            AstNode called = bare(call.getTarget());
            return called instanceof Name name ? declared(name) != null : isOwn(targetOf(called));
        }

        /** `this.getRowData()`, and the variables that only hold it. */
        boolean isRowData(AstNode node) {
            return isRowData(node, 8);
        }

        private boolean isRowData(AstNode node, int depth) {
            node = bare(node);
            if (node == null || depth == 0) return false;
            if (node instanceof Name name) return !valuesOf(name).isEmpty() && valuesOf(name).stream().allMatch(value -> isRowData(value, depth - 1));
            return "getRowData".equals(methodOf(node)) && firstArgument(node) == null
                && receiverOf(node) instanceof KeywordLiteral self && self.getType() == Token.THIS;
        }

        // ---- Changes ----

        private int startOf(AstNode node) {
            return node.getAbsolutePosition() - shift;
        }

        /** Writes a text of the code again, between the same quotes. */
        void write(AstNode literal, String text, int count) {
            literal = bare(literal);
            places += count;
            int start = startOf(literal);
            int end = start + literal.getLength();
            if (start < 0 || end > source.length() || end - start < 2 || "\"'`".indexOf(source.charAt(start)) < 0 || source.charAt(end - 1) != source.charAt(start)) {
                stuck = true;
                return;
            }
            char quote = source.charAt(start);
            edits.put(start, new Edit(end, ExpressionService.quoted(text, quote == '`' ? '"' : quote)));
        }

        private void writeName(Name name, String text) {
            places++;
            int start = startOf(name);
            edits.put(start, new Edit(endOfName(start), ExpressionService.quoted(text, '"')));
        }

        /** The same for a text that is code, already changed by `inside`. */
        void writeCode(AstNode literal, Result inside) {
            if (inside.places() == 0) return;
            int start = startOf(bare(literal));
            String raw = source.substring(start, start + bare(literal).getLength());
            // Another sign written with a backslash would not come back as it was
            if (inside.stuck() || raw.replaceAll("\\\\[\"'\\\\]", "").indexOf('\\') >= 0) {
                places += inside.places();
                stuck = true;
            } else write(literal, inside.text(), inside.places());
        }

        /** `a.Old` becomes `a["New"]`, as the new name may have any sign. */
        void renameMember(AstNode node, String name) {
            if (node instanceof ElementGet get) {
                write(get.getElement(), name, 1);
                return;
            }
            places++;
            PropertyGet get = (PropertyGet) node;
            int dot = startOf(get) + get.getOperatorPosition();
            String sign = source.startsWith("?.", dot) ? "?." : ".";
            int start = startOf(get.getProperty());
            int end = endOfName(start);
            if (!source.startsWith(sign, dot) || start < dot + sign.length() || end == start) {
                stuck = true;
                return;
            }
            // A comment may be there
            String between = source.substring(dot + sign.length(), start);
            edits.put(dot, new Edit(end, (sign.length() > 1 ? sign : "") + "[" + (between.isBlank() ? "" : between) + ExpressionService.quoted(name, '"') + "]"));
        }

        private static final Pattern NAME = Pattern.compile("(?:\\\\u(?:[0-9a-fA-F]{4}|\\{[0-9a-fA-F]+})|[$\\p{javaUnicodeIdentifierPart}])*");

        /** The parser gives the length of the name, not of the way it is written. */
        private int endOfName(int start) {
            var name = NAME.matcher(source).region(start, source.length());
            return name.lookingAt() ? name.end() : start;
        }
    }

    // ---- Charts -------------------------------------------------------------

    /** If one of the texts of a chart passes. It keeps its formulas and scripts there, some of them in more XML. */
    static boolean anyInXml(String xml, Predicate<String> passes) {
        org.w3c.dom.NodeList all;
        try {
            javax.xml.parsers.DocumentBuilder builder = safeXml().newDocumentBuilder();
            builder.setErrorHandler(null);
            all = builder.parse(new org.xml.sax.InputSource(new java.io.StringReader(xml.strip()))).getElementsByTagName("*");
        } catch (org.xml.sax.SAXException | java.io.IOException | javax.xml.parsers.ParserConfigurationException e) {
            return passes.test(xml);
        }
        for (int i = 0; i < all.getLength(); i++) {
            org.w3c.dom.Element e = (org.w3c.dom.Element) all.item(i);
            StringBuilder own = new StringBuilder();
            for (org.w3c.dom.Node n = e.getFirstChild(); n != null; n = n.getNextSibling()) if (n instanceof org.w3c.dom.Text t) own.append(t.getData());
            List<String> texts = new ArrayList<>(List.of(own.toString()));
            for (int a = 0; a < e.getAttributes().getLength(); a++) texts.add(e.getAttributes().item(a).getNodeValue());
            // What BIRT shows as it is
            if (ExpressionType.CONSTANT.equals(e.getAttribute("type"))) continue;
            for (String text : texts) {
                if (!text.isBlank() && (text.strip().startsWith("<") ? anyInXml(text, passes) : passes.test(text))) return true;
            }
        }
        return false;
    }

    static javax.xml.parsers.DocumentBuilderFactory safeXml() throws javax.xml.parsers.ParserConfigurationException {
        javax.xml.parsers.DocumentBuilderFactory factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        return factory;
    }
}
