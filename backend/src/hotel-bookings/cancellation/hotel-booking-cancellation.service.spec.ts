import { describe, expect, it, vi } from 'vitest';
import { BookingStatus } from './hotel-cancellation.imports.js';
import { HotelBookingCancellationService } from './hotel-booking-cancellation.service.js';

const USER = '64b000000000000000000001';
const BOOKING = '64b000000000000000000002';

function setup(refund: { refundId: string | null }) {
  const booking = {
    _id: BOOKING,
    userId: USER,
    status: BookingStatus.CONFIRMED,
    checkInDate: new Date(Date.now() + 10 * 86_400_000),
  };
  const model = {
    findOne: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(booking) }),
    updateOne: vi.fn().mockResolvedValue({}),
  };
  const lifecycle = { releaseInventory: vi.fn().mockResolvedValue(undefined) };
  const refunds = { createRefund: vi.fn().mockResolvedValue(refund) };
  const notifications = { notify: vi.fn().mockResolvedValue(undefined) };
  const moduleRef = {
    get: vi.fn((token: unknown) =>
      String(token).includes('LIFECYCLE') ? lifecycle : refunds,
    ),
  };
  const service = new HotelBookingCancellationService(
    model as never,
    notifications as never,
    moduleRef as never,
  );
  return { service, model };
}

describe('HotelBookingCancellationService.cancel (HTL-21, PAY-03)', () => {
  it('stores the refund id on the booking so the reservation page can show it', async () => {
    const { service, model } = setup({ refundId: 'ref_1' });
    await service.cancel(USER, BOOKING);
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: BOOKING },
      { refundId: 'ref_1' },
    );
  });

  it('stores nothing for a 0% cancellation (no refund created)', async () => {
    const { service, model } = setup({ refundId: null });
    await service.cancel(USER, BOOKING);
    expect(model.updateOne).not.toHaveBeenCalled();
  });
});
