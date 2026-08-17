// dsh-eco-indicator: economic indicator lookup via World Bank open API.
// No API key required. Registers two tools:
//   1) wb_indicator  - fetch a World Bank indicator for country/date range
//   2) wb_countries  - resolve country codes / search by name
import { defineTool } from '@deepseek-ai/dsh-tools'

const BASE = 'https://api.worldbank.org/v2'

// ---------------------------------------------------------------------------
// Shared HTTP helper (World Bank API returns JSON when format=json)
// ---------------------------------------------------------------------------
async function wbFetch(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok) {
    throw new Error(`World Bank API error: HTTP ${res.status}`)
  }
  const body = await res.json()
  // Response shape: [meta, rows]
  const rows = Array.isArray(body) ? body[1] ?? [] : []
  return rows
}

// ---------------------------------------------------------------------------
// Tool 1: wb_indicator
// ---------------------------------------------------------------------------
export const name = 'eco-indicator'

export const inject = ['tools']

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'wb_indicator',
    description: [
      'Query a World Bank open-data indicator (GDP, inflation, trade, population, etc.)',
      'for one country or region and a year range. No API key required.',
      'Example indicators: NY.GDP.MKTP.CD (GDP current US$), FP.CPI.TOTL.ZG (inflation %),',
      'NE.TRD.GNFS.ZS (trade % of GDP), SP.POP.TOTL (population), NY.GDP.PCAP.CD (GDP per capita).',
      'Country codes: 3-letter ISO (CHN, USA, GBR) or W (World) / 1A (High income) / 3E (Low income).',
      'Returns one row per year with the indicator value (missing years omitted).',
    ].join(' '),
    parameters: {
      indicator: {
        type: 'string',
        required: true,
        description: 'World Bank indicator code, e.g. NY.GDP.MKTP.CD',
      },
      country: {
        type: 'string',
        required: true,
        description: 'ISO3 country code or region code, e.g. CHN, USA, W',
      },
      startYear: {
        type: 'integer',
        required: false,
        description: 'Start year, inclusive. Default 2018.',
      },
      endYear: {
        type: 'integer',
        required: false,
        description: 'End year, inclusive. Default current year.',
      },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            value: { type: 'number' },
            countryiso3code: { type: 'string' },
          },
          required: ['year', 'value'],
          additionalProperties: false,
        },
      },
      render: (_args, value) => {
        const lines = value
          .map((r) => `${r.year}\t${r.value}`)
          .join('\n')
        return [{ type: 'text', text: `Year\tValue\n${lines}` }]
      },
    },
    async execute(args) {
      const start = args.startYear ?? 2018
      const end = args.endYear ?? new Date().getFullYear()
      if (!/^[A-Za-z0-9._]+$/.test(args.indicator)) {
        throw new Error('Invalid indicator code.')
      }
      if (!/^[A-Za-z0-9]+$/.test(args.country)) {
        throw new Error('Invalid country code.')
      }
      if (start > end) {
        throw new Error('startYear must be <= endYear.')
      }
      const url =
        `${BASE}/country/${encodeURIComponent(args.country)}/indicator/` +
        `${encodeURIComponent(args.indicator)}?format=json&per_page=100&` +
        `date=${start}:${end}`
      const rows = await wbFetch(url)
      return rows
        .filter((r) => r.value !== null)
        .map((r) => ({
          year: Number(r.date),
          value: Number(r.value),
          countryiso3code: r.countryiso3code ?? args.country,
        }))
        .sort((a, b) => a.year - b.year)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'wb_countries',
    description: [
      'Search World Bank country/region metadata by name fragment or exact ISO3 code.',
      'Returns code, name, region and income level — useful to resolve codes for wb_indicator.',
    ].join(' '),
    parameters: {
      query: {
        type: 'string',
        required: true,
        description: 'Country name fragment or exact ISO3 code, e.g. China, CHN, United States',
      },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            name: { type: 'string' },
            region: { type: 'string' },
            incomeLevel: { type: 'string' },
          },
          required: ['code', 'name'],
          additionalProperties: false,
        },
      },
      render: (_args, value) => [
        {
          type: 'text',
          text: value
            .map((c) => `${c.code}\t${c.name}\t${c.region}\t${c.incomeLevel}`)
            .join('\n'),
        },
      ],
    },
    async execute(args) {
      const url = `${BASE}/country?format=json&per_page=500`
      const rows = await wbFetch(url)
      const q = String(args.query).toLowerCase()
      return rows
        .filter((c) => {
          const id = String(c.id ?? '').toLowerCase()
          const nm = String(c.name ?? '').toLowerCase()
          return id === q || nm.includes(q)
        })
        .slice(0, 20)
        .map((c) => ({
          code: c.id,
          name: c.name,
          region: c.region?.value ?? '',
          incomeLevel: c.incomeLevel?.value ?? '',
        }))
    },
  }))
}
