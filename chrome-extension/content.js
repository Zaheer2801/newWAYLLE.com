// Injected on demand into the active ATS application tab via chrome.scripting.executeScript
function autofillWaylle(profile) {
  if (!profile || typeof profile !== 'object') return 0;

  const inputs = Array.from(document.querySelectorAll('input, textarea, select'));
  let filledCount = 0;

  function safeCssEscape(id) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(id);
    return String(id).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function getFieldText(el) {
    const label = el.id ? document.querySelector(`label[for="${safeCssEscape(el.id)}"]`) : el.closest('label');
    const ariaLabelled = el.getAttribute('aria-labelledby');
    const labelledText = ariaLabelled
      ? ariaLabelled
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText || document.getElementById(id)?.textContent || '')
          .join(' ')
      : '';
    return [
      el.name,
      el.id,
      el.placeholder,
      el.getAttribute('aria-label'),
      el.getAttribute('autocomplete'),
      el.getAttribute('data-automation-id'),
      label ? label.innerText || label.textContent : '',
      labelledText,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  function setNativeValue(el, value) {
    if (value === undefined || value === null || value === '') return false;
    const tag = el.tagName.toLowerCase();

    if (tag === 'select') {
      const valLower = String(value).toLowerCase();
      const match = Array.from(el.options).find(
        (opt) => opt.text.toLowerCase().includes(valLower) || opt.value.toLowerCase().includes(valLower)
      );
      if (match) {
        el.value = match.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    }

    const proto = tag === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, String(value));
    else el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // 1. Standard inputs, textareas, and native selects (including Workday data-automation-id cues)
  for (const el of inputs) {
    if (
      el.disabled ||
      el.readOnly ||
      el.type === 'hidden' ||
      el.type === 'file' ||
      el.type === 'submit' ||
      el.type === 'radio' ||
      el.type === 'checkbox'
    ) {
      continue;
    }

    const hint = getFieldText(el);
    let val = '';

    if (/\bfirst[\s_-]*name\b|\bgiven[\s_-]*name\b|legalnamesection_firstname/.test(hint)) val = profile.firstName;
    else if (/\blast[\s_-]*name\b|\bfamily[\s_-]*name\b|\bsurname\b|legalnamesection_lastname/.test(hint)) val = profile.lastName;
    else if (/\bfull[\s_-]*name\b|^name$|\byour[\s_-]*name\b/.test(hint)) val = profile.fullName;
    else if (/\be-?mail\b/.test(hint)) val = profile.email;
    else if (/\bphone\b|\bmobile\b|\btel\b|phone-number/.test(hint)) val = profile.phone;
    else if (/\blinkedin\b/.test(hint)) val = profile.linkedin;
    else if (/\bgithub\b/.test(hint)) val = profile.github;
    else if (/\bportfolio\b|\bwebsite\b|\bpersonal[\s_-]*url\b/.test(hint)) val = profile.portfolio;
    else if (/\blocation\b|\bcity\b|\baddress\b|addresssection_city/.test(hint)) val = profile.location;
    else if (/\byears\b.*\bexperience\b/.test(hint)) val = String(profile.yearsOfExperience || '');
    else if (/\bcover[\s_-]*letter\b/.test(hint)) val = profile.coverLetter;
    else if (/\bsummary\b|\babout\b|\badditional[\s_-]*information\b/.test(hint)) val = profile.summary;
    else if (/\bsponsor\b|\bvisa\b/.test(hint) && el.tagName.toLowerCase() === 'select') {
      val = profile.sponsorshipRequired ? 'yes' : 'no';
    } else if (/\bauthorized\b.*\bwork\b|\blegally\b.*\bwork\b/.test(hint) && el.tagName.toLowerCase() === 'select') {
      val = 'yes';
    }

    if (val && !el.value) {
      if (setNativeValue(el, val)) filledCount++;
    }
  }

  // 2. Radio groups for common ATS sponsorship & work-authorization screening questions
  const radios = Array.from(document.querySelectorAll('input[type="radio"]')).filter((r) => !r.disabled);
  const radioGroups = new Map();
  for (const r of radios) {
    const key = r.name || r.closest('fieldset,[role="radiogroup"]')?.id || '__anon';
    if (!radioGroups.has(key)) radioGroups.set(key, []);
    radioGroups.get(key).push(r);
  }

  for (const [, group] of radioGroups) {
    if (group.some((r) => r.checked)) continue;
    const container = group[0].closest('fieldset, [role="radiogroup"], .application-question, .field, div');
    const qText = (container?.innerText || container?.textContent || '').toLowerCase();

    let desired = '';
    if (/\bsponsor\b|\bvisa\b/.test(qText)) {
      desired = profile.sponsorshipRequired ? 'yes' : 'no';
    } else if (/\blegally\b.*\bwork\b|\bauthorized\b.*\bwork\b/.test(qText)) {
      desired = 'yes';
    }
    if (!desired) continue;

    const targetRadio = group.find((r) => {
      const optLabel = (
        document.querySelector(`label[for="${safeCssEscape(r.id)}"]`)?.innerText ||
        r.closest('label')?.innerText ||
        r.closest('label')?.textContent ||
        r.value ||
        ''
      )
        .trim()
        .toLowerCase();
      return optLabel === desired || optLabel.startsWith(`${desired} `) || optLabel.startsWith(`${desired},`);
    });

    if (targetRadio) {
      targetRadio.checked = true;
      targetRadio.dispatchEvent(new Event('change', { bubbles: true }));
      targetRadio.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      filledCount++;
    }
  }

  if (typeof document !== 'undefined' && document.body) {
    const toast = document.createElement('div');
    toast.textContent = `Waylle filled ${filledCount} field${filledCount === 1 ? '' : 's'} — review before submitting.`;
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: '2147483647',
      background: '#FAF7F2',
      color: '#1E1E24',
      border: '1.5px solid #7569DE',
      borderRadius: '12px',
      padding: '10px 14px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      fontWeight: '600',
      boxShadow: '0 10px 30px rgba(0,0,0,0.22)',
    });
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  return filledCount;
}

if (typeof globalThis !== 'undefined') {
  globalThis.autofillWaylle = autofillWaylle;
}
