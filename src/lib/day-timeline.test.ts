import { DayPeriod } from '@/lib/dashboard-day';
import { elapsedShare, gapsToFill, hourTicks, percentOf, timelineBars, timelineRange } from '@/lib/day-timeline';

function period(start: string, end: string, overrides: Partial<DayPeriod> = {}): DayPeriod {
    return { periodId: 1, name: 'Morning', start, end, staffCount: 1, managers: ['Alice'], shortages: [], ...overrides };
}

const day = (periods: DayPeriod[]) => ({ staffCount: 1, periods, shortTotal: 0 });

describe('timelineRange', () => {
    it('covers every branch, widened to whole hours', () => {
        expect(timelineRange([day([period('07:30', '15:00')]), day([period('15:00', '22:15')])])).toEqual({ start: 420, end: 1380 });
    });

    it('is null when no branch has a period', () => {
        expect(timelineRange([day([])])).toBeNull();
    });
});

describe('hourTicks', () => {
    it('labels every hour on a short range and every second one on a long range', () => {
        expect(hourTicks({ start: 480, end: 660 })).toEqual([480, 540, 600]);
        expect(hourTicks({ start: 420, end: 1380 })).toEqual([420, 540, 660, 780, 900, 1020, 1140, 1260]);
    });
});

describe('timelineBars', () => {
    const range = { start: 420, end: 1380 };

    it('puts back-to-back periods in one lane and overlapping ones in separate lanes', () => {
        const bars = timelineBars([period('15:00', '23:00'), period('07:00', '15:00'), period('10:00', '16:00')], range);

        expect(bars.map((bar) => [bar.period.start, bar.lane])).toEqual([['07:00', 1], ['10:00', 2], ['15:00', 1]]);
        expect([bars[0].columnStart, bars[0].columnEnd, bars[2].columnStart]).toEqual([1, 33, 33]);
    });
});

describe('percentOf', () => {
    it('places a minute along the range', () => {
        expect(percentOf(900, { start: 420, end: 1380 })).toBe(50);
    });
});

describe('elapsedShare', () => {
    it('is none before, a share during and all after', () => {
        const morning = period('08:00', '16:00');
        const at = (now: number) => elapsedShare(morning, { kind: 'today', now });

        expect([at(400), at(720), at(1000)]).toEqual([0, 0.5, 1]);
        expect(elapsedShare(morning, { kind: 'past' })).toBe(1);
        expect(elapsedShare(morning, { kind: 'future' })).toBe(0);
    });
});

describe('gapsToFill', () => {
    const short = { shortages: [{ roleId: 2, roleName: 'cashier', short: 1 }] };
    const hamra = { name: 'Hamra', day: day([period('07:00', '09:00', short), period('15:00', '23:00', short), period('09:00', '15:00')]) };
    const jounieh = { name: 'Jounieh', day: day([period('08:00', '16:00', { managers: [] })]) };

    it('lists short or unmanaged periods soonest first, leaving out those already over', () => {
        const gaps = gapsToFill([hamra, jounieh], { kind: 'today', now: 600 });

        expect(gaps.map((gap) => [gap.branch.name, gap.period.start, gap.running])).toEqual([
            ['Jounieh', '08:00', true],
            ['Hamra', '15:00', false],
        ]);
    });

    it('asks for nobody on custom hours, which require no one', () => {
        const custom = { name: 'Hamra', day: day([period('07:00', '13:00', { periodId: null, name: null, managers: [] })]) };

        expect(gapsToFill([custom], { kind: 'future' })).toEqual([]);
    });

    it('has nothing to fill on a past day', () => {
        expect(gapsToFill([hamra, jounieh], { kind: 'past' })).toEqual([]);
    });
});
