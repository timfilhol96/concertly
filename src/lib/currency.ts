import { useQuery } from "@tanstack/react-query";
import { countryCode } from "@/lib/artist-origin";
import { getFxRates } from "@/lib/currency.functions";
import type { Concert } from "@/lib/concerts";

// Ticket prices carry a currency (ISO 4217, "SGD"). A price saved before
// currencies existed, or without one, counts in the currency of the show's
// country, which is also what the price field suggests when logging a show.

// ISO 3166-1 alpha-2 -> ISO 4217, for every country with its own currency.
const COUNTRY_CURRENCY: Record<string, string> = Object.fromEntries(
  (
    "AD:EUR AE:AED AF:AFN AG:XCD AL:ALL AM:AMD AO:AOA AR:ARS AT:EUR AU:AUD AW:AWG AZ:AZN " +
    "BA:BAM BB:BBD BD:BDT BE:EUR BF:XOF BG:BGN BH:BHD BI:BIF BJ:XOF BN:BND BO:BOB BR:BRL " +
    "BS:BSD BT:BTN BW:BWP BY:BYN BZ:BZD CA:CAD CD:CDF CF:XAF CG:XAF CH:CHF CI:XOF CL:CLP " +
    "CM:XAF CN:CNY CO:COP CR:CRC CU:CUP CV:CVE CY:EUR CZ:CZK DE:EUR DJ:DJF DK:DKK DM:XCD " +
    "DO:DOP DZ:DZD EC:USD EE:EUR EG:EGP ER:ERN ES:EUR ET:ETB FI:EUR FJ:FJD FR:EUR GA:XAF " +
    "GB:GBP GD:XCD GE:GEL GH:GHS GI:GIP GM:GMD GN:GNF GQ:XAF GR:EUR GT:GTQ GW:XOF GY:GYD " +
    "HK:HKD HN:HNL HR:EUR HT:HTG HU:HUF ID:IDR IE:EUR IL:ILS IN:INR IQ:IQD IR:IRR IS:ISK " +
    "IT:EUR JM:JMD JO:JOD JP:JPY KE:KES KG:KGS KH:KHR KM:KMF KN:XCD KR:KRW KW:KWD KZ:KZT " +
    "LA:LAK LB:LBP LC:XCD LI:CHF LK:LKR LR:LRD LS:LSL LT:EUR LU:EUR LV:EUR LY:LYD MA:MAD " +
    "MC:EUR MD:MDL ME:EUR MG:MGA MK:MKD ML:XOF MM:MMK MN:MNT MO:MOP MR:MRU MT:EUR MU:MUR " +
    "MV:MVR MW:MWK MX:MXN MY:MYR MZ:MZN NA:NAD NE:XOF NG:NGN NI:NIO NL:EUR NO:NOK NP:NPR " +
    "NZ:NZD OM:OMR PA:PAB PE:PEN PG:PGK PH:PHP PK:PKR PL:PLN PR:USD PT:EUR PY:PYG QA:QAR " +
    "RO:RON RS:RSD RU:RUB RW:RWF SA:SAR SB:SBD SC:SCR SD:SDG SE:SEK SG:SGD SI:EUR SK:EUR " +
    "SL:SLE SM:EUR SN:XOF SO:SOS SR:SRD SS:SSP SV:USD SY:SYP SZ:SZL TG:XOF TH:THB TJ:TJS " +
    "TL:USD TM:TMT TN:TND TO:TOP TR:TRY TT:TTD TW:TWD TZ:TZS UA:UAH UG:UGX US:USD UY:UYU " +
    "UZ:UZS VA:EUR VE:VES VN:VND VU:VUV WS:WST XK:EUR YE:YER ZA:ZAR ZM:ZMW ZW:ZWG"
  )
    .split(" ")
    .map((p) => p.split(":") as [string, string]),
);

/** The currency of a country given by name ("Singapore" -> "SGD"), if known. */
export function currencyForCountry(country: string | null | undefined): string | null {
  const code = countryCode(country);
  return code ? (COUNTRY_CURRENCY[code] ?? null) : null;
}

/** The currency a show's price is in. */
export function priceCurrency(c: Pick<Concert, "ticketCurrency" | "country">): string {
  return c.ticketCurrency || currencyForCountry(c.country) || "USD";
}

/** Currencies offered in the price picker: the usual ones first, then the rest. */
export const COMMON_CURRENCIES = [
  "SGD",
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "JPY",
  "MYR",
  "THB",
  "IDR",
  "HKD",
  "KRW",
  "CAD",
];
export function allCurrencies(): string[] {
  try {
    const all = (
      Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
    ).supportedValuesOf?.("currency");
    if (all?.length) return all;
  } catch {
    // Older browsers: the common list and the country table.
  }
  return [...new Set([...COMMON_CURRENCIES, ...Object.values(COUNTRY_CURRENCY)])].sort();
}

let currencyNames: Intl.DisplayNames | null | undefined;
export function currencyName(code: string): string {
  try {
    currencyNames ??= new Intl.DisplayNames(["en"], { type: "currency" });
    return currencyNames.of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatMoney(n: number, currency: string, digits = 0): string {
  try {
    return n.toLocaleString(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  } catch {
    return `${currency} ${n.toFixed(digits)}`;
  }
}

/** The currency most of these shows' prices are in (by count, then by amount). */
export function mainCurrency(concerts: Concert[]): string {
  const counts = new Map<string, { n: number; sum: number }>();
  for (const c of concerts) {
    if (!c.ticketPrice || c.ticketPrice <= 0) continue;
    const cur = priceCurrency(c);
    const e = counts.get(cur) ?? { n: 0, sum: 0 };
    e.n += 1;
    e.sum += c.ticketPrice;
    counts.set(cur, e);
  }
  const best = [...counts].sort((a, b) => b[1].n - a[1].n || b[1].sum - a[1].sum)[0];
  return best?.[0] ?? "USD";
}

/** Today's exchange rates: units of each currency per 1 USD. */
export function useFxRates() {
  return useQuery({
    queryKey: ["fx-rates"],
    queryFn: () => getFxRates(),
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  });
}

export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number> | null | undefined,
): number | null {
  if (from === to) return amount;
  const f = rates?.[from];
  const t = rates?.[to];
  if (!f || !t) return null;
  return (amount / f) * t;
}

/**
 * Shows with every price in one currency, the one most of them were paid in,
 * so totals add up. Prices in a currency that can't be converted (rates not
 * loaded yet, or unknown) are left out and counted in `unconverted`.
 */
export function useSpendInOneCurrency(concerts: Concert[]): {
  currency: string;
  concerts: Concert[];
  converted: number;
  unconverted: number;
} {
  const currency = mainCurrency(concerts);
  const needsRates = concerts.some(
    (c) => (c.ticketPrice ?? 0) > 0 && priceCurrency(c) !== currency,
  );
  const { data } = useFxRates();
  const rates = needsRates ? data?.rates : null;
  let converted = 0;
  let unconverted = 0;
  const list = concerts.map((c) => {
    if (!c.ticketPrice || c.ticketPrice <= 0) return c;
    const from = priceCurrency(c);
    if (from === currency) return c;
    const v = convert(c.ticketPrice, from, currency, rates);
    if (v == null) {
      unconverted += 1;
      return { ...c, ticketPrice: null };
    }
    converted += 1;
    return { ...c, ticketPrice: v, ticketCurrency: currency };
  });
  return { currency, concerts: list, converted, unconverted };
}
