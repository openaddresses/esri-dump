export type Expr = unknown;

export class Unsupported extends Error {}

export type FieldResolver = (name: string) => string;

interface Token {
    type: 'str' | 'num' | 'field' | 'id' | 'op';
    value: string;
}

interface Term {
    expr: Expr;
    text: boolean;
}

type Dialect = 'simple' | 'arcade';

class Cursor {
    tokens: Token[];
    pos = 0;

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    peek(offset = 0): Token | undefined {
        return this.tokens[this.pos + offset];
    }

    next(): Token {
        const token = this.tokens.at(this.pos++);
        if (!token) throw new Unsupported('Unexpected end of expression');
        return token;
    }

    isOp(value: string, offset = 0): boolean {
        const token = this.peek(offset);
        return token?.type === 'op' && token.value === value;
    }

    isWord(value: string, offset = 0): boolean {
        const token = this.peek(offset);
        return token?.type === 'id' && token.value.toUpperCase() === value;
    }

    expectOp(value: string): void {
        const token = this.next();
        if (token.type !== 'op' || token.value !== value) {
            throw new Unsupported(`Expected "${value}" but found "${token.value}"`);
        }
    }

    done(): boolean {
        return this.pos >= this.tokens.length;
    }
}

function readQuoted(input: string, start: number, backslash: boolean): { value: string; end: number } {
    const quote = input[start];
    let value = '';
    let i = start + 1;

    while (i < input.length) {
        const char = input[i];

        if (backslash && char === '\\' && i + 1 < input.length) {
            const escaped = input[i + 1];
            value += escaped === 'n' ? '\n' : escaped === 't' ? '\t' : escaped;
            i += 2;
        } else if (char === quote) {
            if (!backslash && input[i + 1] === quote) {
                value += quote;
                i += 2;
            } else {
                return { value, end: i + 1 };
            }
        } else {
            value += char;
            i++;
        }
    }

    throw new Unsupported('Unterminated string literal');
}

