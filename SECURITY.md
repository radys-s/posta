# Security policy

posta is a content-script-only Chrome extension. By design it requests no
`permissions` or `host_permissions`, runs only on `mail.google.com` and
`chat.google.com`, loads no remote code and sends nothing off the device. A
change that breaks any of those properties is a security bug; reports about
it, or about anything that lets email content run as script, are especially
welcome.

## Reporting a vulnerability

Please report privately through this repository's **Security → Report a
vulnerability** tab (GitHub private vulnerability reporting), not a public issue.
I aim to acknowledge within a few days and to fix or explain within 90 days.
