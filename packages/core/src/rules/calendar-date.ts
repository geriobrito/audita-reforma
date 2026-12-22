import type { IsoDate } from "@audita-reforma/dados";

/** Aceita só datas que existem no calendário: o extrator valida apenas o formato. */
export function toCalendarDate(value: IsoDate | null): IsoDate | null {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    ? value
    : null;
}

/** 2026-08-03 -> 03/08/2026 */
export function formatIsoDateBr(date: IsoDate): string {
  return date.split("-").reverse().join("/");
}
