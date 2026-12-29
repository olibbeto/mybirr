import { formatMoney } from '@/lib/money';

export function Money({ n, cur, className = '' }: { n: number | string; cur: string; className?: string }) {
  return <span className={`amt ${className}`.trim()}>{formatMoney(n, cur)}</span>;
}
