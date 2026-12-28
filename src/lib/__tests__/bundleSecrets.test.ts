/** Phase 11: the secret scan that CI runs on the built app catches real key shapes and lets public values through. */
import { describe, it, expect } from 'vitest';
// @ts-expect-error plain JavaScript build script
import { findSecrets } from '../../../scripts/check-bundle-secrets.mjs';

const jwt = (payload: object) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2lnbmF0dXJlc2lnbmF0dXJl`;
// Built from pieces so this file itself does not look like it holds a key.
const fake = (...parts: string[]) => parts.join('');

describe('secret scan of the built app (Phase 11)', () => {
  it('finds provider keys, private keys and privileged tokens', () => {
    expect(findSecrets(`const k="${fake('sk-ant-', 'api03-', 'A'.repeat(40))}"`)).toContain('Anthropic API key');
    expect(findSecrets(fake('sk_', 'live_', 'a1B2c3D4e5F6g7H8i9'))).toContain('Stripe secret key');
    expect(findSecrets(fake('-----BEGIN ', 'PRIVATE KEY-----'))).toContain('Private key');
    expect(findSecrets(jwt({ iss: 'supabase', role: 'service_role' }))).toEqual(['Token with role "service_role"']);
  });
  it('lets public values through: the Supabase anon key, a Stripe publishable key, ordinary code', () => {
    expect(findSecrets(jwt({ iss: 'supabase', role: 'anon' }))).toEqual([]);
    expect(findSecrets(fake('pk_', 'live_', 'a1B2c3D4e5F6g7H8i9'))).toEqual([]);
    expect(findSecrets('function sk(){return "task-annotations"}')).toEqual([]);
  });
});
