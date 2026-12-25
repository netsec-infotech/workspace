/**
 * Display-currency conversion — the pure part of App\Services\CurrencyService.
 * `exchange_rate` = reference units per 1 unit of the currency (USD seeded as
 * 1); the reference cancels out of the from/to ratio so rates never need
 * rebasing when the default currency changes.
 */

export interface CurrencyRate {
  code: string
  symbol: string
  decimals: number
  exchange_rate: number
  enabled: boolean
}

export type CurrencyTable = Record<string, CurrencyRate>

function lookup(table: CurrencyTable, code: string): CurrencyRate | null {
  const c = table[code.toUpperCase()] ?? table[code]
  return c && c.enabled ? c : null
}

/** CurrencyService::convert — unknown/disabled currencies return the amount unchanged. */
export function convertCents(
  table: CurrencyTable,
  amountCents: number,
  fromCode: string,
  toCode: string
): number {
  if (fromCode.toUpperCase() === toCode.toUpperCase()) return amountCents
  const from = lookup(table, fromCode)
  const to = lookup(table, toCode)
  if (!from || !to) return amountCents

  const majorFrom = amountCents / 10 ** from.decimals
  const inReference = majorFrom * from.exchange_rate
  const majorTo = inReference / to.exchange_rate
  return Math.round(majorTo * 10 ** to.decimals)
}

/** CurrencyService::format — `symbol + number_format(value, decimals)`. */
export function formatCents(table: CurrencyTable, amountCents: number, code: string): string {
  const currency = lookup(table, code)
  if (!currency) return String(amountCents)
  const value = amountCents / 10 ** currency.decimals
  return (
    currency.symbol +
    value.toLocaleString("en-US", {
      minimumFractionDigits: currency.decimals,
      maximumFractionDigits: currency.decimals,
    })
  )
}

/** CurrencyService::formatConverted. */
export function formatConverted(
  table: CurrencyTable,
  amountCents: number,
  fromCode: string,
  toCode: string
): string {
  return formatCents(table, convertCents(table, amountCents, fromCode, toCode), toCode)
}
