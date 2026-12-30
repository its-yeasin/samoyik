import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  verifyOtpHash,
  verifyPassword,
} from '../crypto';
import {
  buildContentDisposition,
  buildTextFilename,
  formatBytes,
  formatRetentionLabel,
  resolveExpiresAt,
  resolveItemExpiresAt,
  sanitizeFilename,
  validatePassword,
  validateRetentionMinutes,
  validateUsername,
} from '../validation';

describe('validateUsername', () => {
  it('trims whitespace and normalizes usernameLower', () => {
    const res = validateUsername('  Yeasin_Dev  ');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.username, 'Yeasin_Dev');
      assert.equal(res.usernameLower, 'yeasin_dev');
    }
  });

  it('rejects usernames shorter than 2 chars or longer than 32 chars', () => {
    assert.equal(validateUsername('a').ok, false);
    assert.equal(validateUsername('   ').ok, false);
    assert.equal(validateUsername('x'.repeat(33)).ok, false);
  });

  it('rejects control characters', () => {
    assert.equal(validateUsername('bad\nname').ok, false);
    assert.equal(validateUsername('bad\0name').ok, false);
  });
});

describe('validatePassword', () => {
  it('rejects passwords shorter than 3 characters', () => {
    assert.equal(validatePassword('').ok, false);
    assert.equal(validatePassword('a').ok, false);
    assert.equal(validatePassword('ab').ok, false);
    assert.equal(validatePassword('  ').ok, false);
  });

  it('accepts 3-character passwords with ANY characters without trimming', () => {
    for (const pw of ['abc', '   ', '!@#', 'আবগ', ' a ', '123']) {
      const res = validatePassword(pw);
      assert.equal(res.ok, true, `expected password ${JSON.stringify(pw)} to be accepted`);
      if (res.ok) {
        assert.equal(res.password, pw);
      }
    }
  });

  it('rejects passwords over 256 characters', () => {
    assert.equal(validatePassword('x'.repeat(257)).ok, false);
  });
});

describe('password hashing', () => {
  it('hashes and verifies matching passwords including spaces and unicode', async () => {
    const pw = ' !আ ';
    const hash = await hashPassword(pw);
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(await verifyPassword(pw, hash), true);
    assert.equal(await verifyPassword('!আ', hash), false);
    assert.equal(await verifyPassword('wrong', hash), false);
  });

  it('returns false for malformed hashes', async () => {
    assert.equal(await verifyPassword('abc', 'not-a-hash'), false);
    assert.equal(await verifyPassword('abc', ''), false);
  });
});

describe('OTP hashing', () => {
  it('generates 6-digit numeric OTPs', () => {
    for (let i = 0; i < 20; i += 1) {
      const otp = generateNumericOtp();
      assert.match(otp, /^\d{6}$/);
    }
  });

  it('verifies matching email+code and rejects mismatches', () => {
    const hash = hashOtp('Admin@Example.com', '482910');
    assert.equal(verifyOtpHash('admin@example.com', '482910', hash), true);
    assert.equal(verifyOtpHash('other@example.com', '482910', hash), false);
    assert.equal(verifyOtpHash('admin@example.com', '482911', hash), false);
  });
});

describe('filename & formatting utilities', () => {
  it('sanitizes traversal paths and control characters', () => {
    assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeFilename('report\r\n"2026".pdf'), 'report2026.pdf');
    assert.equal(sanitizeFilename('   '), 'file');
  });

  it('builds safe Content-Disposition headers with RFC 5987 encoding', () => {
    const header = buildContentDisposition('রিপোর্ট final?.pdf');
    assert.ok(header.startsWith('attachment; filename="'));
    assert.ok(header.includes("filename*=UTF-8''"));
    assert.ok(!header.includes('\r'));
    assert.ok(!header.includes('\n'));
  });

  it('builds default and custom text filenames', () => {
    const fixed = new Date('2026-12-30T10:15:30Z');
    assert.equal(buildTextFilename('', fixed), 'note-20261230-101530.txt');
    assert.equal(buildTextFilename('snippet', fixed), 'snippet.txt');
    assert.equal(buildTextFilename('config.json', fixed), 'config.json');
  });

  it('resolves TTL presets and never correctly', () => {
    const base = new Date('2026-01-01T00:00:00Z');
    assert.equal(resolveExpiresAt('never', base), null);
    assert.equal(resolveExpiresAt('1h', base)?.toISOString(), '2026-01-01T01:00:00.000Z');
    assert.equal(resolveExpiresAt('24h', base)?.toISOString(), '2026-01-02T00:00:00.000Z');
    assert.equal(resolveExpiresAt('7d', base)?.toISOString(), '2026-01-08T00:00:00.000Z');
    assert.equal(resolveExpiresAt('30d', base)?.toISOString(), '2026-01-31T00:00:00.000Z');
  });

  it('formats byte sizes cleanly', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(1536), '1.5 KB');
    assert.equal(formatBytes(5 * 1024 * 1024), '5 MB');
  });
});

describe('retention configuration helpers', () => {
  it('validates retention minutes bounds and null', () => {
    assert.deepEqual(validateRetentionMinutes(null), { ok: true, minutes: null });
    assert.deepEqual(validateRetentionMinutes(5), { ok: true, minutes: 5 });
    assert.deepEqual(validateRetentionMinutes(10080), { ok: true, minutes: 10080 });
    assert.deepEqual(validateRetentionMinutes(525600), { ok: true, minutes: 525600 });
    assert.equal(validateRetentionMinutes(4).ok, false);
    assert.equal(validateRetentionMinutes(525601).ok, false);
    assert.equal(validateRetentionMinutes(12.5).ok, false);
    assert.equal(validateRetentionMinutes('60').ok, false);
  });

  it('formats human-readable retention labels', () => {
    assert.equal(formatRetentionLabel(null), 'No expiry');
    assert.equal(formatRetentionLabel(30), '30 minutes');
    assert.equal(formatRetentionLabel(60), '1 hour');
    assert.equal(formatRetentionLabel(360), '6 hours');
    assert.equal(formatRetentionLabel(1440), '1 day');
    assert.equal(formatRetentionLabel(10080), '7 days');
  });

  it('resolves item expiry respecting default and allowUserOverride', () => {
    const base = new Date('2026-01-01T00:00:00Z');
    const lockedSettings = { defaultRetentionMinutes: 120, allowUserOverride: false };
    const flexSettings = { defaultRetentionMinutes: 180, allowUserOverride: true };

    // Default requested uses configured minutes
    assert.equal(
      resolveItemExpiresAt('default', flexSettings, base, false)?.toISOString(),
      '2026-01-01T03:00:00.000Z',
    );
    // User override allowed when enabled
    assert.equal(
      resolveItemExpiresAt('24h', flexSettings, base, false)?.toISOString(),
      '2026-01-02T00:00:00.000Z',
    );
    // Locked settings ignore user override
    assert.equal(
      resolveItemExpiresAt('30d', lockedSettings, base, false)?.toISOString(),
      '2026-01-01T02:00:00.000Z',
    );
    // Admin can still override even when user override is disabled
    assert.equal(
      resolveItemExpiresAt('24h', lockedSettings, base, true)?.toISOString(),
      '2026-01-02T00:00:00.000Z',
    );
    // Null default returns null (No expiry)
    assert.equal(
      resolveItemExpiresAt('default', { defaultRetentionMinutes: null, allowUserOverride: false }, base, false),
      null,
    );
  });
});
