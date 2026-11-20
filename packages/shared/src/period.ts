/**
 * Evaluation periods are fiscal half-years: `FY2026_1st` is 04/2026 – 09/2026 and
 * `FY2026_2nd` is 10/2026 – 03/2027 (as shown in design/prototype/Grade.dc.html).
 */
export interface Period {
  /** e.g. `FY2026_2nd` */
  id: string;
  /** First day, ISO `yyyy-mm-dd`. */
  from: string;
  /** Last day, ISO `yyyy-mm-dd`. */
  to: string;
  /** e.g. `10/2026 – 03/2027` */
  label: string;
}

const two = (value: number): string => String(value).padStart(2, '0');

function build(fiscalYear: number, half: 1 | 2): Period {
  if (half === 1) {
    return {
      id: `FY${fiscalYear}_1st`,
      from: `${fiscalYear}-04-01`,
      to: `${fiscalYear}-09-30`,
      label: `04/${fiscalYear} – 09/${fiscalYear}`,
    };
  }
  return {
    id: `FY${fiscalYear}_2nd`,
    from: `${fiscalYear}-10-01`,
    to: `${fiscalYear + 1}-03-31`,
    label: `10/${fiscalYear} – 03/${fiscalYear + 1}`,
  };
}

/** The period that contains the given local date. */
export function periodOf(date: Date): Period {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  if (month >= 4 && month <= 9) return build(year, 1);
  return build(month >= 10 ? year : year - 1, 2);
}

export function parsePeriod(id: string): Period | null {
  const match = id.match(/^FY(\d{4})_(1st|2nd)$/);
  return match?.[1] ? build(Number(match[1]), match[2] === '1st' ? 1 : 2) : null;
}

export function previousPeriod(period: Period): Period {
  const match = period.id.match(/^FY(\d{4})_(1st|2nd)$/);
  if (!match?.[1]) throw new Error(`Invalid period id: ${period.id}`);
  const year = Number(match[1]);
  return match[2] === '2nd' ? build(year, 1) : build(year - 1, 2);
}

/** Local date as ISO `yyyy-mm-dd`. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
