/**
 * "Go Back" / "Turn Back" for the block and intervention pages: the background returns the tab to
 * the last page that is still allowed. With nowhere to return to, the tab becomes a new tab page.
 */

import '../shared/types.js';

export function leaveGate(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    window.location.replace('about:blank');
    return;
  }
  chrome.runtime.sendMessage({ type: 'GO_BACK' }, (res: any) => {
    if (!res?.success) openFreshTab();
  });
}

function openFreshTab(): void {
  chrome.tabs.getCurrent((tab: any) => {
    if (!tab?.id) {
      window.location.replace('about:blank');
      return;
    }
    chrome.tabs.create({}, () => chrome.tabs.remove(tab.id));
  });
}
