import { expect, test } from './fixtures'

test('no AI connected: a written answer is reviewed with the key-point checklist and scored', async ({ app: page }) => {
  await page.goto('./#/practice?topic=CORE_JAVA.HASHMAP&type=CONCEPTUAL')
  await page.getByRole('textbox', { name: 'Your answer' }).fill('HashMap keeps an array of buckets chosen by the key hash. Colliding keys chain in a list, and a long bucket is treeified into a red-black tree.')
  await page.getByRole('button', { name: 'Submit & self-check' }).click()
  const checklist = page.getByRole('group', { name: 'Which key points did your answer cover?' })
  await expect(checklist).toBeVisible()
  const boxes = checklist.getByRole('checkbox')
  expect(await boxes.count()).toBeGreaterThanOrEqual(2)
  expect(await checklist.getByText('found').count()).toBeGreaterThanOrEqual(1) // pre-ticked from the answer
  await boxes.first().check()
  await checklist.getByRole('button', { name: 'Save self-check' }).click()
  const feedback = page.getByRole('region', { name: 'Feedback' })
  await expect(feedback).toBeVisible()
  await expect(feedback).toContainText(/Self-checked against \d+ key points/)
})
