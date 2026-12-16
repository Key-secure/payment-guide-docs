import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('detect broken examples, links, MDX and API references', t => {
  const root = mkdtempSync(join(tmpdir(), 'merchant-lint-'))
  t.after(() => rmSync(root, { recursive: true }))
  const dir = join(root, 'cn/API')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'api-list.mdx'), [
    '[broken](/cn/missing)',
    '<Card href="/cn/typo" />',
    '```json Response', '{}', '```',
    '```json', '{"bad":}', '```',
    '**POST Methods:**', '- `/consume/list`',
  ].join('\n'))
  writeFileSync(join(dir, 'business-flow.mdx'), '[POST /consume/list]')
  writeFileSync(join(dir, 'bad.mdx'), '<Note>unclosed')
  const result = spawnSync(process.execPath, ['lint.mjs', root], {
    cwd: import.meta.dirname, encoding: 'utf8'
  })
  assert.equal(result.status, 1)
  for (const expected of ['[link] /cn/missing', '[link] /cn/typo', '[JSON] Empty example',
    ':6 [JSON]', '[MDX]', 'api-list.mdx:10 [api]', 'business-flow.mdx:1 [api]']) {
    assert.ok(result.stderr.includes(expected), result.stderr)
  }
})
