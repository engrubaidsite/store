#!/bin/bash

if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

# Ubuntu 23.10 and newer block the sandbox of programs without an AppArmor
# profile, and then the app never opens. This is the profile Ubuntu asks for.
PROFILE='/etc/apparmor.d/${executable}'
if [ -e /proc/sys/kernel/apparmor_restrict_unprivileged_userns ] && hash apparmor_parser 2>/dev/null; then
    cat > "$PROFILE" <<'END'
abi <abi/4.0>,
include <tunables/global>

profile ${executable} "/opt/${sanitizedProductName}/${executable}" flags=(unconfined) {
  userns,
}
END
    apparmor_parser --replace --write-cache --skip-read-cache "$PROFILE" || rm -f "$PROFILE"
fi

# Older systems without user namespaces use this helper instead.
chown root:root '/opt/${sanitizedProductName}/chrome-sandbox' || true
chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi
