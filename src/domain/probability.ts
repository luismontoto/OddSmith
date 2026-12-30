export type Threshold = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 'auto';

export function successProbability(threshold: Threshold): number {
    if (threshold === 'auto') return 1;
    return (7 - threshold) / 6;
}
