# Privacy Policy & Architecture

**Effective Date:** December 2026 (version 1.4.0)  
**Project:** Moment Browser Extension

Moment is designed around a simple, inviolable principle: **your browsing habits and personal data belong exclusively to you.**

This document provides a technical and operational explanation of Moment's privacy model and data handling practices.

---

## 1. Local-First Design

* **Zero Remote Servers**: Moment does not operate external servers, cloud databases, user account systems, or authentication endpoints.
* **On-Device Storage**: All rules, collections, user preferences, daily active durations, and temporary authorization tokens are stored exclusively on your device via the browser's `chrome.storage.local` API.
* **Offline Operation**: Moment functions completely without an internet connection. It never makes outbound network requests during installation, configuration, or active use.

---

## 2. Browsing Data & URL Handling

* **Zero Browsing History Logging**: Moment does not log page titles, browsing timestamps, or a lasting browsing history. So that "Go Back" can return you to your previous page, it holds up to 20 recent web addresses per open tab in session memory (`storage.session`). They are never written to disk or sent anywhere, and are discarded when the tab or browser closes.
* **In-Memory Policy Evaluation**: When you navigate to a webpage, the background process compares the destination URL in memory against your configured collection rules. Once the policy decision is rendered (allow, intervene, or block), the URL is not saved, apart from the short in-memory list described above.
* **Daily Usage Aggregation**: When a collection is configured with a daily browsing limit, Moment tracks only the **cumulative active seconds** spent on matching sites for that calendar day, stored as a simple duration counter (e.g., `2026-09-14:col_social -> 420 seconds`). If a collection makes the pause longer on each visit, Moment also stores how many times access was granted to that collection that day. Individual sites or visits within that collection are not tracked or saved.

---

## 3. Telemetry, Analytics & Remote Resources

* **Zero Telemetry**: Moment contains no telemetry frameworks, metrics collectors, or pingbacks.
* **Zero Third-Party Analytics**: No Google Analytics, Mixpanel, Sentry, or third-party trackers are integrated.
* **No Remote Scripts or Fonts**: All styles, icons, scripts, HTML templates, and the two fonts Moment uses (Fraunces and Figtree, both under the SIL Open Font License, with their license texts included) are bundled locally within the extension package. No remote scripts, stylesheets, fonts, or images are loaded.
* **Strict Content Security Policy (CSP)**: Extension pages enforce:
  ```text
  default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none';
  ```
  This prohibits inline script injection, external styling, and dynamic code evaluation (`eval`).

---

## 4. Appearance Cache and the Optional Tab Limit

* **Appearance Cache**: So that a page can paint in your chosen theme before the background replies, Moment keeps a tiny copy of three settings (light/dark choice, theme name, reduced motion) in the extension page's own local storage. It contains nothing about your browsing.
* **Tab Limit (optional, off by default)**: Only when you turn it on, Moment counts how many tabs are open and closes a new tab that would go over your limit. The count is taken in memory at that moment. No tab addresses or titles are read for this, kept, or sent anywhere. The only thing saved is the number you chose.

---

## 5. Temporary Passes and State Hygiene

* **SitePass & IntentPass Tokens**: Temporary unlock passes granted after completing an intervention are stored in local extension runtime state.
* **Expiration**: Upon expiration, passes are automatically purged from local storage.
* **Tab Scoping**: When configured to "This tab only", the temporary pass is bound to the specific browser tab ID and expires immediately if the tab is closed.

---

## 6. Data Export & Backup

* **User Controlled**: You may export your entire configuration (collections, rules, and preferences) as a JSON file at any time via the Options page.
* **Plain Text Transparency**: Exported files contain only human-readable JSON representing your configured rules and preferences. No hidden machine identifiers or session credentials are included.

---

## 7. Permissions

Moment requests only the minimum permissions necessary to enforce your configured boundaries:
* `storage`: Persist your rules and settings locally.
* `tabs`: Check active tab URLs against rules and compute active browsing time. If you turn on the optional tab limit, it also lets Moment count open tabs and close a new one over the limit.
* `webNavigation`: Intercept top-level navigations before restricted pages load.
* `alarms`: Schedule pass expiration timers and interval flushes in MV3.

---

## 8. Contact & Inquiries

For questions regarding Moment's privacy implementation or to audit the source code, please visit the project repository on GitHub:  
[https://github.com/greenaltambe/Moment](https://github.com/greenaltambe/Moment)
