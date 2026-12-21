import { byRegisterName } from '@/lib/register-order';

const names = (list: { name: string }[]) => list.map((register) => register.name);

describe('byRegisterName', () => {
    it('puts numbered registers in number order, not text order', () => {
        const registers = [{ name: 'Register 10' }, { name: 'Register 2' }, { name: 'Register 1' }, { name: 'Register 3' }];
        expect(names(registers.toSorted(byRegisterName))).toEqual(['Register 1', 'Register 2', 'Register 3', 'Register 10']);
    });

    it('orders Arabic-Indic and plain numbers alike', () => {
        const registers = [{ name: 'صندوق ٢' }, { name: 'صندوق 1' }, { name: 'صندوق 3' }];
        expect(names(registers.toSorted(byRegisterName))).toEqual(['صندوق 1', 'صندوق ٢', 'صندوق 3']);
    });

    it('keeps ignoring case, as names do elsewhere', () => {
        const registers = [{ name: 'express' }, { name: 'Drive-thru' }];
        expect(names(registers.toSorted(byRegisterName))).toEqual(['Drive-thru', 'express']);
    });
});
