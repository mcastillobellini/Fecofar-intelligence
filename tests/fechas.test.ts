import { describe, expect, it } from 'vitest';
import { diasHabiles, diasHabilesTranscurridos, hoyAR, periodoAR } from '@/lib/fechas';
import { dayKey, monthKey } from '@/lib/utils';

describe('monthKey y dayKey', () => {
  it('una fecha solo-día que viene de la base no cae en el mes anterior', () => {
    expect(monthKey('2026-12-01')).toBe('2026-12');
    expect(dayKey('2026-12-07')).toBe('2026-12-07');
    expect(dayKey('2026-07-01')).toBe('2026-07-01');
  });

  it('un timestamp se lee en la hora de Argentina', () => {
    expect(monthKey('2026-12-01T03:00:00.000Z')).toBe('2026-12');
    expect(monthKey('2026-12-01T02:59:00.000Z')).toBe('2026-11');
    expect(dayKey('2026-12-08T01:30:00.000Z')).toBe('2026-12-07');
    expect(dayKey('2026-12-01T15:00:00.000Z')).toBe('2026-12-01');
  });

  it('las fechas de SheetJS 0.18.5 (48 s corridas) siguen en su mes', () => {
    expect(monthKey('2025-07-01T03:00:48.000Z')).toBe('2025-07');
  });
});

describe('hoy en Argentina', () => {
  it('a las 22:30 de Argentina sigue siendo hoy aunque en UTC ya sea mañana', () => {
    expect(hoyAR(new Date('2026-12-08T01:30:00Z'))).toBe('2026-12-07');
    expect(periodoAR(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11');
  });
});

describe('días hábiles (lunes a viernes, sin feriados)', () => {
  it('cuenta los del mes', () => {
    expect(diasHabiles('2026-12')).toBe(23);
    expect(diasHabiles('2026-02')).toBe(20);
  });

  it('cuenta los transcurridos, incluido hoy si es hábil', () => {
    expect(diasHabilesTranscurridos('2026-12', '2026-12-07')).toBe(5);
    expect(diasHabilesTranscurridos('2026-12', '2026-12-06')).toBe(4);
    expect(diasHabilesTranscurridos('2026-11', '2026-12-07')).toBe(diasHabiles('2026-11'));
    expect(diasHabilesTranscurridos('2027-01', '2026-12-07')).toBe(0);
  });
});
