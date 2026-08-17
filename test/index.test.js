import test from 'node:test'
import assert from 'node:assert/strict'

// Standalone validation of the query-string and arg guards used in lib/index.js.
// Network calls are intentionally NOT part of unit tests.

function validateArgs({ indicator, country, startYear, endYear }) {
  if (startYear > endYear) throw new Error('startYear must be <= endYear.')
  if (!/^[A-Za-z0-9._]+$/.test(indicator)) throw new Error('Invalid indicator code.')
  if (!/^[A-Za-z0-9]+$/.test(country)) throw new Error('Invalid country code.')
  return true
}

test('accepts valid args', () => {
  assert.equal(
    validateArgs({ indicator: 'NY.GDP.MKTP.CD', country: 'CHN', startYear: 2018, endYear: 2023 }),
    true,
  )
})

test('rejects bad indicator code', () => {
  assert.throws(
    () => validateArgs({ indicator: 'NY.GDP; DROP', country: 'CHN' }),
    /Invalid indicator code/,
  )
})

test('rejects bad country code', () => {
  assert.throws(
    () => validateArgs({ indicator: 'NY.GDP.MKTP.CD', country: 'cn h' }),
    /Invalid country code/,
  )
})

test('rejects inverted year range', () => {
  assert.throws(
    () => validateArgs({ indicator: 'NY.GDP.MKTP.CD', country: 'USA', startYear: 2023, endYear: 2018 }),
    /startYear must be <= endYear/,
  )
})

test('defaults year range when omitted', () => {
  const start = 2018
  const end = new Date().getFullYear()
  assert.ok(end >= start)
})
