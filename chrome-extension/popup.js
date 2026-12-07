const textarea = document.getElementById('profileJson');
const statusEl = document.getElementById('status');
const syncBadge = document.getElementById('syncBadge');

function formatSyncTime(ts) {
  if (!ts) return 'Saved locally (ready to autofill)';
  const d = new Date(ts);
  return `Synced from Waylle • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

chrome.storage.local.get(['proudcvProfile', 'waylleSyncedAt'], (res) => {
  if (res.proudcvProfile) {
    textarea.value = JSON.stringify(res.proudcvProfile, null, 2);
    syncBadge.textContent = formatSyncTime(res.waylleSyncedAt);
    syncBadge.style.color = '#4F7A1C';
  }
});

function parseProfile() {
  try {
    return JSON.parse(textarea.value);
  } catch {
    statusEl.textContent = 'Invalid JSON. Click Sync or Copy Autofill JSON in Waylle.';
    return null;
  }
}

document.getElementById('saveBtn').addEventListener('click', () => {
  const parsed = parseProfile();
  if (!parsed) return;
  const now = Date.now();
  chrome.storage.local.set({ proudcvProfile: parsed, waylleSyncedAt: now }, () => {
    syncBadge.textContent = formatSyncTime(now);
    syncBadge.style.color = '#4F7A1C';
    statusEl.textContent = 'Profile saved locally.';
  });
});

document.getElementById('fillBtn').addEventListener('click', async () => {
  const parsed = parseProfile();
  if (!parsed) return;
  chrome.storage.local.set({ proudcvProfile: parsed });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: autofillWaylle,
      args: [parsed],
    });
    const count = results?.[0]?.result ?? 0;
    statusEl.textContent = `Filled ${count} field${count === 1 ? '' : 's'}. Review before submitting.`;
  } catch {
    statusEl.textContent = 'Cannot run on this page (open a job application tab).';
  }
});
