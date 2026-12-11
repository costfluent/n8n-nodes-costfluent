import { describe, expect, it } from 'vitest';

import { isValidDelivery, standardSigningKey } from '../nodes/CostfluentTrigger/signature';
import vectors from './testdata/webhook-vectors.json';

// The Go SDK's vectors (costfluent/testdata/webhook-vectors.json in costfluent-go), copied here
// unchanged: the three clients verify the same cases. The node answers only whether a delivery verifies, so each case's error code is moot.
// A case's secret is its secretPrefix and secret joined, as the file never holds a whole whsec_ secret
// (its _comment says why).
const cases = vectors.cases.map((c) => ({ ...c, secret: ('secretPrefix' in c ? c.secretPrefix : '') + c.secret }));

describe('isValidDelivery', () => {
	it.each(cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
		const headers = new Map(Object.entries(c.headers).map(([name, value]) => [name.toLowerCase(), value]));
		const valid = isValidDelivery(
			Buffer.from(c.body, 'utf8'),
			(name) => headers.get(name),
			c.secret,
			c.now * 1000,
		);

		// The node's own check reads the body's JSON afterwards; a signed body that is no event is
		// its 400, not a signature failure, so those cases count as verified here.
		expect(valid).toBe(c.valid || c.error === 'invalid_body');
	});

	it('refuses a v1 entry that is not padded base64', () => {
		const headers = new Map([
			['webhook-id', 'msg'],
			['webhook-timestamp', '100'],
			['webhook-signature', 'v1, v1,!!!!'],
		]);

		expect(isValidDelivery(Buffer.from('{}'), (name) => headers.get(name), 's', 100_000)).toBe(false);
	});
});

describe('standardSigningKey', () => {
	it.each([
		['whsec_dGVzdA==', 'test'],
		['whsec_dGVzdA', 'whsec_dGVzdA'],
		['whsec_dGVz-A==', 'whsec_dGVz-A=='],
		['whsec_', 'whsec_'],
		['whsec_dGVzdA==\n', 'whsec_dGVzdA==\n'],
		['free text', 'free text'],
	])('keys %j as the libraries key it', (secret, key) => {
		expect(standardSigningKey(secret).toString('utf8')).toBe(key);
	});
});
