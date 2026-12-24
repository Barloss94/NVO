# Security release gates
Zero known npm audit vulnerabilities required; all regression workflows must pass. Hosting must enforce HTTPS, HSTS, CSP tested against Astro transitions and MapLibre workers, frame-ancestors, nosniff, referrer policy and restrictive permissions policy. Actual response headers must be verified on chosen hosting before publication. Employee portal is not implemented here; isolate authentication, cookies and data access from public website. No secrets in client bundles. Dependabot configuration does not establish repository-level alert settings or branch protection.

## SVG optimization dependency remediation

The SVGO 4.1.0 dependency on css-select 6.0.0 resolved to domutils 3.2.2, which triggered npm audit. The scoped, pinned css-select 7.0.0 override lets it resolve to domutils 4.1.2 in the committed lockfile. This is a temporary compatibility override across a major dependency range, not an audit exemption. The security, example verification and approved demo publication workflows exercise the SVGO adapter and require a clean audit. Re-evaluate the override when SVGO declares support for the updated selector stack; retain the regression test.
