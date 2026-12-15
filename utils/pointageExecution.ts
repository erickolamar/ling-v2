import { getCashierExecutionTotal } from './cashier';
import type { CashierLineItem, PointageMode, PointageOption } from './types';

export function pointageMetrics(options: readonly PointageOption[], responseMode: 'check' | 'three',
  mode: PointageMode, total: number, checked: number, responses: Record<string,string>) {
  const counted = new Set(options.filter((option) => option.countsAsDone).map((option) => option.id));
  const valid = Object.values(responses).filter((answer) => options.some((option) => option.id === answer));
  const distributionOnly = responseMode === 'three' && !counted.size;
  const evaluated = responseMode === 'check' ? checked : valid.length;
  const effectivePointedCount = responseMode === 'check' || distributionOnly
    ? evaluated : valid.filter((answer) => counted.has(answer)).length;
  return { evaluated, distributionOnly, effectivePointedCount,
    value: !distributionOnly && mode === 'percent' && total > 0 ? Math.round(effectivePointedCount / total * 1000) / 10 : effectivePointedCount,
    distribution: options.map(({id,label})=>({ id,label,count:valid.filter((answer)=>answer===id).length })),
  };
}

export function realizedPointageLines(items: readonly CashierLineItem[]) {
  return items.filter((item) => typeof item.priceValidated === 'boolean');
}

export function valuedPointageLineValue(item:CashierLineItem) {
  const planned=item.originalTotal??item.total;
  if(item.priceValidated===true)return planned;
  return item.priceValidated===false?Math.min(planned,getCashierExecutionTotal(item)):0;
}

export function valuedPointageMetrics(items: readonly CashierLineItem[]) {
  const realized = realizedPointageLines(items);
  const planned = items.reduce((total,item)=>total+(item.originalTotal ?? item.total),0);
  return {planned, realized, value:realized.reduce((total,item)=>total+valuedPointageLineValue(item),0)};
}

