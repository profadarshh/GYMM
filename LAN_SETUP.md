# Same-Wi-Fi testing

Set LAN_TEST_CHECKIN=true in .env and run npm run lan to allow QR check-in on the private HTTPS listener even with saved GPS coordinates. This records a test reason on attendance and preserves the location for normal use. The listener verifies network access, not a specific Wi-Fi name. Never forward this port or tunnel to it. Set LAN_TEST_CHECKIN=false and rerun npm run lan to require GPS again. Production does not permit the LAN listener.

Use this mode on a trusted private network with your own test devices. It exposes the app, including the owner login, on the selected Wi-Fi IP at TCP port 4444. The existing PC portal at http://127.0.0.1:4174 stays available. PostgreSQL stays on Docker's internal network.

1. Start Docker Desktop. From C:\GYM run `npm run lan`. This uses Node, Docker Compose and OpenSSL from Git for Windows or PATH. If necessary select your PC's private address explicitly with `npm run lan -- 192.168.0.102`.
2. Connect your test phone to the same trusted Wi-Fi. Transfer only `.gym-lan/Muscle-Factory-CA.crt` over a trusted channel such as USB. Never share the tls directory, a private key, .env or the Firebase service account.
3. On Android, search Settings for Install a certificate and choose CA certificate. On iOS install the transferred profile, then enable trust for the gym certificate under Settings → General → About → Certificate Trust Settings. Trust only the file you generated yourself. Remove it after testing.
4. Open the HTTPS address printed by the command. Stop if the browser still reports a certificate warning. Test the member portal, camera and location. The PC and Docker must stay running. Windows Firewall or router client isolation may prevent a phone from connecting. Do not enable port forwarding or disable the firewall.
5. New invites and resets use the same HTTPS origin. Reissue invitations made before switching modes. Brevo sends real mail, so use an inbox you control. The app blocks reserved example domains.

The leaf certificate lasts 90 days. The local signing key is discarded after issuance. If the IP changes or the certificate expires, run `npm run lan` again, remove the old test certificate from the phone, install the replacement and reissue affected invitations. A router DHCP reservation can keep the IP stable.

Run `npm run local` to return to PC-only mode. Normal Compose commands without the LAN override can also remove the Wi-Fi listener. For general member access, deploy with a publicly trusted HTTPS origin and set APP_URL. Never require customers to install a private test root.
