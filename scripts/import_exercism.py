#!/usr/bin/env python3
"""
Imports Exercism's Java practice exercises (MIT licence) into the arena's coding library.

Usage: python3 -I scripts/import_exercism.py <path-to-exercism-java-checkout> <output.json>

For every active exercise it builds a CODING question in "junit" mode (the exercise's own test class runs
against the candidate's code through the arena test kit), then VERIFIES it with the same compiler jar and
test kit the browser uses: the reference solution must pass every test, and the starter must compile.
Exercises that fail verification are left out and listed in the report.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ECJ = os.path.join(ROOT, 'public', 'compiler', 'ecj.jar')
TESTKIT = os.path.join(ROOT, 'public', 'compiler', 'arena-testkit.jar')
ENV = {k: v for k, v in os.environ.items() if k not in ('JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS')}

TOPIC_RULES = [
    (r'binary-search-tree|zipper|pov|satellite|tree-building|^tree', 'DSA.TREES_BST'),
    (r'linked-list|list-ops|simple-linked', 'DSA.LINKED_LISTS'),
    (r'^binary-search$', 'DSA.BINARY_SEARCH'),
    (r'circular-buffer|matching-brackets|forth|stack', 'DSA.STACKS_QUEUES'),
    (r'change|knapsack|book-store|dynamic', 'DSA.DP'),
    (r'queen|sudoku|alphametics|word-search|kill', 'DSA.BACKTRACKING'),
    (r'connect|dominoes|go-counting|minesweeper|flood|maze|knight|rectangles|transpose|spiral|saddle|matrix|game-of-life|flatten', 'DSA.GRAPHS'),
    (r'parallel-letter|bank-account', 'ADVANCED_JAVA.SYNC_LOCKS'),
    (r'hangman|reactive|react$', 'CORE_JAVA.STREAMS'),
    (r'custom-set|etl|word-count|anagram|isogram|pangram|nucleotide|sum-of-multiples|dnd|grade-school|kindergarten|tournament|robot-name|high-scores|allergies|resistor', 'CORE_JAVA.COLLECTIONS'),
    (r'acronym|bob|reverse|rna|pig-latin|atbash|cipher|rotational|rail-fence|crypto|diamond|proverb|series|phrase|run-length|scrabble|two-fer|hello|raindrops|isbn|luhn|wordy|say|roman|ocr|pangram|micro-blog|bottle|twelve-days|house|food-chain|markdown|ledger|word|text|string|translation|protein|hamming|mask|diff', 'CORE_JAVA.STRINGS'),
    (r'clock|robot|space-age|triangle|queen-attack|complex|rational|darts|gigasecond|meetup|bank|grains|yacht|poker|camicia', 'CORE_JAVA.OOP'),
]
PRACTICE_TOPIC = {
    'strings': 'CORE_JAVA.STRINGS', 'chars': 'CORE_JAVA.STRINGS', 'maps': 'CORE_JAVA.HASHMAP', 'lists': 'CORE_JAVA.COLLECTIONS',
    'arrays': 'DSA.ARRAYS_STRINGS', 'sets': 'CORE_JAVA.COLLECTIONS', 'generic-types': 'CORE_JAVA.GENERICS', 'exceptions': 'CORE_JAVA.EXCEPTIONS',
    'classes': 'CORE_JAVA.OOP', 'constructors': 'CORE_JAVA.OOP', 'enums': 'CORE_JAVA.OOP', 'datetime': 'CORE_JAVA.MODERN_JAVA',
}


def topic_for(slug, practices):
    for p in practices:
        if p in PRACTICE_TOPIC:
            return PRACTICE_TOPIC[p]
    for pattern, topic in TOPIC_RULES:
        if re.search(pattern, slug):
            return topic
    return 'DSA.ARRAYS_STRINGS'


def level_for(difficulty):
    # Exercism difficulty 1-10 → arena levels L1-L5 and difficulty 1-5
    return f"L{min(5, (difficulty + 1) // 2)}", max(1, min(5, (difficulty + 1) // 2))


TOP_LEVEL_PUBLIC = re.compile(r'^public\s+((?:final\s+|abstract\s+|sealed\s+|non-sealed\s+|static\s+)*(?:class|interface|enum|record|@interface)\s)', re.M)
TYPE_NAME = re.compile(r'^(?:public\s+)?(?:final\s+|abstract\s+|sealed\s+|non-sealed\s+)*(?:class|interface|enum|record)\s+(\w+)', re.M)


def merge(files, primary):
    """Merge several Java files into one compilation unit named after `primary` (only it stays public)."""
    imports, bodies = [], []
    for name in sorted(files, key=lambda n: (n != primary, n)):
        src = files[name]
        for line in re.findall(r'^import\s+[^;]+;', src, re.M):
            if line not in imports:
                imports.append(line)
        body = re.sub(r'^import\s+[^;]+;\s*\n?', '', src, flags=re.M).strip()
        if name != primary:
            body = TOP_LEVEL_PUBLIC.sub(r'\1', body)
        bodies.append(body)
    head = '\n'.join(imports)
    return (head + '\n\n' if head else '') + '\n\n'.join(bodies) + '\n'


def read_dir(path):
    out = {}
    if os.path.isdir(path):
        for f in sorted(os.listdir(path)):
            if f.endswith('.java'):
                with open(os.path.join(path, f), encoding='utf-8') as fh:
                    out[f] = fh.read()
    return out


def test_methods(src):
    """Test methods in source order, with @DisplayName when present."""
    methods = []
    for m in re.finditer(r'@Test\b(?:\([^)]*\))?((?:\s*@\w+(?:\([^)]*\))?)*)\s*(?:public\s+)?void\s+(\w+)\s*\(\s*\)', src):
        annotations = m.group(1)
        dn = re.search(r'@DisplayName\("((?:[^"\\]|\\.)*)"\)', annotations)
        # @DisplayName can also come before @Test
        if not dn:
            before = src[max(0, m.start() - 300):m.start()]
            prev = re.findall(r'@DisplayName\("((?:[^"\\]|\\.)*)"\)\s*(?:@\w+(?:\([^)]*\))?\s*)*$', before)
            name = prev[-1] if prev else None
        else:
            name = dn.group(1)
        methods.append({'method': m.group(2), 'name': (name or re.sub(r'(?<!^)(?=[A-Z])', ' ', m.group(2)).lower())})
    return methods


def runner_main(test_class, methods):
    names = ', '.join(json.dumps(m['method']) for m in methods)
    return f'public class Main {{\n  public static void main(String[] args) {{\n    arena.TestRunner.run({test_class}.class, {names});\n  }}\n}}\n'


def compile_and_run(files, run=True):
    with tempfile.TemporaryDirectory() as d:
        paths = []
        for name, content in files.items():
            p = os.path.join(d, 'src', name)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'w', encoding='utf-8') as fh:
                fh.write(content)
            paths.append(p)
        out = os.path.join(d, 'out')
        c = subprocess.run(['java', '-cp', ECJ, 'arena.ArenaCompiler', '-21', '-proc:none', '-nowarn', '-Xemacs', '-encoding', 'UTF-8',
                            '-cp', TESTKIT, '-d', out, *paths], capture_output=True, text=True, env=ENV, timeout=120)
        if c.returncode != 0:
            return False, (c.stdout + c.stderr).replace(d, '')[-1500:]
        if not run:
            return True, ''
        try:
            r = subprocess.run(['java', '-Xmx256m', '-cp', out + os.pathsep + TESTKIT, 'Main'], capture_output=True, text=True, env=ENV, timeout=60)
        except subprocess.TimeoutExpired:
            return False, 'timeout'
        return True, r.stdout


def build(ex, base):
    slug = ex['slug']
    d = os.path.join(base, 'exercises', 'practice', slug)
    docs = ''
    for f in ('introduction.md', 'instructions.md', 'instructions.append.md'):
        p = os.path.join(d, '.docs', f)
        if os.path.exists(p):
            with open(p, encoding='utf-8') as fh:
                docs += fh.read().strip() + '\n\n'
    stub = read_dir(os.path.join(d, 'src', 'main', 'java'))
    ref = read_dir(os.path.join(d, '.meta', 'src', 'reference', 'java'))
    tests = read_dir(os.path.join(d, 'src', 'test', 'java'))
    if not ref or len(tests) != 1 or not stub:
        return None, f'{slug}: unsupported layout (ref={len(ref)}, tests={len(tests)}, stub={len(stub)})'
    test_name, test_src = next(iter(tests.items()))
    test_class = test_name[:-5]
    methods = test_methods(test_src)
    if not methods:
        return None, f'{slug}: no @Test methods found'
    # the file the candidate edits: the stub's class that the tests use most
    primary = max(stub, key=lambda n: (len(re.findall(r'\b' + re.escape(n[:-5]) + r'\b', test_src)), -len(n)))
    if 'Main.java' in stub or 'Main.java' in ref:
        return None, f'{slug}: has its own Main class'
    starter = merge(stub, primary) if len(stub) > 1 else stub[primary]
    ref_primary = primary if primary in ref else next(iter(ref))
    reference = merge(ref, ref_primary) if len(ref) > 1 else ref[ref_primary]
    main = runner_main(test_class, methods)

    ok, out = compile_and_run({primary: reference, test_name: test_src, 'Main.java': main})
    if not ok:
        return None, f'{slug}: reference does not compile: {out[:300]}'
    results = re.findall(r'^@@CASE (\d+) (PASS|FAIL|ERROR)(.*)$', out, re.M)
    passed = sum(1 for r in results if r[1] == 'PASS')
    if passed != len(methods) or '@@DONE' not in out:
        bad = [r for r in results if r[1] != 'PASS'][:2]
        return None, f'{slug}: reference passes {passed}/{len(methods)} {bad}'
    starter_ok, starter_out = compile_and_run({primary: starter, test_name: test_src, 'Main.java': main}, run=False)
    if not starter_ok:
        return None, f'{slug}: starter does not compile with the tests: {starter_out[:200]}'

    level, difficulty = level_for(ex.get('difficulty', 3))
    topic = topic_for(slug, ex.get('practices', []))
    body = docs.strip() + f"\n\n---\n*From the [Exercism Java track](https://exercism.org/tracks/java/exercises/{slug}) (MIT licence). Edit `{primary}`; {len(methods)} tests run against it.*"
    q = {
        'id': f'ex-{slug}',
        'topicCode': topic,
        'subjectCode': topic.split('.')[0],
        'type': 'CODING',
        'level': level,
        'difficulty': difficulty,
        'title': ex['name'],
        'body': body,
        'payload': {
            'kind': 'CODING', 'mode': 'junit', 'fileName': primary, 'testFileName': test_name, 'testClass': test_class,
            'testSource': test_src, 'signature': f'class {primary[:-5]}', 'methodName': '', 'starterCode': starter,
            'constraints': [], 'examples': [],
            'tests': [{'args': '', 'expected': '', 'hidden': False, 'name': m['name'], 'method': m['method']} for m in methods],
            'pattern': ', '.join(ex.get('practices', [])) or 'Practice exercise', 'expectedComplexity': '',
        },
        'idealAnswer': f"```java\n{reference.strip()}\n```\n\n*Reference solution from the Exercism Java track (MIT).*",
        'hints': [],
        'referenceSolution': reference,
        'library': 'exercism',
    }
    return q, None


def main():
    base, out_path = sys.argv[1], sys.argv[2]
    with open(os.path.join(base, 'config.json'), encoding='utf-8') as fh:
        config = json.load(fh)
    exercises = [e for e in config['exercises']['practice'] if e.get('status', 'active') != 'deprecated']
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda e: build(e, base), exercises))
    questions = sorted([q for q, _ in results if q], key=lambda q: (q['level'], q['id']))
    problems = [p for _, p in results if p]
    with open(out_path, 'w', encoding='utf-8') as fh:
        json.dump(questions, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'imported {len(questions)}/{len(exercises)} exercises → {out_path} ({os.path.getsize(out_path) // 1024} KB)')
    for p in problems:
        print('  skipped', p)


if __name__ == '__main__':
    main()
