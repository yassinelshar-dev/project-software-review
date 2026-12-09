import { createValidationPipe } from '../common/pipes/validation.pipe.js';
import { ManagedFlightsQueryDto } from './dto/managed-flight.dto.js';
import { validatePage } from './catalogue-validation.js';
import { FlightStatus } from './catalogue.constants.js';

const transform = (value: unknown) =>
  createValidationPipe().transform(value, {
    type: 'query',
    metatype: ManagedFlightsQueryDto,
  });

describe('Moderator flight query (GEN-05, GEN-13, FLT-30)', () => {
  it('defaults to page one and accepts the exact supported status values', async () => {
    expect(await transform({})).toEqual({ page: 1 });
    for (const status of Object.values(FlightStatus))
      expect(await transform({ page: '2', status })).toEqual({
        page: 2,
        status,
      });
  });
  it.each(['0', '-1', '1.5', 'NaN', 'Infinity', ''])(
    'rejects invalid page %s',
    async (page) => {
      await expect(transform({ page })).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    },
  );
  it('rejects unsupported status, ownership overrides and unsafe pagination offsets', async () => {
    for (const value of [
      { status: 'scheduled' },
      { status: null },
      { airlineId: 'other' },
      { pageSize: 100 },
    ])
      await expect(transform(value)).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    expect(() => validatePage(Number.MAX_SAFE_INTEGER)).toThrow();
  });
});