function tokenizeLabel(input: string, dialect: Dialect): Token[] {
    const tokens: Token[] = [];
    let i = 0;

    while (i < input.length) {
        const char = input[i];
        const rest = input.slice(i);
        let match: RegExpMatchArray | null;

        if (/\s/.test(char)) {
            i++;
        } else if (dialect === 'arcade' && (match = rest.match(/^\$feature\s*\.\s*([A-Za-z_]\w*)/))) {
            tokens.push({ type: 'field', value: match[1] });
            i += match[0].length;
        } else if (dialect === 'arcade' && (match = rest.match(/^\$feature\s*\[\s*(?:"([^"]*)"|'([^']*)')\s*\]/))) {
            tokens.push({ type: 'field', value: match[1] ?? match[2] });
            i += match[0].length;
        } else if (dialect === 'simple' && char === '[') {
            const end = input.indexOf(']', i);
            if (end === -1) throw new Unsupported('Unterminated field reference');
            tokens.push({ type: 'field', value: input.slice(i + 1, end).trim() });
            i = end + 1;
        } else if (char === '"' || (dialect === 'arcade' && char === '\'')) {
            const quoted = readQuoted(input, i, dialect === 'arcade');
            tokens.push({ type: 'str', value: quoted.value });
            i = quoted.end;
        } else if ((match = rest.match(/^\d+(\.\d+)?/))) {
            tokens.push({ type: 'num', value: match[0] });
            i += match[0].length;
        } else if ((match = rest.match(/^[A-Za-z_][\w.]*/))) {
            tokens.push({ type: 'id', value: match[0] });
            i += match[0].length;
        } else if ('(),+&'.includes(char)) {
            tokens.push({ type: 'op', value: char });
            i++;
        } else {
            throw new Unsupported(`Unexpected "${char}"`);
        }
    }

    return tokens;
}

function round(value: Expr, places: number): Expr {
    const num: Expr = ['to-number', value, 0];
    if (places <= 0) return ['round', num];
    const factor = 10 ** places;
    return ['/', ['round', ['*', num, factor]], factor];
}

const SIMPLE_FUNCTIONS = new Set(['UCASE', 'LCASE', 'ROUND']);
const ARCADE_FUNCTIONS = new Set(['UPPER', 'LOWER', 'ROUND', 'TEXT', 'CONCATENATE', 'DEFAULTVALUE', 'TRIM']);

function parseArgs(cursor: Cursor, dialect: Dialect, resolve: FieldResolver): Term[] {
    cursor.expectOp('(');
    const args: Term[] = [];

    if (!cursor.isOp(')')) {
        args.push(parseConcat(cursor, dialect, resolve));
        while (cursor.isOp(',')) {
            cursor.next();
            args.push(parseConcat(cursor, dialect, resolve));
        }
    }

    cursor.expectOp(')');
    return args;
}

function parseTerm(cursor: Cursor, dialect: Dialect, resolve: FieldResolver): Term {
    const token = cursor.next();

    if (token.type === 'str') return { expr: token.value, text: true };
    if (token.type === 'num') return { expr: Number(token.value), text: false };
    if (token.type === 'field') return { expr: ['get', resolve(token.value)], text: false };

    if (token.type === 'op' && token.value === '(') {
        const inner = parseConcat(cursor, dialect, resolve);
        cursor.expectOp(')');
        return inner;
    }

    if (token.type !== 'id') throw new Unsupported(`Unexpected "${token.value}"`);

    const name = token.value.toUpperCase();

    if (name === (dialect === 'simple' ? 'NEWLINE' : 'TEXTFORMATTING.NEWLINE')) {
        return { expr: '\n', text: true };
    }

    const known = dialect === 'simple' ? SIMPLE_FUNCTIONS : ARCADE_FUNCTIONS;
    if (!known.has(name) || !cursor.isOp('(')) {
        throw new Unsupported(`Unsupported token "${token.value}"`);
    }

    const args = parseArgs(cursor, dialect, resolve);
    if (args.length === 0) throw new Unsupported(`${token.value}() requires an argument`);

    switch (name) {
        case 'UCASE':
        case 'UPPER':
            if (args.length !== 1) break;
            return { expr: ['upcase', ['to-string', args[0].expr]], text: true };
        case 'LCASE':
        case 'LOWER':
            if (args.length !== 1) break;
            return { expr: ['downcase', ['to-string', args[0].expr]], text: true };
        case 'ROUND': {
            if (args.length > 2) break;
            const places = args[1]?.expr ?? 0;
            if (typeof places !== 'number') break;
            return { expr: round(args[0].expr, places), text: false };
        }
        case 'TEXT':
        case 'TRIM':
            if (args.length !== 1) break;
            return { expr: ['to-string', args[0].expr], text: true };
        case 'CONCATENATE':
            return { expr: concat(args), text: true };
        case 'DEFAULTVALUE':
            if (args.length !== 2) break;
            return { expr: ['coalesce', args[0].expr, args[1].expr], text: args[1].text };
    }

    throw new Unsupported(`Unsupported use of ${token.value}()`);
}

function isArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
}

function concat(terms: Term[]): Expr {
    if (terms.length === 1) return terms[0].expr;

    const parts: Expr[] = ['concat'];
    for (const term of terms) {
        if (isArray(term.expr) && term.expr[0] === 'concat') parts.push(...term.expr.slice(1));
        else parts.push(term.expr);
    }
    return parts;
}

function parseConcat(cursor: Cursor, dialect: Dialect, resolve: FieldResolver): Term {
    const terms = [parseTerm(cursor, dialect, resolve)];
    let ambiguous = false;

    for (;;) {
        if (cursor.isOp('+')) {
            ambiguous = true;
        } else if (dialect !== 'simple' || !(cursor.isOp('&') || cursor.isWord('CONCAT'))) {
            break;
        }

        cursor.next();
        terms.push(parseTerm(cursor, dialect, resolve));
    }

    if (terms.length === 1) return terms[0];

    if (ambiguous && !terms.some((term) => term.text)) {
        throw new Unsupported('"+" between non-text values may be arithmetic');
    }

    return { expr: concat(terms), text: true };
}

function parseLabel(input: string, dialect: Dialect, resolve: FieldResolver): Expr {
    const cursor = new Cursor(tokenizeLabel(input, dialect));
    if (cursor.done()) throw new Unsupported('Empty expression');

    const term = parseConcat(cursor, dialect, resolve);
    if (!cursor.done()) throw new Unsupported(`Unexpected "${cursor.next().value}"`);

    return typeof term.expr === 'string' ? ['literal', term.expr] : term.expr;
}

/**
 * Simple label expression, e.g. `[NAME] CONCAT NEWLINE CONCAT UCASE([TYPE])`
 */
export function parseSimpleLabel(input: string, resolve: FieldResolver): Expr {
    return parseLabel(input, 'simple', resolve);
}

/**
 * Single-expression Arcade, e.g. `$feature.NAME + TextFormatting.NewLine + Upper($feature["TYPE"])`
 */
export function parseArcadeLabel(input: string, resolve: FieldResolver): Expr {
    return parseLabel(input, 'arcade', resolve);
}

/**
 * Template label, e.g. `{NAME} ({TYPE})`
 */
export function parseTemplateLabel(input: string, resolve: FieldResolver): Expr {
    const terms: Term[] = [];
    const re = /\{([^{}]+)\}|([^{}]+)/g;
    let match: RegExpExecArray | null;

    while ((match = re.exec(input)) !== null) {
        if (match[1]) terms.push({ expr: ['get', resolve(match[1].trim())], text: false });
        else terms.push({ expr: match[2], text: true });
    }

    if (terms.length === 0) throw new Unsupported('Empty expression');

    const expr = concat(terms);
    return typeof expr === 'string' ? ['literal', expr] : expr;
}

/**
 * Field referenced by a trivial Arcade expression such as `$feature.NAME`
 */
export function arcadeField(input: unknown): string | undefined {
    if (typeof input !== 'string') return undefined;

    try {
        const tokens = tokenizeLabel(input, 'arcade');
        if (tokens.length === 1 && tokens[0].type === 'field') return tokens[0].value;
    } catch {
        return undefined;
    }

    return undefined;
}

const COMPARISONS = ['<>', '!=', '<=', '>=', '=', '<', '>'];
const SQL_KEYWORDS = new Set(['AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN']);

function tokenizeWhere(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;

    while (i < input.length) {
        const char = input[i];
        const rest = input.slice(i);
        let match: RegExpMatchArray | null;

        if (/\s/.test(char)) {
            i++;
        } else if (char === '\'') {
            const quoted = readQuoted(input, i, false);
            tokens.push({ type: 'str', value: quoted.value });
            i = quoted.end;
        } else if (char === '"') {
            const quoted = readQuoted(input, i, false);
            tokens.push({ type: 'field', value: quoted.value });
            i = quoted.end;
        } else if (char === '[') {
            const end = input.indexOf(']', i);
            if (end === -1) throw new Unsupported('Unterminated field reference');
            tokens.push({ type: 'field', value: input.slice(i + 1, end).trim() });
            i = end + 1;
        } else if ((match = rest.match(/^\d+(\.\d+)?/)) || (match = rest.match(/^\.\d+/))) {
            tokens.push({ type: 'num', value: match[0] });
            i += match[0].length;
        } else if ((match = rest.match(/^[A-Za-z_][\w.]*/))) {
            tokens.push({ type: 'id', value: match[0] });
            i += match[0].length;
        } else {
            const op = COMPARISONS.find((candidate) => rest.startsWith(candidate));
            if (op) {
                tokens.push({ type: 'op', value: op });
                i += op.length;
            } else if ('(),-'.includes(char)) {
                tokens.push({ type: 'op', value: char });
                i++;
            } else {
                throw new Unsupported(`Unexpected "${char}"`);
            }
        }
    }

    return tokens;
}

interface Operand {
    expr: Expr;
    literal?: string | number;
}

function parseLiteral(cursor: Cursor): string | number {
    let sign = 1;
    if (cursor.isOp('-')) {
        cursor.next();
        sign = -1;
    }

    const token = cursor.next();
    if (token.type === 'num') return sign * Number(token.value);
    if (token.type === 'str' && sign === 1) return token.value;

    throw new Unsupported(`Expected a literal but found "${token.value}"`);
}

function parseOperand(cursor: Cursor, resolve: FieldResolver): Operand {
    const token = cursor.peek();
    if (!token) throw new Unsupported('Unexpected end of expression');

    if (token.type === 'num' || token.type === 'str' || (token.type === 'op' && token.value === '-')) {
        const literal = parseLiteral(cursor);
        return { expr: literal, literal };
    }

    cursor.next();

    if (token.type === 'field') return { expr: ['get', resolve(token.value)] };

    if (token.type === 'id') {
        const name = token.value.toUpperCase();

        if (cursor.isOp('(')) {
            if (name !== 'UPPER' && name !== 'LOWER') {
                throw new Unsupported(`Unsupported function ${token.value}()`);
            }

            cursor.next();
            const inner = parseOperand(cursor, resolve);
            cursor.expectOp(')');
            return { expr: [name === 'UPPER' ? 'upcase' : 'downcase', ['to-string', inner.expr]] };
        }

        if (SQL_KEYWORDS.has(name)) throw new Unsupported(`Unexpected ${name}`);
        if (cursor.peek()?.type === 'str') throw new Unsupported(`Unsupported ${token.value} literal`);

        return { expr: ['get', resolve(token.value)] };
    }

    throw new Unsupported(`Unexpected "${token.value}"`);
}

function typed(operand: Operand, literal: string | number): Expr {
    return ['==', ['typeof', operand.expr], typeof literal === 'number' ? 'number' : 'string'];
}

function compare(op: string, left: Operand, right: Operand): Expr {
    if (left.literal !== undefined && right.literal !== undefined) {
        const a = left.literal;
        const b = right.literal;
        switch (op) {
            case '=': return a === b;
            case '<>':
            case '!=': return a !== b;
            case '<': return a < b;
            case '<=': return a <= b;
            case '>': return a > b;
            default: return a >= b;
        }
    }

    if (op === '=') return ['==', left.expr, right.expr];
    if (op === '<>' || op === '!=') return ['!=', left.expr, right.expr];

    const guards: Expr[] = [];
    if (right.literal !== undefined) guards.push(typed(left, right.literal));
    if (left.literal !== undefined) guards.push(typed(right, left.literal));

    const comparison: Expr = [op, left.expr, right.expr];
    return guards.length > 0 ? ['all', ...guards, comparison] : comparison;
}

function like(operand: Operand, pattern: string): Expr {
    const text: Expr = ['to-string', operand.expr];
    const leading = pattern.startsWith('%');
    const trailing = pattern.length > 1 && pattern.endsWith('%');
    const body = pattern.slice(leading ? 1 : 0, trailing ? -1 : undefined);

    if (/[%_]/.test(body)) throw new Unsupported(`Unsupported LIKE pattern '${pattern}'`);

    if (leading && trailing) return ['in', body, text];
    if (trailing) return ['==', ['slice', text, 0, body.length], body];
    if (leading) return ['==', ['slice', text, ['max', ['-', ['length', text], body.length], 0]], body];
    return ['==', operand.expr, body];
}

function parsePredicate(cursor: Cursor, resolve: FieldResolver): Expr {
    if (cursor.isOp('(')) {
        cursor.next();
        const inner = parseOr(cursor, resolve);
        cursor.expectOp(')');
        return inner;
    }

    const left = parseOperand(cursor, resolve);

    if (cursor.isWord('IS')) {
        cursor.next();
        const negate = cursor.isWord('NOT');
        if (negate) cursor.next();
        if (!cursor.isWord('NULL')) throw new Unsupported('Expected NULL');
        cursor.next();
        return [negate ? '!=' : '==', left.expr, null];
    }

    const negate = cursor.isWord('NOT');
    if (negate) cursor.next();
    const wrap = (expr: Expr): Expr => negate ? ['!', expr] : expr;

    if (cursor.isWord('IN')) {
        cursor.next();
        cursor.expectOp('(');
        const values: Array<string | number> = [parseLiteral(cursor)];
        while (cursor.isOp(',')) {
            cursor.next();
            values.push(parseLiteral(cursor));
        }
        cursor.expectOp(')');
        return wrap(['in', left.expr, ['literal', values]]);
    }

    if (cursor.isWord('LIKE')) {
        cursor.next();
        const pattern = parseLiteral(cursor);
        if (typeof pattern !== 'string') throw new Unsupported('LIKE requires a string pattern');
        return wrap(like(left, pattern));
    }

    if (cursor.isWord('BETWEEN')) {
        cursor.next();
        const low = parseOperand(cursor, resolve);
        if (!cursor.isWord('AND')) throw new Unsupported('Expected AND');
        cursor.next();
        const high = parseOperand(cursor, resolve);
        return wrap(['all', compare('>=', left, low), compare('<=', left, high)]);
    }

    if (negate) throw new Unsupported('Unexpected NOT');

    const token = cursor.next();
    if (token.type !== 'op' || !COMPARISONS.includes(token.value)) {
        throw new Unsupported(`Unexpected "${token.value}"`);
    }

    return compare(token.value, left, parseOperand(cursor, resolve));
}

function parseNot(cursor: Cursor, resolve: FieldResolver): Expr {
    if (cursor.isWord('NOT')) {
        cursor.next();
        const inner = parseNot(cursor, resolve);
        return typeof inner === 'boolean' ? !inner : ['!', inner];
    }

    return parsePredicate(cursor, resolve);
}

function combine(op: 'all' | 'any', parts: Expr[]): Expr {
    const neutral = op === 'all';
    if (parts.some((part) => part === !neutral)) return !neutral;

    const kept = parts.filter((part) => part !== neutral);
    if (kept.length === 0) return neutral;
    if (kept.length === 1) return kept[0];
    return [op, ...kept];
}

function parseAnd(cursor: Cursor, resolve: FieldResolver): Expr {
    const parts = [parseNot(cursor, resolve)];
    while (cursor.isWord('AND')) {
        cursor.next();
        parts.push(parseNot(cursor, resolve));
    }
    return combine('all', parts);
}

function parseOr(cursor: Cursor, resolve: FieldResolver): Expr {
    const parts = [parseAnd(cursor, resolve)];
    while (cursor.isWord('OR')) {
        cursor.next();
        parts.push(parseAnd(cursor, resolve));
    }
    return combine('any', parts);
}

/**
 * SQL-92 where clause subset: comparisons, AND / OR / NOT, IN, IS NULL, LIKE and BETWEEN
 */
export function parseWhere(input: string, resolve: FieldResolver): Expr {
    const cursor = new Cursor(tokenizeWhere(input));
    if (cursor.done()) return true;

    const expr = parseOr(cursor, resolve);
    if (!cursor.done()) throw new Unsupported(`Unexpected "${cursor.next().value}"`);

    return expr;
}
