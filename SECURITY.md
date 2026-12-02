# Security Policy

The Moment Project takes the security and privacy of its users seriously. As a local-first browser extension that handles website navigation policies, we strive to maintain the highest standards of code safety, content security, and isolation.

---

## Supported Versions

Security updates are actively applied to the latest release:

| Version | Supported |
| :--- | :--- |
| 1.4.x | Yes |
| < 1.4.0 | No |

---

## Security Model

* **Permissions**: Moment requests only `storage`, `tabs`, `webNavigation` and `alarms`. It requests no host permissions and injects no content scripts into web pages.
* **Content Security Policy**: Extension pages use `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`. No remote code, no inline scripts, and fonts are bundled.
* **Data**: All settings and usage data stay in local extension storage. Moment has no telemetry, no analytics and makes no external network requests. See [PRIVACY.md](PRIVACY.md).
* **Release artifacts**: GitHub Releases include a `SHA256SUMS.txt` so downloads can be verified.

---

## Reporting a Vulnerability

If you discover a security vulnerability in Moment, please report it responsibly:

1. **GitHub Security Advisory (Preferred)**:
   Submit a private report via the repository's **Security** tab under **Report a vulnerability**. This allows secure coordination before public disclosure.
2. **Issue Tracker (Fallback)**:
   If private reporting is unavailable, please open an issue requesting security contact details without including sensitive exploit payloads in the public issue description.

### What to Include
* A clear description of the vulnerability.
* Steps to reproduce or proof-of-concept code.
* The affected browser environment (e.g., Firefox Desktop, Chrome, Firefox Android).
* An assessment of potential impact (e.g., policy bypass, memory leak, CSP violation).

We commit to acknowledging reports promptly and coordinating a fix and disclosure timeline.
