import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { emailLink } from './email-verification.service.js';

const config = (env: Record<string, string>) =>
  new ConfigService(env) as ConfigService;

describe('emailLink (ACC-02, ACC-07)', () => {
  it('opens the frontend page when FRONTEND_URL is set', () => {
    const c = config({ FRONTEND_URL: 'http://localhost:3001/', PORT: '3000' });
    expect(emailLink(c, 'verify-email', 'abc_123')).toBe(
      'http://localhost:3001/verify-email?token=abc_123',
    );
    expect(emailLink(c, 'reset-password', 'xyz')).toBe(
      'http://localhost:3001/reset-password?token=xyz',
    );
  });

  it("falls back to the API's own pages without FRONTEND_URL", () => {
    const c = config({ BACKEND_URL: 'http://api.test' });
    expect(emailLink(c, 'verify-email', 'abc')).toBe(
      'http://api.test/api/auth/verify-email?token=abc',
    );
    expect(emailLink(config({ PORT: '3000' }), 'reset-password', 'abc')).toBe(
      'http://localhost:3000/api/auth/reset-password?token=abc',
    );
  });
});
