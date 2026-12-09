import { vi } from 'vitest';
import { AirlinesService } from './airlines.service.js';
import { ProviderType, UserRole } from '../common/constants/roles.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import type { ModeratorAssignmentsService } from '../users/moderator-assignments.service.js';

const airlineId = '64b000000000000000000001';
const user = {
  id: '64b000000000000000000002',
  role: UserRole.AIRLINE_MODERATOR,
} as AuthenticatedUser;

function setup() {
  const assignments = {
    findByModerator: vi
      .fn()
      .mockResolvedValue({
        providerType: ProviderType.AIRLINE,
        providerId: airlineId,
      }),
    assertCanManage: vi.fn().mockResolvedValue(undefined),
  };
  const service = new AirlinesService(
    {} as never,
    {} as never,
    assignments as unknown as ModeratorAssignmentsService,
    {} as never,
  );
  const get = vi
    .spyOn(service, 'get')
    .mockResolvedValue({
      _id: airlineId,
      name: 'Synthetic Air',
      code: 'SA',
      logoUrl: null,
      currency: 'EGP',
      status: 'active',
      seedKey: 'excluded',
    } as never);
  const policy = vi.spyOn(service, 'policy').mockResolvedValue(null);
  return { service, assignments, get, policy };
}

describe('Airline moderator read service (ACC-13)', () => {
  it('resolves and rechecks the server assignment before reading a provider', async () => {
    const { service, assignments, get } = setup();
    const result = await service.mine(user);
    expect(assignments.findByModerator).toHaveBeenCalledWith(user.id);
    expect(assignments.assertCanManage).toHaveBeenCalledWith(
      user,
      ProviderType.AIRLINE,
      airlineId,
    );
    expect(get).toHaveBeenCalledWith(airlineId);
    expect(result).toEqual({
      _id: airlineId,
      name: 'Synthetic Air',
      code: 'SA',
      logoUrl: null,
      currency: 'EGP',
      status: 'active',
      policy: null,
    });
  });
  it('fails closed when the existing ownership helper rejects a changed assignment', async () => {
    const { service, assignments, get, policy } = setup();
    assignments.assertCanManage.mockRejectedValue(
      new Error('Assignment changed'),
    );
    await expect(service.mine(user)).rejects.toThrow('Assignment changed');
    expect(get).not.toHaveBeenCalled();
    expect(policy).not.toHaveBeenCalled();
  });
  it('does not read a provider or policy without an airline assignment', async () => {
    const { service, assignments, get, policy } = setup();
    assignments.findByModerator.mockResolvedValue(null);
    await expect(service.mine(user)).rejects.toMatchObject({
      code: 'NOT_ASSIGNED_PROVIDER',
    });
    expect(assignments.assertCanManage).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(policy).not.toHaveBeenCalled();
  });
});
