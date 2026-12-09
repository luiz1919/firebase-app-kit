import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNewVersion } from '../react/newVersion.js';
import { RefreshIcon } from './icons.js';
/**
 * "Actualizar" (Update) button for the app's header. It renders nothing until a newer version is
 * published (see useNewVersion). Tapping it reloads the page: the service worker asks the network
 * for pages first, so the reload runs the new version and the button is gone. Changes not saved
 * yet in a form are lost, but Firestore keeps pending writes across the reload.
 */
export function UpdateButton({ build, ...options }) {
    const published = useNewVersion(build, options);
    const [reloading, setReloading] = useState(false);
    if (!published)
        return null;
    const label = `Hay una versión nueva (${published.version}): pulsa para actualizar la aplicación`;
    return (_jsxs("button", { className: "kit-update-button", type: "button", title: label, "aria-label": label, disabled: reloading, onClick: () => {
            setReloading(true);
            window.location.reload();
        }, children: [_jsx(RefreshIcon, {}), _jsx("span", { children: reloading ? 'Actualizando…' : 'Actualizar' })] }));
}
