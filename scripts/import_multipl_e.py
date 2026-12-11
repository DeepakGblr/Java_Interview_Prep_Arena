#!/usr/bin/env python3
"""
Imports the Java translations of HumanEval (OpenAI, MIT) and MBPP (Google, CC BY 4.0) produced by MultiPL-E
(BSD-3-Clause with a no-ML-training clause) into the arena's coding library.

Usage: python3 -I scripts/import_multipl_e.py <dir-with-vetted-translator-files> <multipl-e-datasets-dir> <output.json>

The translator files (generic_translator.py, base_language_translator.py, humaneval_to_java.py,
humaneval_to_cpp.py, terms.csv) are copied from MultiPL-E's dataset_builder into their own directory first;
they only transform text. Each problem becomes a CODING question for the arena's standard harness
(tests = Java argument/expected expressions). MultiPL-E has no Java reference solutions, so verification
here is: the starter + every test compile together with the browser's compiler. HumanEval problems show the
benchmark's original Python solution as the reference approach; MBPP problems have none.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

tools, datasets, out_path = (os.path.abspath(a) for a in sys.argv[1:4])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ECJ = os.path.join(ROOT, 'public', 'compiler', 'ecj.jar')
ENV = {k: v for k, v in os.environ.items() if k not in ('JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS')}
sys.path.insert(0, tools)
os.chdir(tools)  # the translator reads terms.csv from the working directory
import warnings  # noqa: E402
warnings.filterwarnings('ignore')
import generic_translator as g  # noqa: E402
import humaneval_to_java as hj  # noqa: E402

sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from harness import harness_main  # noqa: E402


def matching(s, i):
    """Index of the parenthesis closing the one at s[i] (skips string/char literals)."""
    depth, j, quote = 0, i, None
    while j < len(s):
        c = s[j]
        if quote:
            if c == '\\':
                j += 2
                continue
            if c == quote:
                quote = None
        elif c in '"\'':
            quote = c
        elif c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return -1


def strip_parens(e):
    e = e.strip()
    while e.startswith('(') and matching(e, 0) == len(e) - 1:
        e = e[1:-1].strip()
    return e


def parse_test(line, name):
    m = re.match(r'\s*assert\((.*)\);\s*$', line)
    if not m:
        return None
    expr = m.group(1).strip()
    if not expr.startswith(name + '('):
        return None
    close = matching(expr, len(name))
    args = expr[len(name) + 1:close]
    rest = expr[close + 1:].strip()
    if rest.startswith('.equals('):
        expected = rest[len('.equals('):-1] if rest.endswith(')') else None
    elif rest.startswith('=='):
        expected = rest[2:]
    else:
        return None
    if expected is None:
        return None
    return {'args': args.strip(), 'expected': strip_parens(expected)}


def describe(comments):
    """Comment lines → (markdown description, examples) with doctest pairs as examples."""
    text, examples, i = [], [], 0
    while i < len(comments):
        c = comments[i]
        if c.startswith('>>> '):
            out = comments[i + 1] if i + 1 < len(comments) and not comments[i + 1].startswith('>>>') else ''
            examples.append({'input': c[4:].strip(), 'output': strip_parens(out)})
            i += 2 if out else 1
            continue
        text.append(c)
        i += 1
    body = '\n'.join(text).strip()
    body = re.sub(r'(?m)^Example(s)?:?\s*$', '', body).strip()
    return body, examples


def topic_for(name, body, sig):
    t = f'{name} {body} {sig}'.lower()
    if re.search(r'optional<', t):
        return 'CORE_JAVA.OPTIONAL'
    if re.search(r'hashmap|dictionary|frequen|count of each|occurrence', t):
        return 'DSA.HASHING'
    if re.search(r'binary search', t):
        return 'DSA.BINARY_SEARCH'
    if re.search(r'string|word|char|vowel|palindrome|letter|sentence|substring', t):
        return 'CORE_JAVA.STRINGS'
    if re.search(r'stream', t):
        return 'CORE_JAVA.STREAMS'
    return 'DSA.ARRAYS_STRINGS'


def python_reference(path):
    src = Path(path).read_text(encoding='utf-8')
    m = re.search(r'### Canonical solution below ###\n(.*?)### Unit tests below ###', src, re.S)
    body = (m.group(1) if m else '').rstrip()
    sig = re.search(r'^def .*$', src, re.M)
    if not body.strip() or body.strip() == 'pass' or not sig:
        return None
    return sig.group(0) + '\n' + body


def compiles(files):
    with tempfile.TemporaryDirectory() as d:
        paths = []
        for name, content in files.items():
            p = os.path.join(d, name)
            with open(p, 'w', encoding='utf-8') as fh:
                fh.write(content)
            paths.append(p)
        c = subprocess.run(['java', '-cp', ECJ, 'arena.ArenaCompiler', '-21', '-proc:none', '-nowarn', '-Xemacs', '-encoding', 'UTF-8', '-d', os.path.join(d, 'o'), *paths],
                           capture_output=True, text=True, env=ENV, timeout=120)
        return c.returncode == 0, (c.stdout + c.stderr).replace(d, '')[-400:]


def build(path, source):
    m = re.match(r'(HumanEval|mbpp)_(\d+)_(.+)\.py$', path.name)
    num, entry = int(m.group(2)), m.group(3)
    try:
        r = g.translate_prompt_and_tests(path, hj.Translator(), 'transform', 'reworded')
    except Exception as e:  # translator can't express some Python types in Java
        return None, f'{path.name}: translator failed ({type(e).__name__})'
    if not r:
        return None, f'{path.name}: not translatable'
    prompt, tests_src = r
    if 'org.javatuples' in tests_src or re.search(r'\b(Pair|Triplet|Quartet|Unit)<', prompt + tests_src):
        return None, f'{path.name}: needs the javatuples library'
    sig_m = re.search(r'^\s*(public static .+?)\s*\{\s*$', prompt, re.M)
    if not sig_m:
        return None, f'{path.name}: no method signature'
    signature = sig_m.group(1).strip()
    name = re.search(r'(\w+)\s*\(', signature).group(1)
    comments = [re.sub(r'^\s*// ?', '', l) for l in prompt.splitlines() if l.strip().startswith('//')]
    body, examples = describe(comments)
    tests = [t for t in (parse_test(l, name) for l in tests_src.splitlines() if 'assert(' in l) if t]
    if len(tests) < 2:
        return None, f'{path.name}: fewer than 2 parsable tests'
    visible = 2 if len(tests) >= 4 else 1
    for i, t in enumerate(tests):
        t['hidden'] = i >= visible
    if not examples:
        examples = [{'input': f"{name}({t['args']})", 'output': t['expected']} for t in tests[:visible]]
    imports = 'import java.util.*;\nimport java.util.stream.*;\nimport java.math.*;\n'
    doc = '\n'.join(f'    // {c}' for c in comments if not c.startswith('>>>'))
    starter = f'{imports}\nclass Solution {{\n{doc}\n    {signature} {{\n        // TODO\n        throw new UnsupportedOperationException("TODO");\n    }}\n}}\n'
    payload = {
        'kind': 'CODING', 'signature': signature, 'methodName': name, 'starterCode': starter,
        'constraints': [], 'examples': examples, 'tests': tests,
        'compare': 'exact', 'pattern': 'Fundamentals', 'expectedComplexity': '',
    }
    ok, err = compiles({'Solution.java': starter, 'Main.java': harness_main(payload)})
    if not ok:
        return None, f'{path.name}: tests do not compile: {err[:160]}'
    is_he = source == 'humaneval'
    title = ' '.join(entry.split('_')).capitalize()
    py = python_reference(path) if is_he else None
    credit = ('*From HumanEval (OpenAI, MIT) via MultiPL-E\'s Java translation (BSD-3-Clause).*' if is_he
              else '*From MBPP (Google, CC BY 4.0) via MultiPL-E\'s Java translation (BSD-3-Clause).*')
    topic = topic_for(name, body, signature)
    q = {
        'id': f"{'he' if is_he else 'mbpp'}-{num}-{entry.replace('_', '-')}",
        'topicCode': topic, 'subjectCode': topic.split('.')[0], 'type': 'CODING',
        'level': 'L2' if is_he else 'L1', 'difficulty': 2 if is_he else 1,
        'title': title,
        'body': (body or f'Implement `{name}`.') + f"\n\n---\n{credit} No Java reference solution: tests decide.",
        'payload': payload,
        'hints': [],
        'library': 'humaneval' if is_he else 'mbpp',
    }
    if py:
        q['idealAnswer'] = f"Reference approach from the original benchmark (Python; no Java solution is provided):\n\n```python\n{py}\n```"
    return q, None


def main():
    jobs = [(p, 'humaneval') for p in sorted(Path(datasets, 'originals').glob('HumanEval_*.py'))]
    jobs += [(p, 'mbpp') for p in sorted(Path(datasets, 'mbpp-typed').glob('mbpp_*.py'))]
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda j: build(*j), jobs))
    qs = [q for q, _ in results if q]
    problems = [p for _, p in results if p]
    with open(out_path, 'w', encoding='utf-8') as fh:
        json.dump(qs, fh, ensure_ascii=False, separators=(',', ':'))
    he = sum(1 for q in qs if q['library'] == 'humaneval')
    print(f'imported {len(qs)}/{len(jobs)} ({he} HumanEval, {len(qs) - he} MBPP) → {out_path} ({os.path.getsize(out_path) // 1024} KB)')
    reasons = {}
    for p in problems:
        key = p.split(': ', 1)[1].split(' (')[0].split(':')[0]
        reasons[key] = reasons.get(key, 0) + 1
    print('skipped:', reasons)
    for p in problems[:8]:
        print('  e.g.', p[:200])


if __name__ == '__main__':
    main()
