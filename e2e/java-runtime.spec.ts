import { expect, test } from './fixtures'
import { useFakeCheerpJ } from './fakeCheerpJ'

// These drive the REAL public/runner.html and the served compiler jars; only the CheerpJ loader is replaced
// by a stand-in that forwards each cheerpjRunMain call to a local JVM (see fakeCheerpJ.ts).

test('Java 21: the served Eclipse compiler compiles and runs real code', async ({ app: page }) => {
  await useFakeCheerpJ(page)
  await page.goto('./#/settings#java-runtime')
  await page.getByRole('button', { name: 'Run check' }).click()
  await expect(page.getByText('Java 21 ready (runs in your browser)')).toBeVisible({ timeout: 60_000 })
  const stages = page.getByRole('list', { name: 'Java runtime start-up stages' })
  await expect(stages).toContainText('✓ Java 21 · compile')
  await expect(stages).toContainText('JDK classes from the runtime image')
  await page.getByRole('button', { name: 'Run self-test' }).click()
  await expect(page.getByText(/✔ sum=7 java=21/)).toBeVisible({ timeout: 30_000 })
})

test('falls back to Java 17 and the bundled JDK API jar when Java 21 cannot start', async ({ app: page }) => {
  await useFakeCheerpJ(page, { versions: [17], hideJrt: true })
  await page.goto('./#/settings')
  await page.getByRole('button', { name: 'Run check' }).click()
  await expect(page.getByText(/Java 17 .*ready/)).toBeVisible({ timeout: 60_000 })
  const stages = page.getByRole('list', { name: 'Java runtime start-up stages' })
  await expect(stages).toContainText('✗ Java 21 · start Java 21')
  await expect(stages).toContainText(/JDK classes from \S*compiler\/jdk21-api.jar/)
  await page.getByRole('button', { name: 'Run self-test' }).click()
  await expect(page.getByText(/✔ sum=7 java=/)).toBeVisible({ timeout: 30_000 }) // compiled at -17; the stand-in JVM is the local one
})

test('coding: examples really execute in the browser runtime (reference solution passes, starter fails)', async ({ app: page }) => {
  const reference = `import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            Integer j = seen.get(target - nums[i]);
            if (j != null) return new int[] { j, i };
            seen.put(nums[i], i);
        }
        throw new IllegalArgumentException("no solution");
    }
}`
  await useFakeCheerpJ(page)
  await page.addInitScript((code) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('arena.draft.seed-l01', code); sessionStorage.setItem('seeded', '1') } }, reference)
  await page.goto('./#/coding?q=seed-l01')
  await expect(page.getByText('Java 21 ready (runs in your browser)')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Run examples' }).click()
  await expect(page.getByRole('heading', { name: /Example run: 2\/2 passed/ })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('button', { name: 'Run examples' }).click()
  await expect(page.getByRole('heading', { name: /Example run: 0\/2 passed/ })).toBeVisible({ timeout: 30_000 })
})

test('download blocked: shows why, and stops after the first attempt', async ({ app: page }) => {
  await page.route('**/runner.html', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<script>parent.postMessage({ type: "stage", name: "download", ok: false, ms: 5, detail: "blocked" }, location.origin); parent.postMessage({ type: "unavailable", fatal: true, reason: "The CheerpJ runtime could not be downloaded from cjrtnc.leaningtech.com." }, location.origin)</script>',
  }))
  await page.goto('./#/settings')
  await page.getByRole('button', { name: 'Run check' }).click()
  await expect(page.getByText(/Why: The CheerpJ runtime could not be downloaded/)).toBeVisible()
  await expect(page.getByRole('list', { name: 'Java runtime start-up stages' }).getByRole('listitem')).toHaveCount(1)
})

test('library: find an Exercism exercise, run its own tests, and get graded with no AI connected', async ({ app: page }) => {
  const { readFileSync } = await import('node:fs')
  const twoFer = (JSON.parse(readFileSync('public/library/exercism.json', 'utf8')) as { id: string; referenceSolution: string }[]).find((q) => q.id === 'ex-two-fer')!
  await useFakeCheerpJ(page)
  await page.goto('./#/coding')
  await expect(page.getByRole('status').filter({ hasText: /\d{3,} problems/ })).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('Source').selectOption('exercism')
  await page.getByLabel('Search').fill('two-fer')
  await page.getByRole('button', { name: /Two Fer/ }).click()
  await expect(page.getByText('Java 21 ready (runs in your browser)')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/3 tests from the exercise \(TwoferTest\)/)).toBeVisible()
  await page.getByRole('button', { name: 'Run examples' }).click()
  await expect(page.getByRole('heading', { name: 'Example run: 0/3 passed' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('list', { name: 'Test results' })).toContainText('no name given')

  // paste the reference solution (as a user would) and submit: graded by the tests alone
  await page.evaluate((code) => localStorage.setItem('arena.draft.ex-two-fer', code), twoFer.referenceSolution)
  await page.reload()
  await expect(page.getByText('Java 21 ready (runs in your browser)')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('All tests passed (executed in your browser).')).toBeVisible({ timeout: 30_000 })
})
