import { describe, expect, it } from 'vitest';
import { buildAutofillPayload } from './extensionBridge';
import type { CandidateProfile } from '@/types/resume';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore Plain JS MV3 extension script attaches autofillWaylle to globalThis
import '../../chrome-extension/content.js';

declare const autofillWaylle: (profile: Record<string, unknown>) => number;

describe('extensionBridge & autofillWaylle', () => {
  const sampleProfile: CandidateProfile = {
    full_name: 'Zaheer Abbas Shaik',
    email: 'zshaik2801@gmail.com',
    phone: '555-123-4567',
    current_location: 'San Francisco, CA',
    linkedin_url: 'https://linkedin.com/in/zshaik',
    github_url: 'https://github.com/zshaik',
    portfolio_url: 'https://waylle.com',
    target_job_title: 'Frontend Engineer',
    years_of_experience: 6,
    visa_status: 'us_citizen',
    sponsorship_required: false,
    bio: 'Frontend specialist building crisp SaaS workflows.',
  };

  it('builds canonical autofill JSON splitting first and last names cleanly', () => {
    const payload = buildAutofillPayload(sampleProfile, null, 'Excited to apply!');
    expect(payload.firstName).toBe('Zaheer');
    expect(payload.lastName).toBe('Abbas Shaik');
    expect(payload.email).toBe('zshaik2801@gmail.com');
    expect(payload.sponsorshipRequired).toBe(false);
    expect(payload.coverLetter).toBe('Excited to apply!');
  });

  it('fills Workday/Greenhouse text inputs and sponsorship radio buttons cleanly', () => {
    document.body.innerHTML = `
      <form>
        <input data-automation-id="legalNameSection_firstName" />
        <input data-automation-id="legalNameSection_lastName" />
        <input name="email" type="email" />
        <input name="phone" type="tel" />
        <input aria-label="LinkedIn Profile" />
        <fieldset id="sponsor-q">
          <legend>Will you require visa sponsorship?</legend>
          <label><input type="radio" name="sponsor" value="yes" /> Yes</label>
          <label><input type="radio" name="sponsor" value="no" /> No</label>
        </fieldset>
      </form>
    `;

    const payload = buildAutofillPayload(sampleProfile);
    const filled = autofillWaylle(payload as unknown as Record<string, unknown>);

    expect(filled).toBe(6);
    expect((document.querySelector('[data-automation-id="legalNameSection_firstName"]') as HTMLInputElement).value).toBe('Zaheer');
    expect((document.querySelector('[data-automation-id="legalNameSection_lastName"]') as HTMLInputElement).value).toBe('Abbas Shaik');
    expect((document.querySelector('input[name="email"]') as HTMLInputElement).value).toBe('zshaik2801@gmail.com');
    expect((document.querySelector('input[value="no"]') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('input[value="yes"]') as HTMLInputElement).checked).toBe(false);
  });
});
